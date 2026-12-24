/**
 * Standard Adobe/DaVinci .cube 3D LUT parser + trilinear applicator,
 * plus Reinhard perceptual (l-alpha-beta) Color Match transfer.
 */

export interface CubeLut3D {
  title: string;
  size: number;
  domainMin: [number, number, number];
  domainMax: [number, number, number];
  /** Flat RGB float triplets (length = size^3 * 3), R-fastest order per Adobe .cube spec. */
  data: Float32Array;
}

function clamp01(v: number): number {
  return v <= 0 ? 0 : v >= 1 ? 1 : v;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

/**
 * Parses an Adobe/DaVinci `.cube` 3D LUT text file.
 * Throws a descriptive error if the file is invalid or not a 3D LUT.
 */
export function parseCubeLut(text: string): CubeLut3D {
  const lines = text.split(/\r?\n/);
  let title = 'Custom LUT';
  let size = 0;
  let domainMin: [number, number, number] = [0, 0, 0];
  let domainMax: [number, number, number] = [1, 1, 1];
  const values: number[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    if (line.startsWith('TITLE')) {
      const m = line.match(/^TITLE\s+"?([^"]+)"?$/i);
      if (m) title = m[1].trim() || title;
      continue;
    }
    if (line.startsWith('LUT_3D_SIZE')) {
      const parts = line.split(/\s+/);
      const parsed = Number(parts[1]);
      if (!Number.isInteger(parsed) || parsed < 2 || parsed > 65) {
        throw new Error(`Unsupported LUT_3D_SIZE: ${parts[1] ?? ''}`);
      }
      size = parsed;
      continue;
    }
    if (line.startsWith('LUT_1D_SIZE')) {
      throw new Error('Only 3D .cube LUT files (LUT_3D_SIZE) are supported.');
    }
    if (line.startsWith('DOMAIN_MIN')) {
      const p = line.split(/\s+/).slice(1).map(Number);
      if (p.length === 3 && p.every(Number.isFinite)) {
        domainMin = [p[0], p[1], p[2]];
      }
      continue;
    }
    if (line.startsWith('DOMAIN_MAX')) {
      const p = line.split(/\s+/).slice(1).map(Number);
      if (p.length === 3 && p.every(Number.isFinite)) {
        domainMax = [p[0], p[1], p[2]];
      }
      continue;
    }

    const parts = line.split(/\s+/);
    if (parts.length >= 3) {
      const r = Number(parts[0]);
      const g = Number(parts[1]);
      const b = Number(parts[2]);
      if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
        values.push(r, g, b);
      }
    }
  }

  if (size < 2) {
    throw new Error('Missing LUT_3D_SIZE header in .cube file.');
  }
  const expected = size * size * size * 3;
  if (values.length < expected) {
    throw new Error(`Incomplete .cube LUT: expected ${size * size * size} RGB entries, got ${Math.floor(values.length / 3)}.`);
  }

  return {
    title,
    size,
    domainMin,
    domainMax,
    data: new Float32Array(values.slice(0, expected)),
  };
}

/**
 * Applies a 3D `.cube` LUT in-place using trilinear interpolation.
 * @param strength 0..100 blend with original pixels
 */
export function applyCubeLut(imgData: ImageData, lut: CubeLut3D, strength = 100): void {
  const s = Math.max(0, Math.min(100, strength)) / 100;
  if (s <= 0) return;

  const { data } = imgData;
  const { size, domainMin, domainMax, data: table } = lut;
  const maxIdx = size - 1;

  // A byte has 256 values, so where each one falls in the table is worked out once.
  const low = new Int32Array(768);
  const high = new Int32Array(768);
  const part = new Float64Array(768);
  const strides = [3, size * 3, size * size * 3];
  for (let axis = 0; axis < 3; axis++) {
    const invSpan = 1 / Math.max(1e-6, domainMax[axis] - domainMin[axis]);
    for (let v = 0; v < 256; v++) {
      const at = clamp01((v / 255 - domainMin[axis]) * invSpan) * maxIdx;
      const floor = Math.floor(at);
      const k = axis * 256 + v;
      low[k] = floor * strides[axis];
      high[k] = Math.min(maxIdx, floor + 1) * strides[axis];
      part[k] = at - floor;
    }
  }

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;

    const r = data[i];
    const g = data[i + 1] + 256;
    const b = data[i + 2] + 512;
    const dr = part[r];
    const dg = part[g];
    const db = part[b];
    const g0b0 = low[g] + low[b];
    const g1b0 = high[g] + low[b];
    const g0b1 = low[g] + high[b];
    const g1b1 = high[g] + high[b];
    const r0 = low[r];
    const r1 = high[r];

    for (let ch = 0; ch < 3; ch++) {
      const c00 = table[g0b0 + r0 + ch] * (1 - dr) + table[g0b0 + r1 + ch] * dr;
      const c10 = table[g1b0 + r0 + ch] * (1 - dr) + table[g1b0 + r1 + ch] * dr;
      const c01 = table[g0b1 + r0 + ch] * (1 - dr) + table[g0b1 + r1 + ch] * dr;
      const c11 = table[g1b1 + r0 + ch] * (1 - dr) + table[g1b1 + r1 + ch] * dr;
      const c0 = c00 * (1 - dg) + c10 * dg;
      const c1 = c01 * (1 - dg) + c11 * dg;
      const out = (c0 * (1 - db) + c1 * db) * 255;
      data[i + ch] = clampByte(data[i + ch] + (out - data[i + ch]) * s);
    }
  }
}

export interface LabStats {
  meanL: number;
  meanA: number;
  meanB: number;
  stdL: number;
  stdA: number;
  stdB: number;
}

/** sRGB [0..255] -> Reinhard l-alpha-beta perceptual opponent space. */
function rgbToReinhardLab(rByte: number, gByte: number, bByte: number): [number, number, number] {
  const r = Math.max(0.003, rByte / 255);
  const g = Math.max(0.003, gByte / 255);
  const b = Math.max(0.003, bByte / 255);

  const l = Math.log10(0.3811 * r + 0.5783 * g + 0.0402 * b);
  const m = Math.log10(0.1967 * r + 0.7244 * g + 0.0782 * b);
  const s = Math.log10(0.0241 * r + 0.1288 * g + 0.8444 * b);

  const L = (l + m + s) * 0.57735027;       // 1 / sqrt(3)
  const A = (l + m - 2 * s) * 0.40824829;   // 1 / sqrt(6)
  const B = (l - m) * 0.70710678;           // 1 / sqrt(2)
  return [L, A, B];
}

/** Reinhard l-alpha-beta -> sRGB [0..255]. */
function reinhardLabToRgb(L: number, A: number, B: number): [number, number, number] {
  const l = Math.pow(10, L * 0.57735027 + A * 0.40824829 + B * 0.70710678);
  const m = Math.pow(10, L * 0.57735027 + A * 0.40824829 - B * 0.70710678);
  const s = Math.pow(10, L * 0.57735027 - 2 * A * 0.40824829);

  const r = 4.4679 * l - 3.5873 * m + 0.1193 * s;
  const g = -1.2186 * l + 2.3809 * m - 0.1624 * s;
  const b = 0.0497 * l - 0.2439 * m + 1.2045 * s;

  return [clampByte(r * 255), clampByte(g * 255), clampByte(b * 255)];
}

export function computeLabStats(imgData: ImageData): LabStats {
  const { data } = imgData;
  let sumL = 0;
  let sumA = 0;
  let sumB = 0;
  let count = 0;

  // Stride for very large images so stats compute in <15ms
  const totalPixels = data.length / 4;
  const stride = totalPixels > 250_000 ? Math.floor(totalPixels / 250_000) : 1;

  for (let p = 0; p < totalPixels; p += stride) {
    const i = p * 4;
    if (data[i + 3] < 16) continue;
    const [L, A, B] = rgbToReinhardLab(data[i], data[i + 1], data[i + 2]);
    sumL += L;
    sumA += A;
    sumB += B;
    count++;
  }

  if (count === 0) {
    return { meanL: 0, meanA: 0, meanB: 0, stdL: 1, stdA: 1, stdB: 1 };
  }

  const meanL = sumL / count;
  const meanA = sumA / count;
  const meanB = sumB / count;

  let varL = 0;
  let varA = 0;
  let varB = 0;

  for (let p = 0; p < totalPixels; p += stride) {
    const i = p * 4;
    if (data[i + 3] < 16) continue;
    const [L, A, B] = rgbToReinhardLab(data[i], data[i + 1], data[i + 2]);
    varL += (L - meanL) * (L - meanL);
    varA += (A - meanA) * (A - meanA);
    varB += (B - meanB) * (B - meanB);
  }

  return {
    meanL,
    meanA,
    meanB,
    stdL: Math.max(0.02, Math.sqrt(varL / count)),
    stdA: Math.max(0.01, Math.sqrt(varA / count)),
    stdB: Math.max(0.01, Math.sqrt(varB / count)),
  };
}

/**
 * Transfers the color grading of `referenceStats` onto `target` in-place.
 */
export function applyColorMatch(
  target: ImageData,
  referenceStats: LabStats,
  strength = 100,
  luminanceMatch = 70,
  /** Averages of the whole photo, when `target` is only a part of it. */
  wholeStats?: LabStats
): void {
  const s = Math.max(0, Math.min(100, strength)) / 100;
  if (s <= 0) return;

  const lWeight = (Math.max(0, Math.min(100, luminanceMatch)) / 100) * s;
  const srcStats = wholeStats ?? computeLabStats(target);

  const scaleL = Math.min(2.5, Math.max(0.4, referenceStats.stdL / srcStats.stdL));
  const scaleA = Math.min(2.5, Math.max(0.4, referenceStats.stdA / srcStats.stdA));
  const scaleB = Math.min(2.5, Math.max(0.4, referenceStats.stdB / srcStats.stdB));

  const { data } = target;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    const [L, A, B] = rgbToReinhardLab(data[i], data[i + 1], data[i + 2]);
    const matchedL = (L - srcStats.meanL) * scaleL + referenceStats.meanL;
    const matchedA = (A - srcStats.meanA) * scaleA + referenceStats.meanA;
    const matchedB = (B - srcStats.meanB) * scaleB + referenceStats.meanB;

    const finalL = L + (matchedL - L) * lWeight;
    const finalA = A + (matchedA - A) * s;
    const finalB = B + (matchedB - B) * s;

    const [r, g, b] = reinhardLabToRgb(finalL, finalA, finalB);
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  }
}
