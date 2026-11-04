import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { BlendMode, Point } from '../../types/editor';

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

  public reset(): void {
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

    const ctx = layer.ctx;
    ctx.save();

    // Apply active selection clipping if present
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    ctx.globalAlpha = Math.max(0, Math.min(1, this.options.opacity));
    ctx.globalCompositeOperation = this.options.blendMode;

    let grad: CanvasGradient;
    const dx = localEndX - localStartX;
    const dy = localEndY - localStartY;
    const dist = Math.max(1, Math.hypot(dx, dy));

    if (this.options.type === 'radial' || this.options.type === 'diamond') {
      grad = ctx.createRadialGradient(
        localStartX,
        localStartY,
        0,
        localStartX,
        localStartY,
        dist
      );
    } else if (this.options.type === 'angle' && typeof (ctx as any).createConicGradient === 'function') {
      const angle = Math.atan2(dy, dx);
      grad = (ctx as any).createConicGradient(angle, localStartX, localStartY);
    } else if (this.options.type === 'reflected') {
      // Mirrored reflection on both sides of the start point
      grad = ctx.createLinearGradient(
        localStartX - dx,
        localStartY - dy,
        localEndX,
        localEndY
      );
    } else {
      // Linear gradient
      const ex = dx === 0 && dy === 0 ? localEndX + 1 : localEndX;
      grad = ctx.createLinearGradient(localStartX, localStartY, ex, localEndY);
    }

    const stops = this.options.stops && this.options.stops.length >= 2
      ? this.options.stops
      : (defaultStops && defaultStops.length >= 2
          ? defaultStops
          : [
              { offset: 0, color: '#000000' },
              { offset: 1, color: '#ffffff' },
            ]);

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

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, layer.width, layer.height);

    // Apply subtle dithering if requested to eliminate 8-bit banding
    if (this.options.dither) {
      try {
        const imgData = ctx.getImageData(0, 0, layer.width, layer.height);
        const data = imgData.data;
        for (let i = 0; i < data.length; i += 4) {
          const noise = (Math.random() - 0.5) * 3;
          data[i] = Math.max(0, Math.min(255, data[i] + noise));
          data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise));
          data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise));
        }
        ctx.putImageData(imgData, 0, 0);
      } catch {
        // Safe fallback in test or cross-origin canvas
      }
    }

    ctx.restore();
  }
}
