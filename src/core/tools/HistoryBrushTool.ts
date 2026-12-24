import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import type { Point } from '../../types/editor';

export interface HistoryBrushOptions {
  size: number;
  /** 0..1 */
  opacity: number;
  /** 0..1: share of the radius at full strength before the soft edge. */
  hardness: number;
}

/**
 * Paints pixels back from an earlier history step: undo, but only where you
 * brush. The source is the same layer's exact pixels at that step.
 */
export class HistoryBrushTool extends BaseTool {
  public readonly name = 'history-brush';
  public options: HistoryBrushOptions = { size: 40, opacity: 1, hardness: 0.5 };
  private source: Layer | null = null;
  private sourceX = 0;
  private sourceY = 0;
  private lastX: number | null = null;
  private lastY: number | null = null;
  /** Strongest dab so far at each layer pixel, so overlapping dabs do not add up past the opacity. */
  private coverage: Uint8Array | null = null;

  /** The layer as it was at the source step; null clears it. */
  public setSource(layer: Layer | null): void {
    if (!layer || !layer.canvas || !layer.width || !layer.height) {
      this.source = null;
      return;
    }
    this.source = layer;
    this.sourceX = layer.x;
    this.sourceY = layer.y;
  }

  public hasSource(): boolean {
    return this.source !== null;
  }

  public onPointerDown(x: number, y: number, layer: Layer): void {
    this.lastX = x;
    this.lastY = y;
    this.coverage = this.strokeBase ? new Uint8Array(layer.width * layer.height) : null;
    this.applyAt(x, y, layer);
  }

  public onPointerMove(x: number, y: number, layer: Layer): void {
    if (this.lastX === null || this.lastY === null) return;
    const dist = Math.hypot(x - this.lastX, y - this.lastY);
    const step = Math.max(1, this.options.size / 5);
    if (dist < step) return;
    // One pass over the stretch since the last move: reading the photo back for each dab
    // took about a second per move on a large one.
    this.applySegment({ x: this.lastX, y: this.lastY }, { x, y }, layer);
    this.lastX = x;
    this.lastY = y;
  }

  public onPointerUp(_layer: Layer): void {
    this.coverage = null;
    this.strokeBase = null;
    this.lastX = null;
    this.lastY = null;
  }

  public override reset(): void {
    this.coverage = null;
    this.strokeBase = null;
    this.lastX = null;
    this.lastY = null;
  }

  public applyAt(docX: number, docY: number, layer: Layer): void {
    this.applySegment({ x: docX, y: docY }, { x: docX, y: docY }, layer);
  }

  /** Paints everything within the brush radius of the line from `a` to `b` (document pixels). */
  private applySegment(a: Point, b: Point, layer: Layer): void {
    const src = this.source;
    if (!src || !layer.visible) return;
    const r = Math.max(1, this.options.size / 2);
    const hard = Math.min(0.99, Math.max(0, this.options.hardness)) * r;
    const opacity = Math.min(1, Math.max(0, this.options.opacity));
    const ax = a.x - layer.x, ay = a.y - layer.y;
    const bx = b.x - layer.x, by = b.y - layer.y;
    const minX = Math.max(0, Math.floor(Math.min(ax, bx) - r));
    const minY = Math.max(0, Math.floor(Math.min(ay, by) - r));
    const maxX = Math.min(layer.width - 1, Math.ceil(Math.max(ax, bx) + r));
    const maxY = Math.min(layer.height - 1, Math.ceil(Math.max(ay, by) + r));
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    if (w <= 0 || h <= 0) return;

    const img = layer.ctx.getImageData(minX, minY, w, h);
    layer.invalidateRegionEdit();
    layer.markPixelsDirty(minX, minY, w, h);
    const d = img.data;
    const coverage = this.coverage;
    const base = coverage ? this.strokeBase?.getContext('2d')?.getImageData(minX, minY, w, h).data ?? null : null;
    const mask = this.selectionMask && this.selectionMask.hasSelection() ? this.selectionMask : null;
    // Source pixel for a layer pixel: through document coordinates.
    const offX = Math.round(layer.x - this.sourceX);
    const offY = Math.round(layer.y - this.sourceY);

    // Only the part of the old layer under the brush is read.
    const srcX = Math.max(0, minX + offX);
    const srcY = Math.max(0, minY + offY);
    const srcW = Math.min(src.width, minX + offX + w) - srcX;
    const srcH = Math.min(src.height, minY + offY + h) - srcY;
    const old = srcW > 0 && srcH > 0 ? src.ctx.getImageData(srcX, srcY, srcW, srcH).data : null;
    const dirX = bx - ax, dirY = by - ay;
    const length2 = dirX * dirX + dirY * dirY;
    for (let py = 0; py < h; py++) {
      const y = minY + py;
      for (let px = 0; px < w; px++) {
        const x = minX + px;
        const cx = x + 0.5 - ax, cy = y + 0.5 - ay;
        const t = length2 > 0 ? Math.max(0, Math.min(1, (cx * dirX + cy * dirY) / length2)) : 0;
        const dist = Math.hypot(cx - dirX * t, cy - dirY * t);
        if (dist > r) continue;
        if (mask && !mask.isInside(x + layer.x, y + layer.y)) continue;
        let k = opacity * (dist <= hard ? 1 : 1 - (dist - hard) / (r - hard));
        if (k <= 0) continue;
        const sx = x + offX;
        const sy = y + offY;
        const o = (py * w + px) * 4;
        if (coverage && base) {
          const c = y * layer.width + x;
          const level = Math.max(coverage[c], Math.round(k * 255));
          coverage[c] = level;
          k = level / 255;
          for (let i = 0; i < 4; i++) d[o + i] = base[o + i];
        }
        if (!old || sx < srcX || sy < srcY || sx >= srcX + srcW || sy >= srcY + srcH) {
          // The layer had nothing here at that step.
          d[o + 3] = d[o + 3] * (1 - k);
          continue;
        }
        const s = ((sy - srcY) * srcW + sx - srcX) * 4;
        for (let c = 0; c < 4; c++) d[o + c] = d[o + c] + (old[s + c] - d[o + c]) * k;
      }
    }
    layer.ctx.putImageData(img, minX, minY);
  }
}
