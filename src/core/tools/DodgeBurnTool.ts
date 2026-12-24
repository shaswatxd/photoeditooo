import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { PixelWindow, type DabPixels } from './PixelWindow';

export interface DodgeBurnOptions {
  mode: 'dodge' | 'burn' | 'sponge';
  spongeMode?: 'saturate' | 'desaturate';
  range: 'shadows' | 'midtones' | 'highlights';
  exposure: number; // 0.05 to 1.0
  size: number;
}

export class DodgeBurnTool extends BaseTool {
  public readonly name = 'dodge-burn';
  public options: DodgeBurnOptions;
  private lastX: number | null = null;
  private lastY: number | null = null;

  constructor(options?: Partial<DodgeBurnOptions>) {
    super();
    this.options = {
      mode: options?.mode ?? 'dodge',
      spongeMode: options?.spongeMode ?? 'desaturate',
      range: options?.range ?? 'midtones',
      exposure: options?.exposure ?? 0.5,
      size: options?.size ?? 30,
    };
  }

  public onPointerDown(x: number, y: number, layer: Layer): void {
    this.lastX = x;
    this.lastY = y;
    this.applyAt(x, y, layer);
  }

  public onPointerMove(x: number, y: number, layer: Layer): void {
    if (this.lastX === null || this.lastY === null) return;
    const dist = Math.hypot(x - this.lastX, y - this.lastY);
    const step = Math.max(2, this.options.size / 4);

    if (dist >= step) {
      const steps = Math.floor(dist / step);
      // Room for the dab, its 1px border and rounding.
      const pixels = PixelWindow.around(layer, [{ x: this.lastX, y: this.lastY }, { x, y }], this.options.size / 2 + 4);
      if (pixels) {
      for (let i = 1; i <= steps; i++) {
        const ix = this.lastX + (x - this.lastX) * (i / steps);
        const iy = this.lastY + (y - this.lastY) * (i / steps);
        this.applyAt(ix, iy, layer, pixels);
      }
      pixels.flush();
      }
      this.lastX = x;
      this.lastY = y;
    }
  }

  public onPointerUp(_layer: Layer): void {
    this.lastX = null;
    this.lastY = null;
  }

  public override reset(): void {
    this.lastX = null;
    this.lastY = null;
  }

  public applyAt(docX: number, docY: number, layer: Layer, pixels: DabPixels = layer.ctx): void {
    if (!layer.visible) return;

    const lx = Math.floor(docX - layer.x);
    const ly = Math.floor(docY - layer.y);
    const radius = Math.max(1, Math.round(this.options.size / 2));
    const rSq = radius * radius;

    const minX = Math.max(0, lx - radius);
    const minY = Math.max(0, ly - radius);
    const maxX = Math.min(layer.width - 1, lx + radius);
    const maxY = Math.min(layer.height - 1, ly + radius);

    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    if (w <= 0 || h <= 0) return;

    const imgData = pixels.getImageData(minX, minY, w, h);
    layer.invalidateRegionEdit();
    const data = imgData.data;

    const isDodge = this.options.mode === 'dodge';
    const range = this.options.range;
    const baseAmount = Math.max(0.01, Math.min(1.0, this.options.exposure)) * 0.35;

    for (let py = 0; py < h; py++) {
      const curY = minY + py;
      const dy = curY - ly;
      for (let px = 0; px < w; px++) {
        const curX = minX + px;
        const dx = curX - lx;
        const distSq = dx * dx + dy * dy;

        if (distSq > rSq) continue;

        // Selection mask boundary check if mask active
        if (this.selectionMask && this.selectionMask.hasSelection()) {
          if (!this.selectionMask.isInside(curX + layer.x, curY + layer.y)) {
            continue;
          }
        }

        const idx = (py * w + px) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];

        if (a === 0) continue; // Skip transparent pixels

        // Relative luminance: 0 to 255
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        // Weight response according to chosen range (Shadows, Midtones, Highlights)
        let rangeWeight: number;
        if (range === 'shadows') {
          rangeWeight = Math.max(0, (128 - lum) / 128);
        } else if (range === 'highlights') {
          rangeWeight = Math.max(0, (lum - 128) / 128);
        } else {
          // Midtones: Peak response around 128
          rangeWeight = 1.0 - Math.abs(lum - 128) / 128;
        }

        // Cosine falloff from center of brush
        const normDist = Math.sqrt(distSq) / radius;
        const radialFalloff = 0.5 * (1 + Math.cos(normDist * Math.PI));
        const effectiveDelta = baseAmount * rangeWeight * radialFalloff;

        if (this.options.mode === 'sponge') {
          const gray = 0.299 * r + 0.587 * g + 0.114 * b;
          const factor = (this.options.spongeMode ?? 'desaturate') === 'saturate'
            ? 1 + effectiveDelta * 1.8
            : Math.max(0, 1 - effectiveDelta * 1.8);
          data[idx] = Math.max(0, Math.min(255, Math.round(gray + (r - gray) * factor)));
          data[idx + 1] = Math.max(0, Math.min(255, Math.round(gray + (g - gray) * factor)));
          data[idx + 2] = Math.max(0, Math.min(255, Math.round(gray + (b - gray) * factor)));
        } else if (isDodge) {
          // Lighten: Push pixel values towards 255
          data[idx] = Math.min(255, r + (255 - r) * effectiveDelta);
          data[idx + 1] = Math.min(255, g + (255 - g) * effectiveDelta);
          data[idx + 2] = Math.min(255, b + (255 - b) * effectiveDelta);
        } else {
          // Burn: Pull pixel values towards 0
          data[idx] = Math.max(0, r - r * effectiveDelta);
          data[idx + 1] = Math.max(0, g - g * effectiveDelta);
          data[idx + 2] = Math.max(0, b - b * effectiveDelta);
        }
      }
    }

    pixels.putImageData(imgData, minX, minY);
    layer.markPixelsDirty(minX, minY, w, h);
  }
}
