import { BaseTool } from './BaseTool';
import { Point, Rect, SelectionMode, ToolOptions } from '../../types/editor';
import { Layer } from '../Layer';
import { SelectionMask } from '../SelectionMask';
import { createCanvas } from '../../utils/canvasHelper';

/** The pixels a stroke looks at: a layer, or a picture of all visible layers. */
export type SelectionSource = Pick<Layer, 'ctx' | 'x' | 'y' | 'width' | 'height'> & {
  /** Draws part of the picture into `ctx`, just before the stroke first reads it. */
  prepare?: (part: Rect) => void;
};

/** The picture is read in squares of this size, only where the stroke goes. */
const TILE = 256;

/** Colors are looked up with 5 bits per channel. */
const LEVELS = 32;

interface Area {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

interface Stroke {
  docW: number;
  docH: number;
  mode: SelectionMode;
  radius: number;
  /** How far past the brush the selection may grow. */
  reach: number;
  tolerance: number;
  source: SelectionSource;
  /** Colors of the source as 0xAABBGGRR, filled in where `tiles` says so. */
  pixels: Uint32Array;
  tiles: Uint8Array;
  tilesAcross: number;
  /** For every color, how far it is from the nearest color painted over (255 = far). */
  colorDistance: Uint8Array;
  painted: Uint8Array;
  mask: Uint8Array;
  preview: HTMLCanvasElement | null;
  area: Area;
  /** The part of the preview that is out of date. */
  stale: Area;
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

    const radius = Math.max(2, (options.brushSize || 20) / 2);
    this.stroke = {
      docW,
      docH,
      mode: options.selectionMode ?? 'add',
      radius,
      reach: Math.max(32, Math.min(300, radius * 3)),
      tolerance: Math.max(4, Math.min(100, options.wandTolerance ?? 32)),
      source: { ...pickSource(source), x: Math.round(source.x), y: Math.round(source.y) },
      pixels: new Uint32Array(source.width * source.height),
      tiles: new Uint8Array(Math.ceil(source.width / TILE) * Math.ceil(source.height / TILE)),
      tilesAcross: Math.ceil(source.width / TILE),
      colorDistance: new Uint8Array(LEVELS ** 3).fill(255),
      painted: new Uint8Array(LEVELS ** 3),
      mask: new Uint8Array(docW * docH),
      preview: createCanvas(docW, docH),
      area: emptyArea(),
      stale: emptyArea(),
      last: point,
    };
    this.dab(this.stroke, point);
    paintPreview(this.stroke);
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
    paintPreview(s);
  }

  /** Ends the stroke and puts it into the selection. False when it picked nothing. */
  public quickSelectUp(selectionMask: SelectionMask): boolean {
    const s = this.stroke;
    if (!s) return false;
    const picked = s.area.x1 >= s.area.x0;
    if (picked) {
      const draft = new SelectionMask();
      draft.syncFromMaskData(smoothed(s), s.docW, s.docH);
      selectionMask.combine(draft, s.mode, s.docW, s.docH, s.area);
    }
    this.reset();
    return picked;
  }

  private dab(s: Stroke, at: Point): void {
    const { source, docW, docH, pixels, colorDistance, mask, tolerance, radius, reach } = s;
    const span = radius + reach;
    const x0 = Math.max(0, source.x, Math.floor(at.x - span));
    const y0 = Math.max(0, source.y, Math.floor(at.y - span));
    const x1 = Math.min(docW, source.x + source.width, Math.ceil(at.x + span) + 1);
    const y1 = Math.min(docH, source.y + source.height, Math.ceil(at.y + span) + 1);
    const w = x1 - x0;
    const h = y1 - y0;
    if (w <= 0 || h <= 0) return;
    if (!readTiles(s, x0 - source.x, y0 - source.y, x1 - source.x, y1 - source.y)) return;

    const rowStep = source.width;
    const first = (y0 - source.y) * rowStep + (x0 - source.x);
    // 1 = picked, 2 = ruled out for this dab. A ring of ruled out pixels around
    // the area keeps the spread inside without checking for its edges.
    const across = w + 2;
    const seen = new Uint8Array(across * (h + 2));
    seen.fill(2, 0, across).fill(2, (h + 1) * across);
    for (let y = 1; y <= h; y++) seen[y * across] = seen[y * across + w + 1] = 2;
    const queue = new Int32Array(w * h);
    let tail = 0;

    // Start from the middle of the brush: its rim often lies over the background.
    const core = Math.max(1, radius * 0.45);
    for (let y = Math.max(y0, Math.floor(at.y - core)); y < Math.min(y1, at.y + core + 1); y++) {
      for (let x = Math.max(x0, Math.floor(at.x - core)); x < Math.min(x1, at.x + core + 1); x++) {
        if ((x - at.x) ** 2 + (y - at.y) ** 2 > core * core) continue;
        const color = pixels[first + (y - y0) * rowStep + (x - x0)];
        if (color >>> 24 < 15) continue;
        learnColor(s, color & 255, (color >> 8) & 255, (color >> 16) & 255);
        const i = (y - y0 + 1) * across + (x - x0 + 1);
        if (!seen[i]) {
          seen[i] = 1;
          queue[tail++] = i;
        }
      }
    }
    if (tail === 0) return;

    // Squared distances from the brush, by column and by row.
    const acrossSq = new Float64Array(w);
    const downSq = new Float64Array(h);
    for (let x = 0; x < w; x++) acrossSq[x] = (x0 + x - at.x) ** 2;
    for (let y = 0; y < h; y++) downSq[y] = (y0 + y - at.y) ** 2;

    const maxStep = tolerance * 0.75;
    const maxStepSq = maxStep * maxStep;
    const radiusSq = radius * radius;
    const spanSq = span * span;
    // The strictest limit there is: colors this close pass at any distance.
    const closeEnough = tolerance * 0.4 - 0.001;

    for (let head = 0; head < tail; head++) {
      const i = queue[head];
      const row = (i / across) | 0;
      const y = row - 1;
      const x = i - row * across - 1;
      mask[(y0 + y) * docW + x0 + x] = 255;
      const here = first + y * rowStep + x;
      const color = pixels[here];
      const r = color & 255;
      const g = (color >> 8) & 255;
      const b = (color >> 16) & 255;
      for (let side = 0; side < 4; side++) {
        const n = side === 0 ? i - 1 : side === 1 ? i + 1 : side === 2 ? i - across : i + across;
        if (seen[n]) continue;
        const nx = side === 0 ? x - 1 : side === 1 ? x + 1 : x;
        const ny = side === 2 ? y - 1 : side === 3 ? y + 1 : y;
        const next = pixels[first + ny * rowStep + nx];
        const nr = next & 255;
        const ng = (next >> 8) & 255;
        const nb = (next >> 16) & 255;
        const distance = colorDistance[((nr >> 3) << 10) | ((ng >> 3) << 5) | (nb >> 3)];
        const awaySq = acrossSq[nx] + downSq[ny];
        if (distance > tolerance || awaySq > spanSq || next >>> 24 < 15) {
          seen[n] = 2;
          continue;
        }
        // Stricter the further it gets from the brush.
        if (distance > closeEnough && awaySq > radiusSq) {
          const past = Math.sqrt(awaySq) - radius;
          if (distance > tolerance * (1 - (0.6 * past) / reach)) {
            seen[n] = 2;
            continue;
          }
        }
        // Too sharp a step from this side may still be a soft one from another.
        const dr = nr - r;
        const dg = ng - g;
        const db = nb - b;
        if (dr * dr + dg * dg + db * db > maxStepSq) continue;
        seen[n] = 1;
        queue[tail++] = n;
      }
    }

    growArea(s.area, x0, y0, x1 - 1, y1 - 1);
    growArea(s.stale, x0, y0, x1 - 1, y1 - 1);
  }
}

const emptyArea = (): Area => ({ x0: Infinity, y0: Infinity, x1: -1, y1: -1 });

function growArea(area: Area, x0: number, y0: number, x1: number, y1: number): void {
  area.x0 = Math.min(area.x0, x0);
  area.y0 = Math.min(area.y0, y0);
  area.x1 = Math.max(area.x1, x1);
  area.y1 = Math.max(area.y1, y1);
}

/** A layer's size and position are getters, which a spread would leave out. */
function pickSource({ ctx, x, y, width, height, prepare }: SelectionSource): SelectionSource {
  return { ctx, x, y, width, height, prepare };
}

/** Makes sure the pixels of a part of the source are loaded. False when they cannot be read. */
function readTiles(s: Stroke, x0: number, y0: number, x1: number, y1: number): boolean {
  const { source, tiles, tilesAcross } = s;
  const missing = emptyArea();
  for (let ty = Math.floor(y0 / TILE); ty * TILE < y1; ty++) {
    for (let tx = Math.floor(x0 / TILE); tx * TILE < x1; tx++) {
      if (!tiles[ty * tilesAcross + tx]) growArea(missing, tx, ty, tx, ty);
    }
  }
  if (missing.x1 < 0) return true;

  const x = missing.x0 * TILE;
  const y = missing.y0 * TILE;
  const width = Math.min(source.width, (missing.x1 + 1) * TILE) - x;
  const height = Math.min(source.height, (missing.y1 + 1) * TILE) - y;
  source.prepare?.({ x, y, width, height });
  let part: Uint32Array;
  try {
    part = new Uint32Array(source.ctx.getImageData(x, y, width, height).data.buffer);
  } catch {
    return false;
  }
  for (let row = 0; row < height; row++) {
    s.pixels.set(part.subarray(row * width, (row + 1) * width), (y + row) * source.width + x);
  }
  for (let ty = missing.y0; ty <= missing.y1; ty++) {
    tiles.fill(1, ty * tilesAcross + missing.x0, ty * tilesAcross + missing.x1 + 1);
  }
  return true;
}

/** Notes a color as part of the object, and how close every similar color is to it. */
function learnColor(s: Stroke, r: number, g: number, b: number): void {
  const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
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

function paintPreview(s: Stroke): void {
  const { x0, y0, x1, y1 } = s.stale;
  const ctx = s.preview?.getContext('2d');
  if (!ctx || x1 < x0) return;
  const w = x1 - x0 + 1;
  const h = y1 - y0 + 1;
  const image = ctx.createImageData(w, h);
  const out = new Uint32Array(image.data.buffer);
  // 0xAABBGGRR: red when removing, blue when adding.
  const color = s.mode === 'subtract' ? 0x734444ef : 0x73f68238;
  for (let y = 0; y < h; y++) {
    const from = (y0 + y) * s.docW + x0;
    const to = y * w;
    for (let x = 0; x < w; x++) if (s.mask[from + x]) out[to + x] = color;
  }
  ctx.putImageData(image, x0, y0);
  s.stale = emptyArea();
}

/** The stroke with pinholes filled and ragged edges evened out: each pixel follows most of its 5×5 neighbors. */
function smoothed(s: Stroke): Uint8Array {
  const { mask, docW, docH, area } = s;
  const out = new Uint8Array(mask.length);
  /** Picked pixels in the 5 rows around the current one, by column. */
  const columns = new Uint8Array(docW);
  const left = Math.max(0, area.x0 - 2);
  const right = Math.min(docW - 1, area.x1 + 2);
  const countRow = (row: number, by: number) => {
    const at = row * docW;
    for (let x = left; x <= right; x++) if (mask[at + x]) columns[x] += by;
  };
  for (let row = Math.max(0, area.y0 - 2); row < Math.min(docH, area.y0 + 2); row++) countRow(row, 1);
  for (let y = area.y0; y <= area.y1; y++) {
    const top = Math.max(0, y - 2);
    const bottom = Math.min(docH - 1, y + 2);
    if (y + 2 < docH) countRow(y + 2, 1);
    if (y - 3 >= Math.max(0, area.y0 - 2)) countRow(y - 3, -1);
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
