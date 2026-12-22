/**
 * Generative expand: grows the canvas and paints the new border with the
 * on-device MI-GAN model (already used by Remove object, so nothing new to
 * download). The model sees 512 px windows at full resolution, filled from
 * the photo outward, so each window has real picture next to what it paints
 * and the result stays sharp however large the photo is.
 */
import { aiInpaint, type Box } from './AiInpaint';
import { chessDistance } from './MatteRefine';

export type ExpandPreset = 'around' | '1:1' | '4:5' | '9:16' | '16:9' | '3:2';

export interface ExpandPlan {
  width: number;
  height: number;
  /** Where the old picture's top-left corner lands. */
  dx: number;
  dy: number;
  /** Largest new border on one side, as a share of the photo's size on that axis. */
  perSide: number;
}

/** Larger results take too long and too much memory for the browser. */
export const MAX_EXPAND_PIXELS = 20_000_000;
/**
 * Beta limit: the model paints convincingly only close to real picture.
 * Further out it starts inventing things (walls in a sky), so a preset that
 * needs more than this much per side is not offered.
 */
export const MAX_PER_SIDE = 0.12;
const AROUND = MAX_PER_SIDE;

/**
 * New canvas for a preset: "around" adds a quarter of the size on every side;
 * a ratio gives the smallest canvas of that shape that holds the whole photo
 * (and still adds room when the photo already has that shape).
 */
export function planExpand(width: number, height: number, preset: ExpandPreset): ExpandPlan {
  let w: number;
  let h: number;
  if (preset === 'around') {
    w = Math.round(width * (1 + 2 * AROUND));
    h = Math.round(height * (1 + 2 * AROUND));
  } else {
    const [rw, rh] = preset.split(':').map(Number);
    const target = rw / rh;
    if (Math.abs(width / height - target) < 0.01) {
      w = Math.round(width * (1 + 2 * AROUND));
      h = Math.round(w / target);
    } else if (width / height > target) {
      w = width;
      h = Math.round(width / target);
    } else {
      h = height;
      w = Math.round(height * target);
    }
  }
  w = Math.max(width, w);
  h = Math.max(height, h);
  const dx = Math.floor((w - width) / 2);
  const dy = Math.floor((h - height) / 2);
  const perSide = Math.max((w - width - dx) / width, (h - height - dy) / height);
  return { width: w, height: h, dx, dy, perSide };
}

/** A grid of square windows of side `size`, `step` apart, covering the canvas. */
export function windowGrid(width: number, height: number, size: number, step: number): Box[] {
  const sw = Math.min(size, width);
  const sh = Math.min(size, height);
  const xs: number[] = [];
  const ys: number[] = [];
  for (let x = 0; ; x += step) {
    xs.push(Math.min(x, width - sw));
    if (x + sw >= width) break;
  }
  for (let y = 0; ; y += step) {
    ys.push(Math.min(y, height - sh));
    if (y + sh >= height) break;
  }
  const boxes: Box[] = [];
  for (const y of ys) for (const x of xs) boxes.push({ x, y, width: sw, height: sh });
  return boxes;
}

/** Counts inside a window: pixels still to paint in this ring, and real picture. */
function census(hole: Uint8Array, ring: Uint8Array, width: number, box: Box): { todo: number; known: number } {
  let todo = 0;
  let holes = 0;
  for (let y = box.y; y < box.y + box.height; y++) {
    const row = y * width;
    for (let x = box.x; x < box.x + box.width; x++) {
      holes += hole[row + x];
      todo += ring[row + x];
    }
  }
  return { todo, known: box.width * box.height - holes };
}

export class ExpandCancelled extends Error {
  constructor() {
    super('Generative expand cancelled');
  }
}

const SIZE = 512;
const STEP = 256;
/**
 * Each pass keeps only what lies this close to real picture. The model still
 * sees the whole hole, but painting far from anything known is where it
 * starts to invent things (buildings in a sky), so that waits for a later
 * pass that has the nearer ring as context.
 */
const RING = 128;

/**
 * Paints every hole pixel of `canvas` (hole[i] = 1), ring by ring outward
 * from the picture. Within a ring, windows with the most real picture go first.
 */
export async function fillByWindows(
  canvas: HTMLCanvasElement,
  hole: Uint8Array,
  onProgress?: (fraction: number) => void,
  isCancelled?: () => boolean
): Promise<void> {
  const { width, height } = canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available');
  const total = hole.reduce((a, v) => a + v, 0);
  if (total === 0) return;
  const grid = windowGrid(width, height, SIZE, STEP);
  let left = total;
  let guard = 400;
  const known = new Uint8Array(hole.length);

  while (left > 0 && guard > 0) {
    for (let i = 0; i < hole.length; i++) known[i] = hole[i] ? 0 : 1;
    const dist = chessDistance(known, width, height, RING);
    const ring = new Uint8Array(hole.length);
    let ringLeft = 0;
    for (let i = 0; i < hole.length; i++)
      if (hole[i] && dist[i] <= RING) {
        ring[i] = 1;
        ringLeft++;
      }
    if (ringLeft === 0) break;

    while (ringLeft > 0 && guard-- > 0) {
      if (isCancelled?.()) throw new ExpandCancelled();
      let box: Box | null = null;
      let bestKnown = -1;
      for (const b of grid) {
        const { todo, known: k } = census(hole, ring, width, b);
        if (todo > 0 && k > bestKnown) {
          box = b;
          bestKnown = k;
        }
      }
      if (!box) break;
      const result = await aiInpaint(canvas, hole, box);
      if (!result) {
        guard = 0;
        break;
      }
      // Keep only this ring's pixels; the rest of the hole waits for better context.
      const current = ctx.getImageData(box.x, box.y, box.width, box.height);
      const px = current.data;
      const painted = result.pixels.data;
      for (let y = 0; y < box.height; y++) {
        for (let x = 0; x < box.width; x++) {
          const i = (box.y + y) * width + box.x + x;
          if (!ring[i]) continue;
          const o = (y * box.width + x) * 4;
          px[o] = painted[o];
          px[o + 1] = painted[o + 1];
          px[o + 2] = painted[o + 2];
          px[o + 3] = 255;
          ring[i] = 0;
          hole[i] = 0;
          ringLeft--;
          left--;
        }
      }
      ctx.putImageData(current, box.x, box.y);
      onProgress?.(1 - left / total);
    }
  }
  if (left > 0) throw new Error('The border could not be painted');
}
