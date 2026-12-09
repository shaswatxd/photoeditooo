/**
 * Magic eraser: erases pixels whose color is close to the clicked one.
 *
 * Works on raw RGBA data so it is easy to test. With `contiguous`, only pixels connected
 * to the clicked one are erased (like a flood fill); otherwise every matching pixel is.
 * With `smooth`, pixels just outside the tolerance fade in proportion to how close they
 * are, which removes the hard, jagged outline a plain cut leaves around a subject.
 * `allowed`, when given, limits the erase to pixels whose value there is non-zero
 * (a selection mask in the same layout as the pixels).
 */
export interface MagicEraseOptions {
  /** 0..100, as in the magic wand. */
  tolerance: number;
  contiguous: boolean;
  smooth: boolean;
}

export function magicErase(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  options: MagicEraseOptions,
  allowed?: Uint8Array | Uint8ClampedArray
): number {
  if (x < 0 || y < 0 || x >= width || y >= height) return 0;
  const seed = (y * width + x) * 4;
  if (data[seed + 3] === 0) return 0;
  const tr = data[seed], tg = data[seed + 1], tb = data[seed + 2];

  const tol = (Math.max(0, Math.min(100, options.tolerance)) / 100) * 441.7; // 441.7 = max RGB distance
  // Pixels up to this far still fade a little when smoothing.
  const soft = options.smooth ? Math.max(12, tol * 0.5) : 0;
  const dist = (p: number) => {
    const i = p * 4;
    const dr = data[i] - tr, dg = data[i + 1] - tg, db = data[i + 2] - tb;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };
  const usable = (p: number) => data[p * 4 + 3] > 0 && (!allowed || allowed[p] > 0);

  const total = width * height;
  // 1 = erase fully, 2 = edge candidate (just outside the tolerance)
  const mark = new Uint8Array(total);
  let erased = 0;

  if (options.contiguous) {
    // Every pixel enters the queue at most once, so a queue the size of the image
    // always suffices (a fixed cap would stop large fills partway).
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;
    const start = y * width + x;
    if (!usable(start)) return 0;
    mark[start] = 1;
    queue[tail++] = start;
    const visit = (n: number) => {
      if (mark[n] !== 0 || !usable(n)) return;
      const d = dist(n);
      if (d <= tol) {
        mark[n] = 1;
        queue[tail++] = n;
      } else if (d <= tol + soft) {
        mark[n] = 2;
      }
    };
    while (head < tail) {
      const p = queue[head++];
      const px = p % width;
      if (px > 0) visit(p - 1);
      if (px < width - 1) visit(p + 1);
      if (p >= width) visit(p - width);
      if (p < total - width) visit(p + width);
    }
  } else {
    for (let p = 0; p < total; p++) {
      if (!usable(p)) continue;
      const d = dist(p);
      if (d <= tol) mark[p] = 1;
      else if (d <= tol + soft) mark[p] = 2;
    }
  }

  for (let p = 0; p < total; p++) {
    if (mark[p] === 1) {
      data[p * 4 + 3] = 0;
      erased++;
    } else if (mark[p] === 2 && soft > 0) {
      // Closer to the erased color means more transparent.
      const keep = (dist(p) - tol) / soft;
      data[p * 4 + 3] = Math.round(data[p * 4 + 3] * Math.min(1, Math.max(0, keep)));
    }
  }
  return erased;
}
