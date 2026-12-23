import { BaseTool } from './BaseTool';
import { Point, SelectionMode, ToolOptions } from '../../types/editor';
import { Layer } from '../Layer';
import { SelectionMask } from '../SelectionMask';
import { createCanvas } from '../../utils/canvasHelper';

/** The pixels a stroke looks at: a layer, or a picture of all visible layers. */
export type SelectionSource = Pick<Layer, 'ctx' | 'x' | 'y' | 'width' | 'height'>;

/** Colors are looked up with 5 bits per channel. */
const LEVELS = 32;
const colorKey = (r: number, g: number, b: number) => ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);

interface Stroke {
  docW: number;
  docH: number;
  mode: SelectionMode;
  radius: number;
  /** How far past the brush the selection may grow. */
  reach: number;
  tolerance: number;
  source: { data: Uint8ClampedArray; x: number; y: number; width: number; height: number };
  /** For every color, how far it is from the nearest color painted over (255 = far). */
  colorDistance: Uint8Array;
  painted: Uint8Array;
  mask: Uint8Array;
  preview: HTMLCanvasElement | null;
  area: { x0: number; y0: number; x1: number; y1: number };
  last: Point;
}

/**
 * Paint roughly over an object and the selection grows out to its edges. Each dab
 * learns the colors under the middle of the brush, then spreads through connected
 * pixels of those colors until it meets an edge or gets too far from the brush.
 *
 * The stroke is kept apart from the selection until the pointer is lifted, so a
 * cancelled stroke changes nothing and a stroke stays quick on large photos.
 */
export class QuickSelectionTool extends BaseTool {
  public readonly name = 'quick-selection';
  private stroke: Stroke | null = null;

  public onPointerDown(_x: number, _y: number, _layer: Layer): void {}
  public onPointerMove(_x: number, _y: number, _layer: Layer): void {}
  public onPointerUp(_layer: Layer): void {}

  public override reset(): void {
    if (this.stroke?.preview) this.stroke.preview.width = this.stroke.preview.height = 0;
    this.stroke = null;
  }

  /** Document-sized picture of what the stroke has picked so far. */
  public get preview(): HTMLCanvasElement | null {
    return this.stroke?.preview ?? null;
  }

  public quickSelectDown(
    point: Point,
    source: SelectionSource | undefined,
    options: ToolOptions,
    docW: number,
    docH: number
  ): void {
    this.reset();
    if (!source || docW <= 0 || docH <= 0) return;

    let data: Uint8ClampedArray;
    try {
      data = source.ctx.getImageData(0, 0, source.width, source.height).data;
    } catch {
      return;
    }

    const radius = Math.max(2, (options.brushSize || 20) / 2);
    this.stroke = {
      docW,
      docH,
      mode: options.selectionMode ?? 'add',
      radius,
      reach: Math.max(32, Math.min(300, radius * 3)),
      tolerance: Math.max(4, Math.min(100, options.wandTolerance ?? 32)),
      source: { data, x: Math.round(source.x), y: Math.round(source.y), width: source.width, height: source.height },
      colorDistance: new Uint8Array(LEVELS ** 3).fill(255),
      painted: new Uint8Array(LEVELS ** 3),
      mask: new Uint8Array(docW * docH),
      preview: createCanvas(docW, docH),
      area: { x0: docW, y0: docH, x1: -1, y1: -1 },
      last: point,
    };
    this.dab(this.stroke, point);
  }

  public quickSelectMove(point: Point): void {
    const s = this.stroke;
    if (!s) return;
    const dx = point.x - s.last.x;
    const dy = point.y - s.last.y;
    const distance = Math.hypot(dx, dy);
    const spacing = Math.max(2, s.radius / 2);
    // Small moves add up instead of each growing the selection again.
    if (distance < spacing) return;
    const steps = Math.ceil(distance / spacing);
    const from = s.last;
    for (let i = 1; i <= steps; i++) {
      this.dab(s, { x: from.x + (dx * i) / steps, y: from.y + (dy * i) / steps });
    }
    s.last = point;
  }

  /** Ends the stroke and puts it into the selection. False when it picked nothing. */
  public quickSelectUp(selectionMask: SelectionMask): boolean {
    const s = this.stroke;
    if (!s) return false;
    const picked = s.area.x1 >= s.area.x0;
    if (picked) {
      const draft = new SelectionMask();
      draft.syncFromMaskData(smoothed(s), s.docW, s.docH);
      selectionMask.combine(draft, s.mode, s.docW, s.docH);
    }
    this.reset();
    return picked;
  }

  private dab(s: Stroke, at: Point): void {
    const { source, docW, docH } = s;
    const span = s.radius + s.reach;
    const x0 = Math.max(0, source.x, Math.floor(at.x - span));
    const y0 = Math.max(0, source.y, Math.floor(at.y - span));
    const x1 = Math.min(docW, source.x + source.width, Math.ceil(at.x + span) + 1);
    const y1 = Math.min(docH, source.y + source.height, Math.ceil(at.y + span) + 1);
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0 || h <= 0) return;

    const { data } = source;
    const offsetOf = (x: number, y: number) => ((y - source.y) * source.width + (x - source.x)) * 4;
    const seen = new Uint8Array(w * h);
    const queue = new Int32Array(w * h);
    let tail = 0;

    // Start from the middle of the brush: its rim often lies over the background.
    const core = Math.max(1, s.radius * 0.45);
    for (let y = Math.max(y0, Math.floor(at.y - core)); y < Math.min(y1, at.y + core + 1); y++) {
      for (let x = Math.max(x0, Math.floor(at.x - core)); x < Math.min(x1, at.x + core + 1); x++) {
        if ((x - at.x) ** 2 + (y - at.y) ** 2 > core * core) continue;
        const o = offsetOf(x, y);
        if (data[o + 3] < 15) continue;
        learnColor(s, data[o], data[o + 1], data[o + 2]);
        const i = (y - y0) * w + (x - x0);
        if (!seen[i]) {
          seen[i] = 1;
          queue[tail++] = i;
        }
      }
    }
    if (tail === 0) return;

    const maxStep = s.tolerance * 0.75;
    const maxStep2 = maxStep * maxStep;
    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      const x = x0 + (i % w);
      const y = y0 + Math.floor(i / w);
      s.mask[y * docW + x] = 255;
      const o = offsetOf(x, y);
      for (let side = 0; side < 4; side++) {
        const nx = side === 0 ? x - 1 : side === 1 ? x + 1 : x;
        const ny = side === 2 ? y - 1 : side === 3 ? y + 1 : y;
        if (nx < x0 || ny < y0 || nx >= x1 || ny >= y1) continue;
        const n = (ny - y0) * w + (nx - x0);
        if (seen[n]) continue;
        const p = offsetOf(nx, ny);
        if (data[p + 3] < 15) continue;
        const past = Math.hypot(nx - at.x, ny - at.y) - s.radius;
        if (past > s.reach) continue;
        // Stricter the further it gets from the brush.
        const limit = past <= 0 ? s.tolerance : s.tolerance * (1 - (0.6 * past) / s.reach);
        if (s.colorDistance[colorKey(data[p], data[p + 1], data[p + 2])] > limit) continue;
        const step = (data[p] - data[o]) ** 2 + (data[p + 1] - data[o + 1]) ** 2 + (data[p + 2] - data[o + 2]) ** 2;
        if (step > maxStep2) continue;
        seen[n] = 1;
        queue[tail++] = n;
      }
    }

    s.area = {
      x0: Math.min(s.area.x0, x0),
      y0: Math.min(s.area.y0, y0),
      x1: Math.max(s.area.x1, x1 - 1),
      y1: Math.max(s.area.y1, y1 - 1),
    };
    paintPreview(s, x0, y0, w, h);
  }
}

/** Notes a color as part of the object, and how close every similar color is to it. */
function learnColor(s: Stroke, r: number, g: number, b: number): void {
  const key = colorKey(r, g, b);
  if (s.painted[key]) return;
  s.painted[key] = 1;
  const [cr, cg, cb] = [r >> 3, g >> 3, b >> 3];
  const span = Math.ceil(s.tolerance / 8);
  for (let i = Math.max(0, cr - span); i <= Math.min(LEVELS - 1, cr + span); i++) {
    for (let j = Math.max(0, cg - span); j <= Math.min(LEVELS - 1, cg + span); j++) {
      for (let k = Math.max(0, cb - span); k <= Math.min(LEVELS - 1, cb + span); k++) {
        const distance = Math.min(255, 8 * Math.hypot(i - cr, j - cg, k - cb));
        const at = (i << 10) | (j << 5) | k;
        if (distance < s.colorDistance[at]) s.colorDistance[at] = distance;
      }
    }
  }
}

function paintPreview(s: Stroke, x0: number, y0: number, w: number, h: number): void {
  const ctx = s.preview?.getContext('2d');
  if (!ctx) return;
  const image = ctx.createImageData(w, h);
  const [r, g, b] = s.mode === 'subtract' ? [239, 68, 68] : [56, 130, 246];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!s.mask[(y0 + y) * s.docW + x0 + x]) continue;
      const o = (y * w + x) * 4;
      image.data[o] = r;
      image.data[o + 1] = g;
      image.data[o + 2] = b;
      image.data[o + 3] = 115;
    }
  }
  ctx.putImageData(image, x0, y0);
}

/** The stroke with pinholes filled and ragged edges evened out: each pixel follows most of its 5×5 neighbors. */
function smoothed(s: Stroke): Uint8Array {
  const { mask, docW, docH, area } = s;
  const out = new Uint8Array(mask.length);
  const columns = new Uint8Array(docW);
  for (let y = area.y0; y <= area.y1; y++) {
    const top = Math.max(0, y - 2);
    const bottom = Math.min(docH - 1, y + 2);
    const left = Math.max(0, area.x0 - 2);
    const right = Math.min(docW - 1, area.x1 + 2);
    for (let x = left; x <= right; x++) {
      let count = 0;
      for (let row = top; row <= bottom; row++) if (mask[row * docW + x]) count++;
      columns[x] = count;
    }
    for (let x = area.x0; x <= area.x1; x++) {
      const from = Math.max(left, x - 2);
      const to = Math.min(right, x + 2);
      let count = 0;
      for (let c = from; c <= to; c++) count += columns[c];
      if (count * 2 > (to - from + 1) * (bottom - top + 1)) out[y * docW + x] = 255;
    }
  }
  return out;
}
