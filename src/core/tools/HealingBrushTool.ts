import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { Point } from '../../types/editor';
import { inpaint } from '../filters/inpaint';

export interface HealingBrushOptions {
  size: number;
}

export class HealingBrushTool extends BaseTool {
  public readonly name = 'healing';
  public options: HealingBrushOptions;
  private strokePoints: Point[] = [];

  constructor(options?: Partial<HealingBrushOptions>) {
    super();
    this.options = {
      size: options?.size ?? 25,
    };
  }

  public onPointerDown(x: number, y: number, _layer: Layer): void {
    this.strokePoints = [{ x, y }];
  }

  public onPointerMove(x: number, y: number, _layer: Layer): void {
    const last = this.strokePoints[this.strokePoints.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) >= 4) {
      this.strokePoints.push({ x, y });
    }
  }

  public onPointerUp(layer: Layer): void {
    if (this.strokePoints.length === 0 || !layer.visible) {
      this.strokePoints = [];
      return;
    }

    const radius = Math.max(3, Math.round(this.options.size / 2));
    this.applyHealingStroke(this.strokePoints, radius, layer);
    this.strokePoints = [];
  }

  public override reset(): void {
    this.strokePoints = [];
  }

  /**
   * Heals the stroke by rebuilding it from matching texture around it (the same
   * PatchMatch fill as Remove object), so skin, fabric or a wall keeps its grain. The old
   * version blended 36 edge colors into a smooth, texture-less patch.
   */
  public applyHealingStroke(points: Point[], radius: number, layer: Layer): void {
    if (points.length === 0) return;

    // Stroke in layer coordinates, thinned so the distance test stays cheap.
    const stroke: Point[] = [];
    const minStep = Math.max(2, radius * 0.4);
    for (const p of points) {
      const q = { x: p.x - layer.x, y: p.y - layer.y };
      const last = stroke[stroke.length - 1];
      if (!last || Math.hypot(q.x - last.x, q.y - last.y) >= minStep) stroke.push(q);
    }

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const q of stroke) {
      minX = Math.min(minX, q.x);
      minY = Math.min(minY, q.y);
      maxX = Math.max(maxX, q.x);
      maxY = Math.max(maxY, q.y);
    }

    // Work area: the stroke plus room around it to find matching texture.
    const margin = Math.max(24, Math.round(Math.max(maxX - minX, maxY - minY) * 1.2 + radius * 2));
    const x0 = Math.max(0, Math.floor(minX - radius - margin));
    const y0 = Math.max(0, Math.floor(minY - radius - margin));
    const w = Math.min(layer.width, Math.ceil(maxX + radius + margin)) - x0;
    const h = Math.min(layer.height, Math.ceil(maxY + radius + margin)) - y0;
    if (w <= 0 || h <= 0) return;

    const img = layer.ctx.getImageData(x0, y0, w, h);
    const hole = new Uint8Array(w * h);
    const r2 = radius * radius;
    let any = false;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const lx = x + x0, ly = y + y0;
        if (lx < minX - radius || lx > maxX + radius || ly < minY - radius || ly > maxY + radius) continue;
        for (const q of stroke) {
          const dx = lx - q.x, dy = ly - q.y;
          if (dx * dx + dy * dy <= r2) {
            hole[y * w + x] = 1;
            any = true;
            break;
          }
        }
      }
    if (!any || !inpaint(img.data, w, h, hole)) return;

    layer.invalidateRenderCache();
    layer.ctx.putImageData(img, x0, y0);
    layer.markPixelsDirty(x0, y0, w, h);
  }
}
