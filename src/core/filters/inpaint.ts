/**
 * Fills a hole in an image with texture copied from around it (PatchMatch image
 * completion, the approach behind content-aware fill).
 *
 * Each pixel in the hole is rebuilt from small square patches found elsewhere in the
 * image that best continue what surrounds the hole. It runs coarse to fine: the overall
 * structure is settled on a small copy, then refined at full size. Only the area around
 * the hole is used, which keeps it fast and makes it prefer nearby texture.
 */

const RADIUS = 3; // patches are 7×7
const MAX_LEVEL_SIZE = 72; // the coarsest level is about this big
const MAX_LEVELS = 6;

interface Level {
  w: number;
  h: number;
  /** RGBA as floats. */
  img: Float32Array;
  /** 1 where the pixel must be filled. */
  hole: Uint8Array;
}

/** Halves an image; a pixel is in the hole when any of its four sources was. */
function downsample(l: Level): Level {
  const w = Math.max(1, l.w >> 1);
  const h = Math.max(1, l.h >> 1);
  const img = new Float32Array(w * h * 4);
  const hole = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let n = 0;
      const acc = [0, 0, 0, 0];
      let inHole = 0;
      for (let dy = 0; dy < 2; dy++)
        for (let dx = 0; dx < 2; dx++) {
          const sx = Math.min(l.w - 1, x * 2 + dx);
          const sy = Math.min(l.h - 1, y * 2 + dy);
          const s = sy * l.w + sx;
          if (l.hole[s]) {
            inHole = 1;
            continue;
          }
          for (let c = 0; c < 4; c++) acc[c] += l.img[s * 4 + c];
          n++;
        }
      const p = y * w + x;
      hole[p] = inHole;
      if (n) for (let c = 0; c < 4; c++) img[p * 4 + c] = acc[c] / n;
    }
  return { w, h, img, hole };
}

/** Rough first guess for the hole: grow inward, each pixel the average of known neighbors. */
function diffuse(l: Level): void {
  const known = new Uint8Array(l.w * l.h);
  for (let p = 0; p < known.length; p++) known[p] = l.hole[p] ? 0 : 1;
  let remaining = true;
  while (remaining) {
    remaining = false;
    const next: number[] = [];
    for (let y = 0; y < l.h; y++)
      for (let x = 0; x < l.w; x++) {
        const p = y * l.w + x;
        if (known[p]) continue;
        let n = 0;
        const acc = [0, 0, 0, 0];
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= l.w || ny >= l.h) continue;
            const q = ny * l.w + nx;
            if (!known[q]) continue;
            for (let c = 0; c < 4; c++) acc[c] += l.img[q * 4 + c];
            n++;
          }
        if (n) {
          for (let c = 0; c < 4; c++) l.img[p * 4 + c] = acc[c] / n;
          next.push(p);
        } else remaining = true;
      }
    if (next.length === 0) break;
    for (const p of next) known[p] = 1;
  }
}

/** Centers whose whole patch is known: the places texture may be copied from. */
function sourceCenters(l: Level): { list: Int32Array; ok: Uint8Array } {
  const ok = new Uint8Array(l.w * l.h);
  // A pixel is a valid center when no hole pixel lies within RADIUS of it.
  const near = new Uint8Array(l.w * l.h);
  for (let y = 0; y < l.h; y++)
    for (let x = 0; x < l.w; x++) {
      if (!l.hole[y * l.w + x]) continue;
      for (let dy = -RADIUS; dy <= RADIUS; dy++)
        for (let dx = -RADIUS; dx <= RADIUS; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < l.w && ny < l.h) near[ny * l.w + nx] = 1;
        }
    }
  const list: number[] = [];
  for (let y = RADIUS; y < l.h - RADIUS; y++)
    for (let x = RADIUS; x < l.w - RADIUS; x++) {
      const p = y * l.w + x;
      if (!near[p]) {
        ok[p] = 1;
        list.push(p);
      }
    }
  return { list: Int32Array.from(list), ok };
}

/** Sum of squared differences between the patches at a (target) and b (source). */
function patchDistance(l: Level, a: number, b: number, limit: number): number {
  const { w, h, img } = l;
  const ax = a % w, ay = (a - ax) / w;
  // The part of the patch inside the image; sources always lie fully inside.
  const x0 = ax < RADIUS ? -ax : -RADIUS;
  const x1 = ax + RADIUS >= w ? w - 1 - ax : RADIUS;
  const y0 = ay < RADIUS ? -ay : -RADIUS;
  const y1 = ay + RADIUS >= h ? h - 1 - ay : RADIUS;
  const shift = (b - a) * 4;
  let d = 0;
  for (let dy = y0; dy <= y1; dy++) {
    let i = (a + dy * w + x0) * 4;
    for (const end = (a + dy * w + x1) * 4; i <= end; i += 4) {
      const j = i + shift;
      const r = img[i] - img[j], g = img[i + 1] - img[j + 1], bb = img[i + 2] - img[j + 2];
      const al = img[i + 3] - img[j + 3];
      d += r * r + g * g + bb * bb + al * al;
    }
    if (d > limit) return d; // already worse than the best so far
  }
  return d;
}

/** Target centers: every pixel whose patch touches the hole. */
function targetCenters(l: Level): Int32Array {
  const mark = new Uint8Array(l.w * l.h);
  for (let y = 0; y < l.h; y++)
    for (let x = 0; x < l.w; x++) {
      if (!l.hole[y * l.w + x]) continue;
      for (let dy = -RADIUS; dy <= RADIUS; dy++)
        for (let dx = -RADIUS; dx <= RADIUS; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < l.w && ny < l.h) mark[ny * l.w + nx] = 1;
        }
    }
  const out: number[] = [];
  for (let p = 0; p < mark.length; p++) if (mark[p]) out.push(p);
  return Int32Array.from(out);
}

type Rng = () => number;
function makeRng(seed: number): Rng {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/**
 * Runs PatchMatch on one level. `nnf` holds the source center for each target center (-1 for
 * none) and is refined in place; then hole pixels are rebuilt by weighted voting.
 */
function solveLevel(l: Level, nnf: Int32Array, iterations: number, rng: Rng): void {
  const { list: sources, ok } = sourceCenters(l);
  if (sources.length === 0) return;
  const targets = targetCenters(l);
  const dist = new Float64Array(l.w * l.h);
  const randomSource = () => sources[Math.floor(rng() * sources.length)];

  for (const t of targets) {
    let s = nnf[t];
    if (s < 0 || !ok[s]) s = randomSource();
    nnf[t] = s;
    dist[t] = patchDistance(l, t, s, Infinity);
  }

  const maxRadius = Math.max(l.w, l.h);
  for (let it = 0; it < iterations; it++) {
    const forward = it % 2 === 0;
    const step = forward ? 1 : -1;
    for (let k = 0; k < targets.length; k++) {
      const t = targets[forward ? k : targets.length - 1 - k];
      let best = nnf[t];
      let bestD = dist[t];
      const tx = t % l.w;
      const try1 = (cand: number) => {
        if (cand < 0 || cand >= ok.length || !ok[cand] || cand === best) return;
        const d = patchDistance(l, t, cand, bestD);
        if (d < bestD) {
          bestD = d;
          best = cand;
        }
      };
      // Propagation: a neighbor's good match, shifted by one, is often good here too.
      const left = t - step;
      if (tx - step >= 0 && tx - step < l.w && nnf[left] >= 0) {
        const s = nnf[left] + step;
        if ((s % l.w) - (nnf[left] % l.w) === step) try1(s);
      }
      const up = t - step * l.w;
      if (up >= 0 && up < nnf.length && nnf[up] >= 0) try1(nnf[up] + step * l.w);
      // Random search around the current best, in shrinking windows.
      const bx = best % l.w, by = (best - bx) / l.w;
      for (let r = maxRadius; r >= 1; r >>= 1) {
        const x = Math.round(bx + (rng() * 2 - 1) * r);
        const y = Math.round(by + (rng() * 2 - 1) * r);
        if (x >= 0 && y >= 0 && x < l.w && y < l.h) try1(y * l.w + x);
      }
      // One fully random try keeps it from getting stuck in one corner.
      try1(randomSource());
      nnf[t] = best;
      dist[t] = bestD;
    }

    // Voting: each hole pixel becomes a weighted mix of what the patches covering it suggest.
    const area = (2 * RADIUS + 1) ** 2;
    let mean = 0;
    for (const t of targets) mean += dist[t];
    mean = Math.max(1, mean / Math.max(1, targets.length) / area);
    const acc = new Float32Array(l.w * l.h * 5);
    for (const t of targets) {
      const s = nnf[t];
      const w = Math.exp(-(dist[t] / area) / (2 * mean));
      const tx = t % l.w, ty = (t - tx) / l.w;
      const sx = s % l.w, sy = (s - sx) / l.w;
      for (let dy = -RADIUS; dy <= RADIUS; dy++)
        for (let dx = -RADIUS; dx <= RADIUS; dx++) {
          const x = tx + dx, y = ty + dy;
          if (x < 0 || y < 0 || x >= l.w || y >= l.h) continue;
          const p = y * l.w + x;
          if (!l.hole[p]) continue;
          const q = ((sy + dy) * l.w + sx + dx) * 4;
          const a = p * 5;
          acc[a] += l.img[q] * w;
          acc[a + 1] += l.img[q + 1] * w;
          acc[a + 2] += l.img[q + 2] * w;
          acc[a + 3] += l.img[q + 3] * w;
          acc[a + 4] += w;
        }
    }
    for (let p = 0; p < l.w * l.h; p++) {
      if (!l.hole[p] || acc[p * 5 + 4] <= 0) continue;
      const a = p * 5;
      for (let c = 0; c < 4; c++) l.img[p * 4 + c] = acc[a + c] / acc[a + 4];
    }
  }
}

export interface InpaintOptions {
  /** Seed for the random search, so results can be repeated. */
  seed?: number;
}

/**
 * Fills the pixels where `hole` is non-zero, in place. `data` is RGBA, `hole` one byte
 * per pixel. Returns false when there is nothing to fill or no texture to copy from.
 */
export function inpaint(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  hole: Uint8Array,
  options: InpaintOptions = {}
): boolean {
  // Bounding box of the hole.
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (hole[y * width + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return false;

  // Work on the area around the hole: room to find texture, still fast.
  const margin = Math.max(24, Math.round(Math.max(x1 - x0, y1 - y0) * 1.2));
  const rx = Math.max(0, x0 - margin);
  const ry = Math.max(0, y0 - margin);
  const rw = Math.min(width, x1 + margin + 1) - rx;
  const rh = Math.min(height, y1 + margin + 1) - ry;

  const base: Level = { w: rw, h: rh, img: new Float32Array(rw * rh * 4), hole: new Uint8Array(rw * rh) };
  for (let y = 0; y < rh; y++)
    for (let x = 0; x < rw; x++) {
      const src = ((ry + y) * width + rx + x) * 4;
      const p = y * rw + x;
      for (let c = 0; c < 4; c++) base.img[p * 4 + c] = data[src + c];
      base.hole[p] = hole[(ry + y) * width + rx + x] ? 1 : 0;
    }

  const levels: Level[] = [base];
  while (
    levels.length < MAX_LEVELS &&
    Math.max(levels[levels.length - 1].w, levels[levels.length - 1].h) > MAX_LEVEL_SIZE
  ) {
    levels.push(downsample(levels[levels.length - 1]));
  }

  const rng = makeRng(options.seed ?? 0x9e3779b9);
  diffuse(levels[levels.length - 1]);
  const coarsest = levels[levels.length - 1];
  let nnf = new Int32Array(coarsest.w * coarsest.h).fill(-1);

  for (let li = levels.length - 1; li >= 0; li--) {
    const l = levels[li];
    if (li < levels.length - 1) {
      // Start this level from the one below: upsample its fill and its matches.
      const prev = levels[li + 1];
      for (let y = 0; y < l.h; y++)
        for (let x = 0; x < l.w; x++) {
          const p = y * l.w + x;
          if (!l.hole[p]) continue;
          const q = Math.min(prev.h - 1, y >> 1) * prev.w + Math.min(prev.w - 1, x >> 1);
          for (let c = 0; c < 4; c++) l.img[p * 4 + c] = prev.img[q * 4 + c];
        }
      const up = new Int32Array(l.w * l.h).fill(-1);
      for (let t = 0; t < nnf.length; t++) {
        const s = nnf[t];
        if (s < 0) continue;
        const tx = t % prev.w, ty = (t - tx) / prev.w;
        const sx = s % prev.w, sy = (s - sx) / prev.w;
        for (let dy = 0; dy < 2; dy++)
          for (let dx = 0; dx < 2; dx++) {
            const nx = tx * 2 + dx, ny = ty * 2 + dy;
            const mx = sx * 2 + dx, my = sy * 2 + dy;
            if (nx < l.w && ny < l.h && mx < l.w && my < l.h) up[ny * l.w + nx] = my * l.w + mx;
          }
      }
      nnf = up;
    }
    const iterations = li === 0 ? 3 : li === levels.length - 1 ? 7 : 5;
    solveLevel(l, nnf, iterations, rng);
  }

  // Write the filled pixels back.
  let any = false;
  for (let y = 0; y < rh; y++)
    for (let x = 0; x < rw; x++) {
      const p = y * rw + x;
      if (!base.hole[p]) continue;
      const dst = ((ry + y) * width + rx + x) * 4;
      for (let c = 0; c < 4; c++) data[dst + c] = base.img[p * 4 + c];
      any = true;
    }
  return any;
}
