import { Layer } from '../Layer';
import { createCanvas } from '../../utils/canvasHelper';
import type { SelectionMask } from '../SelectionMask';

interface Area {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Holds one stroke on its own while it is drawn, then lays it over the untouched
 * layer at the stroke's opacity.
 *
 * Dabs overlap many times, so painting them straight onto the layer at 50%
 * opacity adds up to solid paint within a few pixels. Here they add up inside
 * the buffer only, and the whole stroke never gets past the chosen opacity.
 */
export class StrokeBuffer {
  public readonly canvas: HTMLCanvasElement;
  public readonly ctx: CanvasRenderingContext2D;
  /** Changed since the last `flush`. */
  private pending: Area | null = null;
  /** Everything drawn since the last `clear`. */
  private used: Area | null = null;

  private constructor(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) {
    this.canvas = canvas;
    this.ctx = ctx;
  }

  /** An empty buffer for `layer`, reusing `previous` when it has the right size. */
  public static for(layer: Layer, previous: StrokeBuffer | null): StrokeBuffer | null {
    if (previous && previous.canvas.width === layer.width && previous.canvas.height === layer.height) {
      previous.clear();
      return previous;
    }
    previous?.release();
    const canvas = createCanvas(layer.width, layer.height);
    const ctx = canvas.getContext('2d');
    return ctx ? new StrokeBuffer(canvas, ctx) : null;
  }

  /** Records that a square of half-width `radius` around (x, y) was drawn on. */
  public mark(x: number, y: number, radius: number): void {
    const area = {
      x0: Math.max(0, Math.floor(x - radius)),
      y0: Math.max(0, Math.floor(y - radius)),
      x1: Math.min(this.canvas.width, Math.ceil(x + radius)),
      y1: Math.min(this.canvas.height, Math.ceil(y + radius)),
    };
    if (area.x1 <= area.x0 || area.y1 <= area.y0) return;
    this.pending = union(this.pending, area);
    this.used = union(this.used, area);
  }

  /** Redraws the changed area of `target`: `base`, with the stroke over it at `opacity`. */
  public flush(
    target: CanvasRenderingContext2D,
    base: HTMLCanvasElement,
    layer: Layer,
    opacity: number,
    op: GlobalCompositeOperation,
    selection: SelectionMask | null
  ): void {
    const a = this.pending;
    if (!a) return;
    this.pending = null;
    const w = a.x1 - a.x0, h = a.y1 - a.y0;
    target.save();
    target.globalAlpha = 1;
    target.globalCompositeOperation = 'source-over';
    target.clearRect(a.x0, a.y0, w, h);
    target.drawImage(base, a.x0, a.y0, w, h, a.x0, a.y0, w, h);
    if (selection?.hasSelection()) selection.applyClip(target, layer.x, layer.y);
    target.globalAlpha = opacity;
    target.globalCompositeOperation = op;
    target.drawImage(this.canvas, a.x0, a.y0, w, h, a.x0, a.y0, w, h);
    target.restore();
  }

  public clear(): void {
    const u = this.used;
    if (u) this.ctx.clearRect(u.x0, u.y0, u.x1 - u.x0, u.y1 - u.y0);
    this.pending = null;
    this.used = null;
  }

  /** Frees the pixels right away instead of waiting for garbage collection. */
  public release(): void {
    this.canvas.width = 0;
    this.canvas.height = 0;
  }
}

function union(a: Area | null, b: Area): Area {
  if (!a) return { ...b };
  return { x0: Math.min(a.x0, b.x0), y0: Math.min(a.y0, b.y0), x1: Math.max(a.x1, b.x1), y1: Math.max(a.y1, b.y1) };
}
