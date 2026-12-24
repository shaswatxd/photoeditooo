import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { Point } from '../../types/editor';
import { inpaint } from '../filters/inpaint';
import { strokeArea } from './strokeArea';
import { yieldToMainThread } from '../../utils/scheduling';

export interface HealingBrushOptions {
  size: number;
}

/** Strokes longer than this (in pixels) are healed piece by piece. */
const PIECE_LENGTH = 256;
/** Room around a piece to find matching texture, on top of the brush width. */
const PIECE_MARGIN = 96;

/** Splits a stroke into runs of at most about PIECE_LENGTH, each starting where the last ended. */
function splitStroke(stroke: Point[]): Point[][] {
  const pieces: Point[][] = [[stroke[0]]];
  let length = 0;
  for (let i = 1; i < stroke.length; i++) {
    const from = stroke[i - 1], to = stroke[i];
    const step = Math.hypot(to.x - from.x, to.y - from.y);
    // A fast pointer leaves samples far apart, so long steps are cut too.
    const cuts = Math.max(1, Math.ceil(step / PIECE_LENGTH));
    for (let c = 1; c <= cuts; c++) {
      const p = { x: from.x + ((to.x - from.x) * c) / cuts, y: from.y + ((to.y - from.y) * c) / cuts };
      const last = pieces[pieces.length - 1];
      if (length > 0 && length + step / cuts > PIECE_LENGTH) {
        pieces.push([last[last.length - 1], p]);
        length = 0;
      } else last.push(p);
      length += step / cuts;
    }
  }
  return pieces;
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

  /** True when healing the stroke takes long enough to need `finishLongStroke`. */
  public isLongStroke(): boolean {
    let length = 0;
    for (let i = 1; i < this.strokePoints.length; i++) {
      const a = this.strokePoints[i - 1], b = this.strokePoints[i];
      length += Math.hypot(b.x - a.x, b.y - a.y);
    }
    return length > PIECE_LENGTH;
  }

  /** Same as onPointerUp, but lets the page draw between pieces of the stroke. */
  public async finishLongStroke(layer: Layer, onProgress: (done: number) => void): Promise<void> {
    const points = this.strokePoints;
    this.strokePoints = [];
    if (points.length === 0 || !layer.visible) return;
    const radius = Math.max(3, Math.round(this.options.size / 2));
    for (const done of this.healSteps(points, radius, layer)) {
      onProgress(done);
      await yieldToMainThread();
    }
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
    for (const _done of this.healSteps(points, radius, layer)) {
      // Straight through, without pausing.
    }
  }

  /** Heals the stroke, stopping after each piece to report how much is done (0 to 1). */
  private *healSteps(points: Point[], radius: number, layer: Layer): Generator<number> {
    if (points.length === 0) return;

    // Stroke in layer coordinates, thinned so it has few pieces to walk.
    const stroke: Point[] = [];
    const minStep = Math.max(2, radius * 0.4);
    for (const p of points) {
      const q = { x: p.x - layer.x, y: p.y - layer.y };
      const last = stroke[stroke.length - 1];
      if (!last || Math.hypot(q.x - last.x, q.y - last.y) >= minStep) stroke.push(q);
    }
    // Thinning can drop the last sample; the stroke still ends where the pointer did.
    const end = points[points.length - 1];
    stroke.push({ x: end.x - layer.x, y: end.y - layer.y });

    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const q of stroke) {
      minX = Math.min(minX, q.x);
      minY = Math.min(minY, q.y);
      maxX = Math.max(maxX, q.x);
      maxY = Math.max(maxY, q.y);
    }

    // Work area: the stroke plus room around it to find matching texture.
    const span = Math.max(maxX - minX, maxY - minY);
    const inPieces = span > PIECE_LENGTH;
    const margin = inPieces ? PIECE_MARGIN + radius * 2 : Math.max(24, Math.round(span * 1.2 + radius * 2));
    const x0 = Math.max(0, Math.floor(minX - radius - margin));
    const y0 = Math.max(0, Math.floor(minY - radius - margin));
    const w = Math.min(layer.width, Math.ceil(maxX + radius + margin)) - x0;
    const h = Math.min(layer.height, Math.ceil(maxY + radius + margin)) - y0;
    if (w <= 0 || h <= 0) return;

    const img = layer.ctx.getImageData(x0, y0, w, h);
    const hole = strokeArea(stroke.map((q) => ({ x: q.x - x0, y: q.y - y0 })), radius, w, h);
    // With a selection, only the part of the stroke inside it is healed.
    const selection = this.selectionMask?.hasSelection() ? this.selectionMask : null;
    let any = false;
    for (let p = 0; p < hole.length; p++) {
      if (!hole[p]) continue;
      const docX = (p % w) + x0 + layer.x, docY = Math.floor(p / w) + y0 + layer.y;
      if (selection && !selection.isInside(docX, docY)) hole[p] = 0;
      else any = true;
    }
    if (!any) return;
    const healed = inPieces
      ? yield* this.healPieces(img.data, w, h, hole, stroke.map((q) => ({ x: q.x - x0, y: q.y - y0 })), radius)
      : inpaint(img.data, w, h, hole);
    if (!healed) return;

    layer.invalidateRegionEdit();
    layer.ctx.putImageData(img, x0, y0);
    layer.markPixelsDirty(x0, y0, w, h);
  }

  /**
   * Heals a long stroke along its length. The search area grows with the square of the
   * stroke, so in one go a stroke across a 22-megapixel photo froze the page for seconds.
   * Parts not healed yet are never copied from.
   */
  private *healPieces(data: Uint8ClampedArray, w: number, h: number, hole: Uint8Array, stroke: Point[], radius: number): Generator<number, boolean> {
    let healed = false;
    const reach = radius + PIECE_MARGIN + radius * 2;
    const pieces = splitStroke(stroke);
    for (const [index, piece] of pieces.entries()) {
      yield index / pieces.length;
      const xs = piece.map((p) => p.x), ys = piece.map((p) => p.y);
      const x0 = Math.max(0, Math.floor(Math.min(...xs) - reach));
      const y0 = Math.max(0, Math.floor(Math.min(...ys) - reach));
      const pw = Math.min(w, Math.ceil(Math.max(...xs) + reach)) - x0;
      const ph = Math.min(h, Math.ceil(Math.max(...ys) + reach)) - y0;
      if (pw <= 0 || ph <= 0) continue;

      const pixels = new Uint8ClampedArray(pw * ph * 4);
      const todo = new Uint8Array(pw * ph);
      for (let y = 0; y < ph; y++) {
        const from = (y0 + y) * w + x0;
        pixels.set(data.subarray(from * 4, (from + pw) * 4), y * pw * 4);
        todo.set(hole.subarray(from, from + pw), y * pw);
      }
      if (!inpaint(pixels, pw, ph, todo)) continue;

      const area = strokeArea(piece.map((p) => ({ x: p.x - x0, y: p.y - y0 })), radius, pw, ph);
      for (let p = 0; p < area.length; p++) {
        if (!area[p] || !todo[p]) continue;
        const q = (y0 + Math.floor(p / pw)) * w + x0 + (p % pw);
        data.set(pixels.subarray(p * 4, p * 4 + 4), q * 4);
        hole[q] = 0;
        healed = true;
      }
    }
    return healed;
  }
}
