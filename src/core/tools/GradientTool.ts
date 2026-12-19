import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { BlendMode, Point } from '../../types/editor';
import { compositeCustomBlend, isCustomBlendMode } from '../blendModes';

export interface GradientStop {
  offset: number;
  color: string;
}

export interface GradientOptions {
  type: 'linear' | 'radial' | 'angle' | 'reflected' | 'diamond';
  opacity: number;
  reverse: boolean;
  blendMode: BlendMode;
  stops?: GradientStop[];
  dither?: boolean;
}

export class GradientTool extends BaseTool {
  public readonly name = 'gradient';
  public options: GradientOptions;
  public startPoint: Point | null = null;
  public currentPoint: Point | null = null;

  constructor(options?: Partial<GradientOptions>) {
    super();
    this.options = {
      type: options?.type ?? 'linear',
      opacity: options?.opacity ?? 1.0,
      reverse: options?.reverse ?? false,
      blendMode: options?.blendMode ?? 'source-over',
      stops: options?.stops,
    };
  }

  public onPointerDown(x: number, y: number, _layer: Layer): void {
    this.startPoint = { x, y };
    this.currentPoint = { x, y };
  }

  public onPointerMove(x: number, y: number, _layer: Layer): void {
    if (this.startPoint) {
      this.currentPoint = { x, y };
    }
  }

  public onPointerUp(layer: Layer): void {
    if (layer.locked || !this.startPoint || !this.currentPoint) {
      this.reset();
      return;
    }

    this.render(this.startPoint, this.currentPoint, layer);
    this.reset();
  }

  public override reset(): void {
    this.startPoint = null;
    this.currentPoint = null;
  }

  public render(start: Point, end: Point, layer: Layer, defaultStops?: GradientStop[]): void {
    if (layer.locked) return;

    // Convert doc coordinates to layer-local coordinates
    const localStartX = start.x - layer.x;
    const localStartY = start.y - layer.y;
    const localEndX = end.x - layer.x;
    const localEndY = end.y - layer.y;

    const isMask = layer.editingTarget === 'mask' && !!layer.maskCtx;
    layer.invalidateRenderCache();
    const ctx = isMask && layer.maskCtx ? layer.maskCtx : layer.ctx;
    const opacity = Math.max(0, Math.min(1, this.options.opacity));
    const useCustomBlend = !isMask && isCustomBlendMode(this.options.blendMode);

    let targetCtx: CanvasRenderingContext2D = ctx;
    let customScratch: HTMLCanvasElement | null = null;
    if (useCustomBlend) {
      customScratch = document.createElement('canvas');
      customScratch.width = layer.width;
      customScratch.height = layer.height;
      const sc = customScratch.getContext('2d');
      if (sc) {
        targetCtx = sc;
      } else {
        customScratch.width = 0;
        customScratch.height = 0;
        customScratch = null;
      }
    }

    targetCtx.save();

    // Apply active selection clipping if present
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(targetCtx, layer.x, layer.y);
    }

    if (customScratch) {
      targetCtx.globalAlpha = 1;
      targetCtx.globalCompositeOperation = 'source-over';
    } else {
      targetCtx.globalAlpha = opacity;
      const mode: BlendMode = this.options.blendMode;
      targetCtx.globalCompositeOperation = isMask
        ? 'source-over'
        : layer.lockTransparent
          ? 'source-atop'
          : (isCustomBlendMode(mode) ? 'source-over' : mode);
    }

    let stops = this.options.stops && this.options.stops.length >= 2
      ? this.options.stops
      : (defaultStops && defaultStops.length >= 2
          ? defaultStops
          : [
              { offset: 0, color: '#000000' },
              { offset: 1, color: '#ffffff' },
            ]);

    if (isMask) {
      stops = stops.map((s) => {
        let color = s.color;
        if (color.startsWith('#')) {
          const hex = color.slice(1);
          let r = 0, g = 0, b = 0;
          if (hex.length === 3) {
            r = parseInt(hex[0] + hex[0], 16) || 0;
            g = parseInt(hex[1] + hex[1], 16) || 0;
            b = parseInt(hex[2] + hex[2], 16) || 0;
          } else if (hex.length >= 6) {
            r = parseInt(hex.substring(0, 2), 16) || 0;
            g = parseInt(hex.substring(2, 4), 16) || 0;
            b = parseInt(hex.substring(4, 6), 16) || 0;
          }
          const gray = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
          color = `rgb(${gray}, ${gray}, ${gray})`;
        }
        return { ...s, color };
      });
    }

    const dx = localEndX - localStartX;
    const dy = localEndY - localStartY;
    const dist = Math.max(1, Math.hypot(dx, dy));

    if (this.options.type === 'diamond') {
      // True Manhattan-distance diamond gradient rotated along the drag vector.
      const angle = Math.atan2(dy, dx);
      const cosA = Math.cos(-angle);
      const sinA = Math.sin(-angle);
      const sorted = [...stops]
        .map((s) => ({
          offset: Math.max(0, Math.min(1, this.options.reverse ? 1 - s.offset : s.offset)),
          color: s.color,
        }))
        .sort((a, b) => a.offset - b.offset);

      // Rasterize the stop ramp once into a 256-entry RGBA lookup table.
      const rampCanvas = document.createElement('canvas');
      rampCanvas.width = 256;
      rampCanvas.height = 1;
      const rCtx = rampCanvas.getContext('2d');
      if (rCtx) {
        const rampGrad = rCtx.createLinearGradient(0, 0, 255, 0);
        for (const s of sorted) rampGrad.addColorStop(s.offset, s.color);
        rCtx.fillStyle = rampGrad;
        rCtx.fillRect(0, 0, 256, 1);
        const lut = rCtx.getImageData(0, 0, 256, 1).data;

        const tmp = document.createElement('canvas');
        tmp.width = layer.width;
        tmp.height = layer.height;
        const tCtx = tmp.getContext('2d');
        if (tCtx) {
          const out = tCtx.createImageData(layer.width, layer.height);
          const d = out.data;
          for (let py = 0; py < layer.height; py++) {
            const ry = py - localStartY;
            for (let px = 0; px < layer.width; px++) {
              const rx = px - localStartX;
              const u = rx * cosA - ry * sinA;
              const v = rx * sinA + ry * cosA;
              const t = Math.min(1, (Math.abs(u) + Math.abs(v)) / dist);
              const lIdx = Math.round(t * 255) * 4;
              const pIdx = (py * layer.width + px) * 4;
              d[pIdx] = lut[lIdx];
              d[pIdx + 1] = lut[lIdx + 1];
              d[pIdx + 2] = lut[lIdx + 2];
              d[pIdx + 3] = lut[lIdx + 3];
            }
          }
          tCtx.putImageData(out, 0, 0);
          targetCtx.drawImage(tmp, 0, 0);
        }
        tmp.width = 0;
        tmp.height = 0;
      }
      rampCanvas.width = 0;
      rampCanvas.height = 0;
    } else {
      let grad: CanvasGradient;
      if (this.options.type === 'radial') {
        grad = targetCtx.createRadialGradient(
          localStartX,
          localStartY,
          0,
          localStartX,
          localStartY,
          dist
        );
      } else if (this.options.type === 'angle' && typeof targetCtx.createConicGradient === 'function') {
        const angle = Math.atan2(dy, dx);
        grad = targetCtx.createConicGradient(angle, localStartX, localStartY);
      } else if (this.options.type === 'reflected') {
        // Mirrored reflection on both sides of the start point
        grad = targetCtx.createLinearGradient(
          localStartX - dx,
          localStartY - dy,
          localEndX,
          localEndY
        );
      } else {
        // Linear gradient
        const ex = dx === 0 && dy === 0 ? localEndX + 1 : localEndX;
        grad = targetCtx.createLinearGradient(localStartX, localStartY, ex, localEndY);
      }

      if (this.options.type === 'reflected') {
        // For reflected, stop 0 is at center (0.5), and stop 1 is at outer boundaries (0 and 1)
        for (const stop of stops) {
          const off = this.options.reverse ? 1 - stop.offset : stop.offset;
          const c1 = Math.max(0, Math.min(1, 0.5 - off * 0.5));
          const c2 = Math.max(0, Math.min(1, 0.5 + off * 0.5));
          grad.addColorStop(c1, stop.color);
          grad.addColorStop(c2, stop.color);
        }
      } else {
        for (const stop of stops) {
          const offset = this.options.reverse ? 1 - stop.offset : stop.offset;
          const clampedOffset = Math.max(0, Math.min(1, offset));
          grad.addColorStop(clampedOffset, stop.color);
        }
      }

      targetCtx.fillStyle = grad;
      targetCtx.fillRect(0, 0, layer.width, layer.height);
    }

    // Apply subtle dithering if requested to eliminate 8-bit banding
    if (this.options.dither) {
      try {
        const imgData = targetCtx.getImageData(0, 0, layer.width, layer.height);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
          const noise = (Math.random() - 0.5) * 3;
          data[i] = Math.max(0, Math.min(255, data[i] + noise));
          data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise));
          data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise));
        }
        targetCtx.putImageData(imgData, 0, 0);
      } catch {
        // Safe fallback in test or cross-origin canvas
      }
    }

    targetCtx.restore();

    if (customScratch && isCustomBlendMode(this.options.blendMode)) {
      if (layer.lockTransparent) {
        targetCtx.save();
        targetCtx.globalCompositeOperation = 'destination-in';
        targetCtx.drawImage(layer.canvas, 0, 0);
        targetCtx.restore();
      }
      compositeCustomBlend(ctx, customScratch, 0, 0, this.options.blendMode, opacity);
      customScratch.width = 0;
      customScratch.height = 0;
    }
  }
}
