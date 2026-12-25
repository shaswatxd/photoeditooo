/**
 * Pure helpers around the depth model (Depth Anything V2 Small): input size,
 * a sky mask from depth, and a depth-dependent blur. The model returns
 * relative inverse depth: larger is nearer, and open sky comes out near zero.
 */

/** Model input size: long edge `target`, both sides multiples of 14 (the ViT patch). */
export function depthInputSize(width: number, height: number, target = 518): { width: number; height: number } {
  const k = target / Math.max(width, height);
  const snap = (v: number) => Math.max(14, Math.round((v * k) / 14) * 14);
  return { width: snap(width), height: snap(height) };
}

/** Scales raw model output to 0 (farthest) .. 1 (nearest). */
export function normalizeDepth(raw: Float32Array): Float32Array {
  let min = Infinity;
  let max = -Infinity;
  for (const v of raw) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const out = new Float32Array(raw.length);
  const span = max - min;
  if (!(span > 0)) return out;
  for (let i = 0; i < raw.length; i++) out[i] = (raw[i] - min) / span;
  return out;
}

/** Sky must be at most this share of the nearest value to count as "infinitely far". */
const SKY_FAR = 0.02;
/** Below this share of the frame there is no sky worth selecting. */
const MIN_SKY_SHARE = 0.01;

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * Sky confidence (0..1) from raw depth: pixels the model puts at "infinity"
 * that connect to the top edge. Far walls indoors stay well above zero, so
 * they are not taken for sky. Returns null when there is no sky.
 */
export function skyConfidence(raw: Float32Array, width: number, height: number): Float32Array | null {
  let max = 0;
  for (const v of raw) if (v > max) max = v;
  if (!(max > 0)) return null;
  const t = max * SKY_FAR;
  const loose = t * 3;

  // Flood fill from the top row through pixels that are far enough.
  const n = width * height;
  const reached = new Uint8Array(n);
  const stack = new Int32Array(n);
  let top = 0;
  for (let x = 0; x < width; x++) {
    if (raw[x] < loose) {
      reached[x] = 1;
      stack[top++] = x;
    }
  }
  while (top > 0) {
    const p = stack[--top];
    const x = p % width;
    const y = (p - x) / width;
    const visit = (q: number) => {
      if (!reached[q] && raw[q] < loose) {
        reached[q] = 1;
        stack[top++] = q;
      }
    };
    if (x > 0) visit(p - 1);
    if (x < width - 1) visit(p + 1);
    if (y > 0) visit(p - width);
    if (y < height - 1) visit(p + width);
  }

  const conf = new Float32Array(n);
  let sum = 0;
  for (let i = 0; i < n; i++) {
    if (!reached[i]) continue;
    conf[i] = 1 - smoothstep(t * 0.5, loose, raw[i]);
    sum += conf[i];
  }
  return sum >= n * MIN_SKY_SHARE ? conf : null;
}

/** Bilinear resize of a single-channel map. */
export function resizeMap(src: Float32Array, sw: number, sh: number, dw: number, dh: number): Float32Array {
  const out = new Float32Array(dw * dh);
  const fx = sw / dw;
  const fy = sh / dh;
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(sh - 1, Math.max(0, (y + 0.5) * fy - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const wy = sy - y0;
    for (let x = 0; x < dw; x++) {
      const sx = Math.min(sw - 1, Math.max(0, (x + 0.5) * fx - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const wx = sx - x0;
      const a = src[y0 * sw + x0] * (1 - wx) + src[y0 * sw + x1] * wx;
      const b = src[y1 * sw + x0] * (1 - wx) + src[y1 * sw + x1] * wx;
      out[y * dw + x] = a * (1 - wy) + b * wy;
    }
  }
  return out;
}

/**
 * How much each pixel is blurred (0..1), from normalized depth (1 = near).
 * `focus` is the depth kept sharp, `range` how far from it the blur reaches full.
 */
export function blurAmountMap(depth: Float32Array, focus: number, range = 0.45): Float32Array {
  const out = new Float32Array(depth.length);
  const sharpBand = 0.08;
  for (let i = 0; i < depth.length; i++) {
    const off = Math.abs(depth[i] - focus) - sharpBand;
    out[i] = off <= 0 ? 0 : Math.min(1, off / range);
  }
  return out;
}

/**
 * One separable box blur pass (sliding sum) over interleaved 4-channel floats. The vertical
 * pass keeps a sum per column and walks row by row: going down one column at a time would
 * wait for memory at almost every pixel.
 */
function boxPass(src: Float32Array, dst: Float32Array, width: number, height: number, r: number, horizontal: boolean) {
  const norm = 1 / (2 * r + 1);
  const row = width * 4;
  if (horizontal) {
    for (let base = 0; base < row * height; base += row) {
      let s0 = 0;
      let s1 = 0;
      let s2 = 0;
      let s3 = 0;
      for (let k = -r; k <= r; k++) {
        const i = base + Math.min(width - 1, Math.max(0, k)) * 4;
        s0 += src[i];
        s1 += src[i + 1];
        s2 += src[i + 2];
        s3 += src[i + 3];
      }
      for (let x = 0; x < width; x++) {
        const o = base + x * 4;
        dst[o] = s0 * norm;
        dst[o + 1] = s1 * norm;
        dst[o + 2] = s2 * norm;
        dst[o + 3] = s3 * norm;
        const out = base + (x > r ? x - r : 0) * 4;
        const inn = base + (x + r + 1 < width ? x + r + 1 : width - 1) * 4;
        s0 += src[inn] - src[out];
        s1 += src[inn + 1] - src[out + 1];
        s2 += src[inn + 2] - src[out + 2];
        s3 += src[inn + 3] - src[out + 3];
      }
    }
    return;
  }
  const sums = new Float64Array(row);
  for (let k = -r; k <= r; k++) {
    const base = Math.min(height - 1, Math.max(0, k)) * row;
    for (let i = 0; i < row; i++) sums[i] += src[base + i];
  }
  for (let y = 0; y < height; y++) {
    const o = y * row;
    const out = Math.max(0, y - r) * row;
    const inn = Math.min(height - 1, y + r + 1) * row;
    for (let i = 0; i < row; i++) {
      dst[o + i] = sums[i] * norm;
      sums[i] += src[inn + i] - src[out + i];
    }
  }
}

/** Gaussian-like blur: three box passes each way. Works on premultiplied floats. */
function blurFloat(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const r = Math.max(1, Math.round(radius / Math.sqrt(3)));
  const a = new Float32Array(src);
  const b = new Float32Array(src.length);
  for (let pass = 0; pass < 3; pass++) {
    boxPass(a, b, width, height, r, true);
    boxPass(b, a, width, height, r, false);
  }
  return a;
}

/**
 * Blurs `rgba` more where `amount` (0..1 per pixel) is higher, up to
 * `maxRadius` px, by blending between a few blur levels. Returns new pixels.
 */
export function depthBlur(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  amount: Float32Array,
  maxRadius: number,
  onLevel?: (done: number, total: number) => void
): Uint8ClampedArray<ArrayBuffer> {
  const n = width * height;
  const premul = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = rgba[i * 4 + 3] / 255;
    premul[i * 4] = rgba[i * 4] * a;
    premul[i * 4 + 1] = rgba[i * 4 + 1] * a;
    premul[i * 4 + 2] = rgba[i * 4 + 2] * a;
    premul[i * 4 + 3] = rgba[i * 4 + 3];
  }
  const LEVELS = 4;
  const levels: Float32Array[] = [premul];
  for (let l = 1; l <= LEVELS; l++) {
    levels.push(blurFloat(premul, width, height, (maxRadius * l) / LEVELS));
    onLevel?.(l, LEVELS);
  }
  const out = new Uint8ClampedArray(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) {
    const pos = Math.min(1, Math.max(0, amount[i])) * LEVELS;
    const lo = Math.min(LEVELS - 1, Math.floor(pos));
    const t = pos - lo;
    const A = levels[lo];
    const B = levels[lo + 1];
    const o = i * 4;
    const alpha = A[o + 3] * (1 - t) + B[o + 3] * t;
    out[o + 3] = alpha;
    if (alpha > 0) {
      const k = 255 / alpha;
      for (let c = 0; c < 3; c++) out[o + c] = (A[o + c] * (1 - t) + B[o + c] * t) * k;
    }
  }
  return out;
}

export interface DepthBlurJob {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  /** Raw model output, at its own size. */
  depth: { raw: Float32Array; width: number; height: number };
  /** Depth kept sharp: 0 (nearest) .. 1 (farthest). */
  focus: number;
  radius: number;
}

/** The whole depth blur of an image, from raw model output. */
export function blurByDepth(job: DepthBlurJob, onLevel?: (done: number, total: number) => void) {
  const { rgba, width, height, depth, focus, radius } = job;
  const near = resizeMap(normalizeDepth(depth.raw), depth.width, depth.height, width, height);
  return depthBlur(rgba, width, height, blurAmountMap(near, 1 - focus), radius, onLevel);
}
