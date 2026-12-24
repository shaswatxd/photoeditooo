/**
 * Lightroom-style Detail & Atmospheric enhancement:
 * - Dehaze (-100..100): Dark-channel atmospheric scattering recovery / haze addition
 * - Texture (-100..100): Fine-scale local detail boost or smoothing (2px radius)
 * - Clarity (-100..100): Midtone-weighted mid-scale local contrast (10px radius)
 * - Denoise (0..100): Edge-preserving bilateral filter for noise reduction
 */

export interface DetailEnhanceParams {
  dehaze: number;  // -100 to 100
  texture: number; // -100 to 100
  clarity: number; // -100 to 100
  denoise: number; // 0 to 100
}

export const DEFAULT_DETAIL_PARAMS: DetailEnhanceParams = {
  dehaze: 0,
  texture: 0,
  clarity: 0,
  denoise: 0,
};

/** How far a pixel looks at its neighbours when there is no dehaze, in pixels: denoise plus the clarity blur. */
export const DETAIL_REACH = 13;

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

function scaledRadius(radius: number, scale: number): number {
  return Math.max(1, Math.round(radius * scale));
}

/** O(N) separable horizontal + vertical box blur on a single-channel Float32Array. */
function boxBlurFloat(src: Float32Array, width: number, height: number, radius: number): Float32Array {
  const r = Math.max(1, Math.min(radius, Math.max(width, height) - 1));
  const tmp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);
  const invWindow = 1 / (2 * r + 1);

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let sum = src[row] * (r + 1);
    for (let x = 1; x <= r; x++) {
      sum += src[row + Math.min(x, width - 1)];
    }
    for (let x = 0; x < width; x++) {
      tmp[row + x] = sum * invWindow;
      const addIdx = Math.min(x + r + 1, width - 1);
      const remIdx = Math.max(x - r, 0);
      sum += src[row + addIdx] - src[row + remIdx];
    }
  }

  // Vertical pass
  for (let x = 0; x < width; x++) {
    let sum = tmp[x] * (r + 1);
    for (let y = 1; y <= r; y++) {
      sum += tmp[Math.min(y, height - 1) * width + x];
    }
    for (let y = 0; y < height; y++) {
      dst[y * width + x] = sum * invWindow;
      const addY = Math.min(y + r + 1, height - 1);
      const remY = Math.max(y - r, 0);
      sum += tmp[addY * width + x] - tmp[remY * width + x];
    }
  }

  return dst;
}

/**
 * Edge-preserving bilateral denoise (5×5 spatial window).
 * Smooths noise in flat areas while keeping high-contrast edges sharp.
 */
function applyBilateralDenoise(data: Uint8ClampedArray, width: number, height: number, strength: number): void {
  const s = Math.max(0, Math.min(100, strength)) / 100;
  if (s <= 0) return;

  const copy = new Uint8ClampedArray(data);
  const sigmaColor = 14 + s * 46; // 14..60
  const invTwoSigmaColorSq = 1 / (2 * sigmaColor * sigmaColor);
  const radius = s > 0.5 ? 2 : 1;
  const spatialWeights: number[] = [];
  const sigmaSpatial = radius === 2 ? 1.6 : 1.0;
  const invTwoSpatialSq = 1 / (2 * sigmaSpatial * sigmaSpatial);

  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      spatialWeights.push(Math.exp(-(dx * dx + dy * dy) * invTwoSpatialSq));
    }
  }

  const blend = Math.min(1, 0.35 + s * 0.65);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      if (copy[idx + 3] === 0) continue;

      const cr = copy[idx];
      const cg = copy[idx + 1];
      const cb = copy[idx + 2];

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let sumW = 0;
      let k = 0;

      for (let dy = -radius; dy <= radius; dy++) {
        const ny = y + dy < 0 ? 0 : y + dy >= height ? height - 1 : y + dy;
        const rowOffset = ny * width;
        for (let dx = -radius; dx <= radius; dx++) {
          const nx = x + dx < 0 ? 0 : x + dx >= width ? width - 1 : x + dx;
          const nIdx = (rowOffset + nx) * 4;
          const sw = spatialWeights[k++];
          if (copy[nIdx + 3] === 0) continue;

          const dr = copy[nIdx] - cr;
          const dg = copy[nIdx + 1] - cg;
          const db = copy[nIdx + 2] - cb;
          const distSq = dr * dr + dg * dg + db * db;
          const w = sw * Math.exp(-distSq * invTwoSigmaColorSq);

          sumR += copy[nIdx] * w;
          sumG += copy[nIdx + 1] * w;
          sumB += copy[nIdx + 2] * w;
          sumW += w;
        }
      }

      if (sumW > 0) {
        data[idx] = clampByte(cr + (sumR / sumW - cr) * blend);
        data[idx + 1] = clampByte(cg + (sumG / sumW - cg) * blend);
        data[idx + 2] = clampByte(cb + (sumB / sumW - cb) * blend);
      }
    }
  }
}

/**
 * Dark-channel Dehaze.
 * Positive values recover contrast and saturation from hazy scenes;
 * negative values add soft atmospheric mist.
 */
function applyDehaze(data: Uint8ClampedArray, width: number, height: number, amount: number, scale: number): void {
  const norm = Math.max(-100, Math.min(100, amount)) / 100;
  if (norm === 0) return;

  const n = width * height;
  if (norm < 0) {
    // Negative dehaze: soft atmospheric veil
    const veil = -norm * 0.55;
    const air = 236;
    for (let i = 0; i < n; i++) {
      const idx = i * 4;
      if (data[idx + 3] === 0) continue;
      data[idx] = clampByte(data[idx] * (1 - veil) + air * veil);
      data[idx + 1] = clampByte(data[idx + 1] * (1 - veil) + air * veil);
      data[idx + 2] = clampByte(data[idx + 2] * (1 - veil) + air * veil);
    }
    return;
  }

  // Compute dark channel and estimate atmospheric light from bright opaque pixels.
  const dark = new Float32Array(n);
  let maxLuma = 0;
  let airR = 240;
  let airG = 242;
  let airB = 245;

  for (let i = 0; i < n; i++) {
    const idx = i * 4;
    if (data[idx + 3] === 0) {
      dark[i] = 0;
      continue;
    }
    const r = data[idx];
    const g = data[idx + 1];
    const b = data[idx + 2];
    const minC = r < g ? (r < b ? r : b) : g < b ? g : b;
    dark[i] = minC;

    const luma = 0.299 * r + 0.587 * g + 0.114 * b;
    if (luma > maxLuma) {
      maxLuma = luma;
      airR = Math.max(180, r);
      airG = Math.max(180, g);
      airB = Math.max(180, b);
    }
  }

  // Smooth the dark channel so transmission varies gently without halos.
  const smoothRadius = Math.max(3, Math.min(12, Math.round((Math.min(width, height) / scale) * 0.02)));
  const smoothDark = boxBlurFloat(dark, width, height, scaledRadius(smoothRadius, scale));

  const omega = 0.82 * norm;
  const minT = 0.22;
  const invAir = 1 / Math.max(180, Math.max(airR, airG, airB));

  for (let i = 0; i < n; i++) {
    const idx = i * 4;
    if (data[idx + 3] === 0) continue;

    const t = Math.max(minT, 1 - omega * (smoothDark[i] * invAir));
    const invT = 1 / t;
    data[idx] = clampByte((data[idx] - airR) * invT + airR);
    data[idx + 1] = clampByte((data[idx + 1] - airG) * invT + airG);
    data[idx + 2] = clampByte((data[idx + 2] - airB) * invT + airB);
  }
}

/**
 * Applies Texture (fine-scale high-pass) and Clarity (midtone-weighted local contrast)
 * on luminance, preserving hue and avoiding highlight/shadow clipping.
 */
function applyTextureAndClarity(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  texture: number,
  clarity: number,
  scale: number
): void {
  const texNorm = Math.max(-100, Math.min(100, texture)) / 100;
  const claNorm = Math.max(-100, Math.min(100, clarity)) / 100;
  if (texNorm === 0 && claNorm === 0) return;

  const n = width * height;
  const luma = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const idx = i * 4;
    luma[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  const fineBlur = texNorm !== 0 ? boxBlurFloat(luma, width, height, scaledRadius(2, scale)) : null;
  const midBlur = claNorm !== 0 ? boxBlurFloat(luma, width, height, scaledRadius(10, scale)) : null;

  for (let i = 0; i < n; i++) {
    const idx = i * 4;
    if (data[idx + 3] === 0) continue;

    const l = luma[i];
    let delta = 0;

    if (fineBlur) {
      delta += (l - fineBlur[i]) * texNorm * 1.1;
    }
    if (midBlur) {
      // Midtone bell curve peaks at L=128 and tapers smoothly at black/white
      const normL = l / 255;
      const midWeight = 4 * normL * (1 - normL);
      delta += (l - midBlur[i]) * claNorm * 1.25 * (0.25 + 0.75 * midWeight);
    }

    if (delta !== 0) {
      data[idx] = clampByte(data[idx] + delta);
      data[idx + 1] = clampByte(data[idx + 1] + delta);
      data[idx + 2] = clampByte(data[idx + 2] + delta);
    }
  }
}

/**
 * Applies Dehaze, Denoise, Texture, and Clarity in-place to an ImageData buffer.
 * For a smaller copy of the photo pass its `scale`, so blurs shrink with it.
 */
export function applyDetailEnhance(imgData: ImageData, params: DetailEnhanceParams, scale = 1): void {
  const { width, height, data } = imgData;
  if (width === 0 || height === 0) return;

  // Order matters: denoise first so texture/clarity don't amplify noise, then dehaze, then detail.
  if (params.denoise > 0) {
    applyBilateralDenoise(data, width, height, params.denoise);
  }
  if (params.dehaze !== 0) {
    applyDehaze(data, width, height, params.dehaze, scale);
  }
  if (params.texture !== 0 || params.clarity !== 0) {
    applyTextureAndClarity(data, width, height, params.texture, params.clarity, scale);
  }
}
