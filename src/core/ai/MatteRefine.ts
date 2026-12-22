/**
 * Pure helpers that turn a model's soft confidence map into a clean matte.
 *
 * Segmentation models leave three kinds of artefact that show up after
 * Remove Background:
 *  - stray islands of mid confidence floating in the background (hazy patches),
 *  - pin-holes inside the subject,
 *  - a wide, blurry edge band, because the mask is far smaller than the photo.
 *
 * `cleanConfidence` fixes the first two on a hard mask; `guidedCoefficients`
 * snaps the remaining edge to real image edges with a guided filter whose
 * linear coefficients can be upsampled cheaply to full resolution.
 */

/** Pixels at or above this confidence count as subject near the core. */
const FG_CUT = 0.5;
/** Pixels this sure form the subject core; models put real subjects here. */
const STRONG_CORE = 0.85;
/** Components smaller than this share of the largest one are dropped. */
const MIN_ISLAND_SHARE = 0.02;
/** Enclosed background holes smaller than this share of the subject are filled. */
const MAX_HOLE_SHARE = 0.0015;
/** Enclosed holes whose mean confidence reaches this are filled at any size. */
const UNSURE_HOLE_CONF = 0.3;

/** Labels 4-connected regions where `inside[i] === value`. Returns label per pixel (-1 elsewhere). */
function labelComponents(
  inside: Uint8Array,
  value: number,
  width: number,
  height: number
): { labels: Int32Array; sizes: number[]; touchesBorder: boolean[] } {
  const n = width * height;
  const labels = new Int32Array(n).fill(-1);
  const sizes: number[] = [];
  const touchesBorder: boolean[] = [];
  const stack = new Int32Array(n);

  for (let start = 0; start < n; start++) {
    if (inside[start] !== value || labels[start] !== -1) continue;
    const id = sizes.length;
    let size = 0;
    let border = false;
    let top = 0;
    stack[top++] = start;
    labels[start] = id;

    while (top > 0) {
      const p = stack[--top];
      size++;
      const x = p % width;
      const y = (p - x) / width;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) border = true;

      if (x > 0) {
        const q = p - 1;
        if (inside[q] === value && labels[q] === -1) { labels[q] = id; stack[top++] = q; }
      }
      if (x < width - 1) {
        const q = p + 1;
        if (inside[q] === value && labels[q] === -1) { labels[q] = id; stack[top++] = q; }
      }
      if (y > 0) {
        const q = p - width;
        if (inside[q] === value && labels[q] === -1) { labels[q] = id; stack[top++] = q; }
      }
      if (y < height - 1) {
        const q = p + width;
        if (inside[q] === value && labels[q] === -1) { labels[q] = id; stack[top++] = q; }
      }
    }
    sizes.push(size);
    touchesBorder.push(border);
  }
  return { labels, sizes, touchesBorder };
}

/**
 * Builds a hard subject mask (1 = subject) from model confidence, dropping
 * haze islands and filling pin-holes. Returns null when no subject survives.
 */
export function cleanConfidence(
  conf: Float32Array,
  width: number,
  height: number
): Uint8Array | null {
  const n = width * height;
  const core = new Uint8Array(n);
  for (let i = 0; i < n; i++) core[i] = conf[i] >= STRONG_CORE ? 1 : 0;

  // Mid confidence only counts right next to the core (real edges, hair);
  // broad mid-confidence haze (furniture, plants, shadows) is dropped.
  const reach = Math.max(3, Math.round(Math.max(width, height) / 128));
  const dist = chessDistance(core, width, height, reach);
  const hard = new Uint8Array(n);
  let any = false;
  for (let i = 0; i < n; i++) {
    if (conf[i] >= FG_CUT && dist[i] <= reach) {
      hard[i] = 1;
      any = true;
    }
  }
  if (!any) {
    // No confident core: fall back to the plain cut rather than erase everything.
    for (let i = 0; i < n; i++) hard[i] = conf[i] >= FG_CUT ? 1 : 0;
  }

  const fg = labelComponents(hard, 1, width, height);
  if (fg.sizes.length === 0) return null;

  const hasCore = new Array<boolean>(fg.sizes.length).fill(false);
  for (let i = 0; i < n; i++) {
    const id = fg.labels[i];
    if (id >= 0 && conf[i] >= STRONG_CORE) hasCore[id] = true;
  }

  let largest = 0;
  for (let id = 0; id < fg.sizes.length; id++) {
    if (hasCore[id] && fg.sizes[id] > largest) largest = fg.sizes[id];
  }
  // No confident core anywhere: fall back to size alone rather than erase everything.
  const requireCore = largest > 0;
  if (!requireCore) for (const size of fg.sizes) largest = Math.max(largest, size);

  const keep = fg.sizes.map(
    (size, id) => (!requireCore || hasCore[id]) && size >= largest * MIN_ISLAND_SHARE
  );

  let subjectArea = 0;
  for (let i = 0; i < n; i++) {
    const id = fg.labels[i];
    if (id >= 0 && !keep[id]) hard[i] = 0;
    if (hard[i]) subjectArea++;
  }
  if (subjectArea === 0) return null;

  const bg = labelComponents(hard, 0, width, height);
  const maxHole = subjectArea * MAX_HOLE_SHARE;
  // Real gaps (between arm and body) score near zero; holes the model was
  // half-sure about are uncertainty inside the subject, not background.
  const confSum = new Float64Array(bg.sizes.length);
  for (let i = 0; i < n; i++) {
    const id = bg.labels[i];
    if (id >= 0) confSum[id] += conf[i];
  }
  const fill = bg.sizes.map(
    (size, id) =>
      !bg.touchesBorder[id] && (size <= maxHole || confSum[id] / size >= UNSURE_HOLE_CONF)
  );
  for (let i = 0; i < n; i++) {
    const id = bg.labels[i];
    if (id >= 0 && fill[id]) hard[i] = 1;
  }

  return hard;
}

/**
 * Keeps only the region the user clicked: the confident component under the
 * point (or the nearest one), plus its soft edge. Click-to-segment models
 * often light up look-alike patches elsewhere (other fruit, bowl glints);
 * those are zeroed. `px`/`py` are 0..1 image coordinates. Returns null when
 * nothing confident is near the click.
 */
export function keepClickedRegion(
  conf: Float32Array,
  width: number,
  height: number,
  px: number,
  py: number
): Float32Array | null {
  const n = width * height;
  // Components are cut at the confident core, so a thin hazy bridge cannot
  // join the clicked object to the table or wall behind it.
  const hard = new Uint8Array(n);
  for (let i = 0; i < n; i++) hard[i] = conf[i] >= STRONG_CORE ? 1 : 0;
  const fg = labelComponents(hard, 1, width, height);
  if (fg.sizes.length === 0) return null;

  const cx = Math.min(width - 1, Math.max(0, Math.floor(px * width)));
  const cy = Math.min(height - 1, Math.max(0, Math.floor(py * height)));
  let target = fg.labels[cy * width + cx];
  if (target < 0) {
    // Clicked just off the object: take the nearest component within reach.
    const limit = Math.max(4, Math.round(Math.max(width, height) / 24));
    let best = Infinity;
    for (let y = Math.max(0, cy - limit); y <= Math.min(height - 1, cy + limit); y++) {
      for (let x = Math.max(0, cx - limit); x <= Math.min(width - 1, cx + limit); x++) {
        const id = fg.labels[y * width + x];
        if (id < 0) continue;
        const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (d < best) { best = d; target = id; }
      }
    }
    if (target < 0) return null;
  }

  const region = new Uint8Array(n);
  for (let i = 0; i < n; i++) region[i] = fg.labels[i] === target ? 1 : 0;
  const reach = Math.max(2, Math.round(Math.max(width, height) / 128));
  const dist = chessDistance(region, width, height, reach);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    if (region[i] || dist[i] <= reach) out[i] = conf[i];
  }
  return out;
}

/**
 * Drops regions of `conf` that a second model does not back up: a region
 * (above the cut) is kept when at least `minShare` of it is also foreground
 * in `support`. Both maps cover the same picture; `support` may be another
 * size. Used to clear look-alike blobs one people model sees on plain walls.
 */
export function keepSupportedRegions(
  conf: Float32Array,
  width: number,
  height: number,
  support: Float32Array,
  sw: number,
  sh: number,
  minShare = 0.3
): Float32Array {
  const n = width * height;
  const hard = new Uint8Array(n);
  for (let i = 0; i < n; i++) hard[i] = conf[i] >= FG_CUT ? 1 : 0;
  const fg = labelComponents(hard, 1, width, height);
  const backed = new Array<number>(fg.sizes.length).fill(0);
  for (let y = 0; y < height; y++) {
    const syy = Math.min(sh - 1, Math.floor(((y + 0.5) * sh) / height));
    for (let x = 0; x < width; x++) {
      const id = fg.labels[y * width + x];
      if (id < 0) continue;
      const sx = Math.min(sw - 1, Math.floor(((x + 0.5) * sw) / width));
      if (support[syy * sw + sx] >= FG_CUT) backed[id]++;
    }
  }
  const keep = fg.sizes.map((size, id) => backed[id] >= size * minShare);
  if (!keep.some(Boolean)) return conf;
  const region = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (fg.labels[i] >= 0 && keep[fg.labels[i]]) region[i] = 1;
  const reach = Math.max(2, Math.round(Math.max(width, height) / 128));
  const dist = chessDistance(region, width, height, reach);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) if (region[i] || (dist[i] <= reach && !hard[i])) out[i] = conf[i];
  return out;
}

/** In-place mean filter over a (2r+1)^2 window with edge-normalised counts. */
export function boxMean(src: Float32Array, width: number, height: number, r: number, out: Float32Array): void {
  const tmp = new Float32Array(src.length);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = 0;
    let count = 0;
    for (let x = 0; x <= Math.min(r, width - 1); x++) { sum += src[row + x]; count++; }
    for (let x = 0; x < width; x++) {
      tmp[row + x] = sum / count;
      const add = x + r + 1;
      const drop = x - r;
      if (add < width) { sum += src[row + add]; count++; }
      if (drop >= 0) { sum -= src[row + drop]; count--; }
    }
  }
  for (let x = 0; x < width; x++) {
    let sum = 0;
    let count = 0;
    for (let y = 0; y <= Math.min(r, height - 1); y++) { sum += tmp[y * width + x]; count++; }
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum / count;
      const add = y + r + 1;
      const drop = y - r;
      if (add < height) { sum += tmp[add * width + x]; count++; }
      if (drop >= 0) { sum -= tmp[drop * width + x]; count--; }
    }
  }
}

/**
 * Guided filter (He et al.) of `p` steered by grey guide `guide` (both 0..1).
 * Returns the smoothed linear coefficients so the caller can evaluate
 * `alpha = a * I + b` at any resolution ("fast guided filter").
 */
export function guidedCoefficients(
  guide: Float32Array,
  p: Float32Array,
  width: number,
  height: number,
  radius: number,
  eps: number
): { a: Float32Array; b: Float32Array } {
  const n = width * height;
  const meanI = new Float32Array(n);
  const meanP = new Float32Array(n);
  const work = new Float32Array(n);
  const corrI = new Float32Array(n);
  const corrIp = new Float32Array(n);

  boxMean(guide, width, height, radius, meanI);
  boxMean(p, width, height, radius, meanP);
  for (let i = 0; i < n; i++) work[i] = guide[i] * guide[i];
  boxMean(work, width, height, radius, corrI);
  for (let i = 0; i < n; i++) work[i] = guide[i] * p[i];
  boxMean(work, width, height, radius, corrIp);

  const a = work; // reuse
  const b = corrI; // reuse after reading
  for (let i = 0; i < n; i++) {
    const varI = corrI[i] - meanI[i] * meanI[i];
    const covIp = corrIp[i] - meanI[i] * meanP[i];
    const ai = covIp / (varI + eps);
    a[i] = ai;
    b[i] = meanP[i] - ai * meanI[i];
  }

  const meanA = new Float32Array(n);
  boxMean(a, width, height, radius, meanA);
  boxMean(b, width, height, radius, corrIp);
  return { a: meanA, b: corrIp };
}

/** Chessboard distance (capped at limit + 1) from every pixel to the nearest seed pixel. */
export function chessDistance(seed: Uint8Array, width: number, height: number, limit: number): Int32Array {
  const n = width * height;
  const dist = new Int32Array(n).fill(limit + 1);
  for (let i = 0; i < n; i++) if (seed[i]) dist[i] = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      let d = dist[i];
      if (d === 0) continue;
      if (x > 0) d = Math.min(d, dist[i - 1] + 1);
      if (y > 0) {
        d = Math.min(d, dist[i - width] + 1);
        if (x > 0) d = Math.min(d, dist[i - width - 1] + 1);
        if (x < width - 1) d = Math.min(d, dist[i - width + 1] + 1);
      }
      dist[i] = d;
    }
  }
  for (let y = height - 1; y >= 0; y--) {
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      let d = dist[i];
      if (d === 0) continue;
      if (x < width - 1) d = Math.min(d, dist[i + 1] + 1);
      if (y < height - 1) {
        d = Math.min(d, dist[i + width] + 1);
        if (x < width - 1) d = Math.min(d, dist[i + width + 1] + 1);
        if (x > 0) d = Math.min(d, dist[i + width - 1] + 1);
      }
      dist[i] = Math.min(d, limit + 1);
    }
  }
  return dist;
}

/**
 * Marks pixels within `band` px (chessboard distance) of the subject edge.
 * Outside this band the matte is forced fully in or out, so no haze survives
 * away from the outline.
 */
export function edgeBand(hard: Uint8Array, width: number, height: number, band: number): Uint8Array {
  const n = width * height;
  const edge = new Uint8Array(n);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const v = hard[i];
      if (
        (x > 0 && hard[i - 1] !== v) ||
        (x < width - 1 && hard[i + 1] !== v) ||
        (y > 0 && hard[i - width] !== v) ||
        (y < height - 1 && hard[i + width] !== v)
      ) {
        edge[i] = 1;
      }
    }
  }
  const dist = chessDistance(edge, width, height, band);
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = dist[i] <= band ? 1 : 0;
  return out;
}

/** Grey level (0..1) of an RGBA pixel flattened onto white, as the model saw it. */
export function flattenedLuma(rgba: Uint8ClampedArray, offset: number): number {
  const a = rgba[offset + 3] / 255;
  const luma = 0.299 * rgba[offset] + 0.587 * rgba[offset + 1] + 0.114 * rgba[offset + 2];
  return (luma * a + 255 * (1 - a)) / 255;
}

/**
 * Evaluates the guided-filter coefficients at full resolution against the
 * full-resolution photo, so the edge follows real detail instead of the
 * blocky low-res mask. Outside the edge band the hard mask wins outright.
 */
export function composeMatte(
  coeffs: { a: Float32Array; b: Float32Array },
  hard: Uint8Array,
  band: Uint8Array,
  sw: number,
  sh: number,
  rgba: Uint8ClampedArray,
  dw: number,
  dh: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(dw * dh);
  const scaleX = sw / dw;
  const scaleY = sh / dh;
  const { a, b } = coeffs;

  for (let y = 0; y < dh; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) * scaleY - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const wy = fy - y0;
    const ny = Math.min(sh - 1, Math.floor((y + 0.5) * scaleY));

    for (let x = 0; x < dw; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) * scaleX - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const wx = fx - x0;
      const nearest = ny * sw + Math.min(sw - 1, Math.floor((x + 0.5) * scaleX));
      const i = y * dw + x;

      if (!band[nearest]) {
        out[i] = hard[nearest] ? 255 : 0;
        continue;
      }

      const i00 = y0 * sw + x0;
      const i01 = y0 * sw + x1;
      const i10 = y1 * sw + x0;
      const i11 = y1 * sw + x1;
      const w00 = (1 - wx) * (1 - wy);
      const w01 = wx * (1 - wy);
      const w10 = (1 - wx) * wy;
      const w11 = wx * wy;
      const ai = a[i00] * w00 + a[i01] * w01 + a[i10] * w10 + a[i11] * w11;
      const bi = b[i00] * w00 + b[i01] * w01 + b[i10] * w10 + b[i11] * w11;

      const q = ai * flattenedLuma(rgba, i * 4) + bi;
      // Contrast stretch so residual haze at the rim drops out and the edge stays tight.
      const v = (q - 0.15) / 0.7;
      const alpha = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
      out[i] = alpha < 10 ? 0 : alpha > 245 ? 255 : alpha;
    }
  }
  return out;
}

/** Full pipeline at mask resolution + compose at photo resolution. */
export function refineMatte(
  conf: Float32Array,
  guide: Float32Array,
  sw: number,
  sh: number,
  rgba: Uint8ClampedArray,
  dw: number,
  dh: number
): Uint8ClampedArray | null {
  const hard = cleanConfidence(conf, sw, sh);
  if (!hard) return null;

  const radius = Math.max(2, Math.round(Math.max(sw, sh) / 160));
  const p = new Float32Array(sw * sh);
  for (let i = 0; i < p.length; i++) p[i] = hard[i];
  const coeffs = guidedCoefficients(guide, p, sw, sh, radius, 5e-4);
  const band = edgeBand(hard, sw, sh, radius * 2);
  return composeMatte(coeffs, hard, band, sw, sh, rgba, dw, dh);
}

/**
 * A point inside the confident core, as close to its centre of mass as
 * possible (the centroid of a bent pose can fall outside the body).
 * Returns 0..1 coordinates, or null when nothing is confident.
 */
export function corePoint(
  conf: Float32Array,
  width: number,
  height: number,
  threshold = 0.9
): { x: number; y: number } | null {
  let sx = 0;
  let sy = 0;
  let count = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (conf[y * width + x] >= threshold) {
        sx += x;
        sy += y;
        count++;
      }
    }
  }
  if (count === 0) return null;
  const cx = sx / count;
  const cy = sy / count;

  let best = -1;
  let bestDist = Infinity;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (conf[i] < threshold) continue;
      const d = (x - cx) * (x - cx) + (y - cy) * (y - cy);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
  }
  const bx = best % width;
  const by = (best - bx) / width;
  return { x: (bx + 0.5) / width, y: (by + 0.5) / height };
}

/** Object masks covering more than this share of the frame grabbed the background. */
const MAX_OBJECT_COVERAGE = 0.9;
/** Object masks below this share found nothing worth keeping. */
const MIN_OBJECT_COVERAGE = 0.004;

/** True when a general-object mask looks like a real object rather than a miss. */
export function plausibleObjectMask(coverage: number): boolean {
  return coverage >= MIN_OBJECT_COVERAGE && coverage <= MAX_OBJECT_COVERAGE;
}

/**
 * Merges the person model with the general-object model. The person model is
 * best at faces and hair; the object model catches what people wear or hold
 * (aprons, headwraps, bags) that person models often leave out.
 */
export function mergeConfidence(person: Float32Array, object: Float32Array): Float32Array {
  const out = new Float32Array(person.length);
  for (let i = 0; i < person.length; i++) {
    out[i] = person[i] > object[i] ? person[i] : object[i];
  }
  return out;
}

/** Real objects come out at 0.8-0.99 crispness; guesses on abstract images near 0.5. */
const MIN_OBJECT_CRISPNESS = 0.7;

/**
 * Share of a mask's pixels the model was sure about (1 = all clear-cut).
 * Hazy masks bring floor patches and shadows along with the object.
 */
export function maskCrispness(conf: Float32Array): number {
  let area = 0;
  let unsure = 0;
  for (let i = 0; i < conf.length; i++) {
    if (conf[i] >= 0.5) area++;
    if (conf[i] > 0.2 && conf[i] < 0.8) unsure++;
  }
  return 1 - unsure / (area + unsure || 1);
}

/** Only probes at least this crisp are merged when several qualify. */
export const MERGE_CRISPNESS = 0.9;

/** Where to probe for the main object when no person is in the photo. */
export const OBJECT_PROBES: ReadonlyArray<{ x: number; y: number }> = [
  { x: 0.5, y: 0.5 },
  { x: 0.5, y: 0.62 },
  { x: 0.5, y: 0.38 },
  { x: 0.38, y: 0.5 },
  { x: 0.62, y: 0.5 },
  { x: 0.5, y: 0.75 },
  { x: 0.5, y: 0.28 },
];

/**
 * How much a mask looks like one object rather than the backdrop: it should
 * be a reasonable size and stay off the frame edges, which backgrounds hug.
 * Returns -1 for masks that are not an object at all.
 */
export function objectScore(
  conf: Float32Array,
  width: number,
  height: number,
  rgba?: Uint8ClampedArray
): number {
  let area = 0;
  for (let i = 0; i < conf.length; i++) if (conf[i] >= 0.5) area++;
  const share = area / (conf.length || 1);
  if (!plausibleObjectMask(share)) return -1;
  // Real objects come out crisp; a grab of backdrop comes out hazy.
  const crisp = maskCrispness(conf);
  // Below this the model is guessing (abstract art, plain gradients): no object.
  if (crisp < MIN_OBJECT_CRISPNESS) return -1;

  // Subjects often stand on or run off the bottom edge, so it counts less.
  let border = 0;
  let borderOn = 0;
  for (let x = 0; x < width; x++) {
    border += 1.25;
    if (conf[x] >= 0.5) borderOn += 1;
    if (conf[(height - 1) * width + x] >= 0.5) borderOn += 0.25;
  }
  for (let y = 1; y < height - 1; y++) {
    border += 2;
    if (conf[y * width] >= 0.5) borderOn++;
    if (conf[y * width + width - 1] >= 0.5) borderOn++;
  }
  const touch = borderOn / (border || 1);
  if (touch > 0.35) return -1;
  // Touching the bottom and a side is a table, floor or ground, not an object.
  const sideShare = (fromX: number, step: number, length: number): number => {
    let on = 0;
    for (let k = 0; k < length; k++) if (conf[fromX + k * step] >= 0.5) on++;
    return on / (length || 1);
  };
  const bottom = sideShare((height - 1) * width, 1, width);
  const left = sideShare(0, width, height);
  const right = sideShare(width - 1, width, height);
  if (bottom >= 0.3 && (left >= 0.1 || right >= 0.1)) return -1;
  let score = share * (1 - touch) * (1 - touch) * crisp * crisp;

  if (rgba && rgba.length === conf.length * 4) {
    // Objects differ in colour from the backdrop; a cut that just grabbed a
    // patch of backdrop matches the frame edge colour.
    const inside = [0, 0, 0];
    const edge = [0, 0, 0];
    let nIn = 0;
    let nEdge = 0;
    const margin = Math.max(1, Math.round(Math.min(width, height) * 0.03));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const o = i * 4;
        if (conf[i] >= 0.5) {
          inside[0] += rgba[o];
          inside[1] += rgba[o + 1];
          inside[2] += rgba[o + 2];
          nIn++;
        } else if (x < margin || y < margin || x >= width - margin || y >= height - margin) {
          edge[0] += rgba[o];
          edge[1] += rgba[o + 1];
          edge[2] += rgba[o + 2];
          nEdge++;
        }
      }
    }
    if (nIn > 0 && nEdge > 0) {
      const d = Math.hypot(
        inside[0] / nIn - edge[0] / nEdge,
        inside[1] / nIn - edge[1] / nEdge,
        inside[2] / nIn - edge[2] / nEdge
      );
      score *= 0.15 + d / 441.7;
    }
  }
  return score;
}

/** A person mask this sure of itself is trusted even without a visible face. */
const SURE_PERSON_CORE = 0.85;
const SURE_PERSON_CRISP = 0.85;

/**
 * Person models also fire on fruit, shoes and mugs, with a vague mask that
 * drags in leaves and shadows. A real person shows a face, or (seen from
 * behind) a mask that is confident and crisp.
 */
export function looksLikePerson(conf: Float32Array, faceCount: number): boolean {
  if (faceCount > 0) return true;
  let solid = 0;
  let core = 0;
  let unsure = 0;
  for (let i = 0; i < conf.length; i++) {
    const v = conf[i];
    if (v >= 0.5) solid++;
    if (v >= 0.9) core++;
    if (v > 0.2 && v < 0.8) unsure++;
  }
  if (solid === 0) return false;
  const coreShare = core / solid;
  const crisp = 1 - unsure / (solid + unsure);
  return coreShare >= SURE_PERSON_CORE && crisp >= SURE_PERSON_CRISP;
}

