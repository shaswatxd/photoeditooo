/**
 * Masks for "Remove object". Both helpers work only inside the box around what
 * was drawn, so a small removal on a large photo stays quick.
 */
import type { Point } from '../types/editor';

/** Mask (255 = remove) of a round brush stroke through `points`. */
export function strokeMask(points: Point[], radius: number, width: number, height: number): Uint8Array {
  const mask = new Uint8Array(width * height);
  const r = Math.max(0.5, radius);
  const r2 = r * r;
  const dab = (cx: number, cy: number) => {
    const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(width - 1, Math.ceil(cx + r));
    const y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(height - 1, Math.ceil(cy + r));
    for (let y = y0; y <= y1; y++) {
      const dy = y + 0.5 - cy;
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx;
        if (dx * dx + dy * dy <= r2) mask[y * width + x] = 255;
      }
    }
  };
  dab(points[0].x, points[0].y);
  // Dabs a quarter radius apart leave no gaps between pointer samples.
  const step = Math.max(0.5, r / 4);
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1], b = points[i];
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / step);
    for (let k = 1; k <= n; k++) dab(a.x + ((b.x - a.x) * k) / n, a.y + ((b.y - a.y) * k) / n);
  }
  return mask;
}

/**
 * `mask` (on where > 128) grown by `grow` px in every direction (a square), as
 * 0/255. Null when the mask is empty.
 */
export function growMask(
  mask: Uint8Array | Uint8ClampedArray,
  width: number,
  height: number,
  grow: number
): Uint8Array | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++)
      if (mask[row + x] > 128) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  }
  if (x1 < 0) return null;
  const bx0 = Math.max(0, x0 - grow), bx1 = Math.min(width - 1, x1 + grow);
  const by0 = Math.max(0, y0 - grow), by1 = Math.min(height - 1, y1 + grow);
  // Separable: grow along rows, then along columns, counting "on" pixels in a sliding window.
  const rows = new Uint8Array(width * height);
  for (let y = y0; y <= y1; y++) {
    const row = y * width;
    let count = 0;
    for (let x = bx0 - grow; x <= bx1; x++) {
      const add = x + grow;
      if (add <= bx1 + grow && add < width && add >= 0 && mask[row + add] > 128) count++;
      const drop = x - grow - 1;
      if (drop >= 0 && drop < width && mask[row + drop] > 128) count--;
      if (x >= bx0) rows[row + x] = count > 0 ? 1 : 0;
    }
  }
  const out = new Uint8Array(width * height);
  for (let x = bx0; x <= bx1; x++) {
    let count = 0;
    for (let y = by0 - grow; y <= by1; y++) {
      const add = y + grow;
      if (add >= y0 && add <= y1 && rows[add * width + x]) count++;
      const drop = y - grow - 1;
      if (drop >= y0 && drop <= y1 && rows[drop * width + x]) count--;
      if (y >= by0) out[y * width + x] = count > 0 ? 255 : 0;
    }
  }
  return out;
}
