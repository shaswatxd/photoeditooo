import type { Rect } from '../types/editor';

/**
 * Helpers for pixel-mask selections (Select subject, magic wand, color range,
 * inverted or combined selections). A mask is `width × height` bytes laid out
 * row by row, relative to the selection's own rect.
 *
 * Masks come in two scales: 0/1 (magic wand, channels, pen) and 0..255
 * (feathered, color range, combined). A pixel counts as selected the same way
 * `SelectionMask.isInside` counts it.
 */
export function maskValueInside(v: number): boolean {
  return v > 128 || v === 1;
}

/** Mask value as alpha 0..255, so a 0/1 mask reads as fully selected. */
export function maskValueAlpha(v: number): number {
  return v === 1 ? 255 : v;
}

/** Smallest rect, in mask coordinates, that holds every selected pixel. */
export function maskTightBounds(mask: Uint8Array, width: number, height: number): Rect | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let rowMin = -1;
    let rowMax = -1;
    for (let x = 0; x < width; x++) {
      if (maskValueInside(mask[row + x])) {
        if (rowMin < 0) rowMin = x;
        rowMax = x;
      }
    }
    if (rowMin < 0) continue;
    if (rowMin < minX) minX = rowMin;
    if (rowMax > maxX) maxX = rowMax;
    if (y < minY) minY = y;
    maxY = y;
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/**
 * Horizontal runs of selected pixels, as flat triples `x, y, length` in mask
 * coordinates. Filling one rect per run gives exactly the selected area, which
 * is what clipping and filling need.
 */
export function maskRuns(
  mask: Uint8Array,
  width: number,
  height: number,
  bounds: Rect | null = maskTightBounds(mask, width, height)
): Int32Array {
  if (!bounds) return new Int32Array(0);
  const out: number[] = [];
  const right = bounds.x + bounds.width;
  for (let y = bounds.y; y < bounds.y + bounds.height; y++) {
    const row = y * width;
    let start = -1;
    for (let x = bounds.x; x <= right; x++) {
      const inside = x < right && maskValueInside(mask[row + x]);
      if (inside && start < 0) start = x;
      else if (!inside && start >= 0) {
        out.push(start, y, x - start);
        start = -1;
      }
    }
  }
  return Int32Array.from(out);
}

/**
 * The outline of the selected area: line segments along the pixel edges where
 * a selected pixel meets an unselected one (or the mask's border), as flat
 * quads `x1, y1, x2, y2` in mask coordinates. Straight stretches are merged into
 * one segment each, so a smooth edge stays a short list.
 */
export function maskOutline(
  mask: Uint8Array,
  width: number,
  height: number,
  bounds: Rect | null = maskTightBounds(mask, width, height)
): Int32Array {
  if (!bounds) return new Int32Array(0);
  const { x: left, y: top, width: w, height: h } = bounds;
  const out: number[] = [];
  // One pass to decide each pixel, padded by a ring of unselected pixels so
  // edges at the border need no special case. Only the selected part is looked at.
  const pw = w + 2;
  const bin = new Uint8Array(pw * (h + 2));
  for (let y = 0; y < h; y++) {
    const from = (top + y) * width + left;
    const to = (y + 1) * pw + 1;
    for (let x = 0; x < w; x++) if (maskValueInside(mask[from + x])) bin[to + x] = 1;
  }

  // Horizontal edges: the line y lies between rows y - 1 and y.
  for (let y = 0; y <= h; y++) {
    const above = y * pw + 1;
    const below = above + pw;
    let start = -1;
    // The ring makes the last column never an edge, which closes the stretch.
    for (let x = 0; x <= w; x++) {
      const edge = bin[above + x] !== bin[below + x];
      if (edge && start < 0) start = x;
      else if (!edge && start >= 0) {
        out.push(left + start, top + y, left + x, top + y);
        start = -1;
      }
    }
  }

  // Vertical edges: the line x lies between columns x - 1 and x. Walk row by
  // row and keep the open stretch of each line. The ring's last row closes them.
  const open = new Int32Array(w + 1).fill(-1);
  for (let y = 0; y <= h; y++) {
    const row = (y + 1) * pw;
    for (let x = 0; x <= w; x++) {
      const edge = bin[row + x] !== bin[row + x + 1];
      if (edge && open[x] < 0) open[x] = y;
      else if (!edge && open[x] >= 0) {
        out.push(left + x, top + open[x], left + x, top + y);
        open[x] = -1;
      }
    }
  }
  return Int32Array.from(out);
}

/**
 * Resamples a mask into a new rect of a new document, nearest pixel, so a
 * selection keeps its shape when its bounds are scaled or moved.
 *
 * `source` is a document-sized mask (`srcDocW × srcDocH`), `from` the part of it
 * to map, `to` where that part lands in the destination document.
 */
export function remapMask(
  source: Uint8Array,
  srcDocW: number,
  srcDocH: number,
  from: Rect,
  to: Rect,
  dstDocW: number,
  dstDocH: number
): Uint8Array {
  const out = new Uint8Array(dstDocW * dstDocH);
  if (from.width <= 0 || from.height <= 0 || to.width <= 0 || to.height <= 0) return out;
  const x0 = Math.max(0, Math.floor(to.x));
  const y0 = Math.max(0, Math.floor(to.y));
  const x1 = Math.min(dstDocW, Math.ceil(to.x + to.width));
  const y1 = Math.min(dstDocH, Math.ceil(to.y + to.height));
  const sx = from.width / to.width;
  const sy = from.height / to.height;
  for (let y = y0; y < y1; y++) {
    const srcY = Math.floor(from.y + (y - to.y + 0.5) * sy);
    if (srcY < 0 || srcY >= srcDocH) continue;
    const srcRow = srcY * srcDocW;
    const dstRow = y * dstDocW;
    for (let x = x0; x < x1; x++) {
      const srcX = Math.floor(from.x + (x - to.x + 0.5) * sx);
      if (srcX < 0 || srcX >= srcDocW) continue;
      out[dstRow + x] = source[srcRow + srcX];
    }
  }
  return out;
}
