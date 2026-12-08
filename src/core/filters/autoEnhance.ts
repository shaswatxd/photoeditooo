/**
 * One-click photo fix: light range, mid-tone brightness, color cast and color strength.
 *
 * Each step is measured from the image itself and held back by limits, so a photo that
 * already looks right changes very little. Fully transparent pixels are skipped when
 * measuring and left unchanged.
 */

/** Share of pixels ignored at each end when finding the black and white points. */
const CLIP = 0.003;
/** Target for the median brightness after the fix (0..1). */
const TARGET_MEDIAN = 0.47;
const GAMMA_MIN = 0.7;
const GAMMA_MAX = 1.45;
/**
 * How far a color cast moves toward neutral: 0 not at all, 1 fully neutral (which would
 * also take the warmth out of a sunset). Halfway reduces a cast in proportion to it.
 */
const CAST_STRENGTH = 0.5;
const CAST_GAIN_LIMIT = 0.25;
/** Extra saturation for dull colors; already strong colors get less. */
const VIBRANCE = 0.15;
/** Below this range (out of 255) an image counts as flat and is not stretched. */
const MIN_RANGE = 8;
/** Darkest and brightest output levels. */
const OUT_BLACK = 6;
const OUT_WHITE = 250;

const luma = (r: number, g: number, b: number) => 0.299 * r + 0.587 * g + 0.114 * b;

/** Lowest value once `clip` of the pixels are skipped from the dark end. */
export function histogramLow(hist: Uint32Array, total: number, clip: number): number {
  const skip = Math.floor(total * clip);
  let seen = 0;
  for (let v = 0; v < 256; v++) {
    seen += hist[v];
    if (seen > skip) return v;
  }
  return 255;
}

/** Highest value once `clip` of the pixels are skipped from the bright end. */
export function histogramHigh(hist: Uint32Array, total: number, clip: number): number {
  const skip = Math.floor(total * clip);
  let seen = 0;
  for (let v = 255; v >= 0; v--) {
    seen += hist[v];
    if (seen > skip) return v;
  }
  return 0;
}

export interface AutoEnhanceResult {
  /** Brightness black and white points found in the image, 0..255. */
  black: number;
  white: number;
  gamma: number;
  /** Per-channel gains used to reduce a color cast. */
  gains: [number, number, number];
}

/**
 * Applies a new brightness to one pixel by scaling its channels together, so its hue and
 * saturation stay the same. A strong color can only get as bright as its brightest
 * channel allows: it stops there rather than washing out toward white.
 */
function setLuma(r: number, g: number, b: number, target: number): [number, number, number] {
  const l = luma(r, g, b);
  if (l <= 0.5) return [target, target, target];
  const max = Math.max(r, g, b);
  const s = Math.min(target / l, 255 / max);
  return [r * s, g * s, b * s];
}

/** Saturation below which a pixel is taken to be something that should look gray. */
const NEUTRAL_SAT = 0.25;
/** Share of near-gray pixels needed before a cast is corrected at all. */
const MIN_NEUTRAL_SHARE = 0.02;

export function autoEnhance(imageData: ImageData): AutoEnhanceResult {
  const data = imageData.data;
  const lum = new Uint32Array(256);
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    lum[Math.round(luma(data[i], data[i + 1], data[i + 2]))]++;
    total++;
  }
  const none: AutoEnhanceResult = { black: 0, white: 255, gamma: 1, gains: [1, 1, 1] };
  if (total === 0) return none;

  // 1. Light: black and white points and a limited gamma, all on brightness only.
  let black = histogramLow(lum, total, CLIP);
  let white = histogramHigh(lum, total, CLIP);
  if (white - black < MIN_RANGE) {
    black = 0;
    white = 255;
  }
  const range = white - black;
  const medianNorm = Math.min(0.98, Math.max(0.02, (histogramLow(lum, total, 0.5) - black) / range));
  const gamma = Math.min(GAMMA_MAX, Math.max(GAMMA_MIN, Math.log(TARGET_MEDIAN) / Math.log(medianNorm)));
  // Output stops a little short of pure black and white, so dark and bright areas keep
  // a trace of their color and texture instead of flattening into solid blocks.
  const tone = new Float32Array(256);
  for (let v = 0; v < 256; v++) {
    const t = Math.pow(Math.min(1, Math.max(0, (v - black) / range)), gamma);
    tone[v] = OUT_BLACK + t * (OUT_WHITE - OUT_BLACK);
  }
  const toneOf = (l: number) => {
    const lo = Math.floor(l), hi = Math.min(255, lo + 1);
    return tone[lo] + (tone[hi] - tone[lo]) * (l - lo);
  };

  // 2. Color cast, measured only on near-gray mid-tone pixels: things that should look
  //    neutral show a cast clearly, while a photo that is orange on purpose (a sunset,
  //    a warm studio light) has few of them and is left as it is.
  let sr = 0, sg = 0, sb = 0, n = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const [r, g, b] = setLuma(data[i], data[i + 1], data[i + 2], toneOf(luma(data[i], data[i + 1], data[i + 2])));
    const l = luma(r, g, b);
    if (l < 40 || l > 215) continue;
    const max = Math.max(r, g, b);
    if ((max - Math.min(r, g, b)) / max > NEUTRAL_SAT) continue;
    sr += r; sg += g; sb += b; n++;
  }
  let gains: [number, number, number] = [1, 1, 1];
  if (n >= total * MIN_NEUTRAL_SHARE) {
    const gray = (sr + sg + sb) / (3 * n);
    const gain = (sum: number) => {
      const full = gray / Math.max(1, sum / n);
      const partial = 1 + (full - 1) * CAST_STRENGTH;
      return Math.min(1 + CAST_GAIN_LIMIT, Math.max(1 - CAST_GAIN_LIMIT, partial));
    };
    gains = [gain(sr), gain(sg), gain(sb)];
  }

  // 3. Apply light, cast and vibrance: dull colors gain more saturation than strong ones.
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    let [r, g, b] = setLuma(data[i], data[i + 1], data[i + 2], toneOf(luma(data[i], data[i + 1], data[i + 2])));
    r *= gains[0];
    g *= gains[1];
    b *= gains[2];
    const max = Math.max(r, g, b);
    if (max > 0) {
      const sat = (max - Math.min(r, g, b)) / max;
      const boost = VIBRANCE * (1 - sat);
      const l = luma(r, g, b);
      r = l + (r - l) * (1 + boost);
      g = l + (g - l) * (1 + boost);
      b = l + (b - l) * (1 + boost);
    }
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }

  return { black, white, gamma, gains };
}
