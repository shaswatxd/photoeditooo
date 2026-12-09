/**
 * Smart 2x / 4x Image Upscaler:
 * 1. Separable Lanczos-3 resampling (with premultiplied alpha so transparent edges stay clean)
 * 2. Contrast-Adaptive Sharpening (CAS) to restore crisp edge detail without ringing halos
 */

function sinc(x: number): number {
  if (x === 0) return 1;
  const px = Math.PI * x;
  return Math.sin(px) / px;
}

function lanczos3(x: number): number {
  const ax = Math.abs(x);
  if (ax >= 3) return 0;
  return sinc(x) * sinc(x / 3);
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
}

/**
 * Separable Lanczos-3 upscale from `src` to `dstWidth × dstHeight`.
 */
export function lanczosUpscale(
  src: ImageData,
  dstWidth: number,
  dstHeight: number
): ImageData {
  const sw = src.width;
  const sh = src.height;
  const dw = Math.max(1, Math.round(dstWidth));
  const dh = Math.max(1, Math.round(dstHeight));
  const sData = src.data;

  // Premultiply RGB by alpha to avoid dark fringes along transparent edges
  const premul = new Float32Array(sw * sh * 4);
  for (let i = 0; i < sData.length; i += 4) {
    const a = sData[i + 3] / 255;
    premul[i] = sData[i] * a;
    premul[i + 1] = sData[i + 1] * a;
    premul[i + 2] = sData[i + 2] * a;
    premul[i + 3] = sData[i + 3];
  }

  // Horizontal pass: sw × sh -> dw × sh
  const horiz = new Float32Array(dw * sh * 4);
  const scaleX = sw / dw;
  const supportX = Math.max(3, 3 * scaleX);
  const invScaleX = scaleX > 1 ? 1 / scaleX : 1;

  for (let dx = 0; dx < dw; dx++) {
    const center = (dx + 0.5) * scaleX - 0.5;
    const left = Math.max(0, Math.floor(center - supportX));
    const right = Math.min(sw - 1, Math.ceil(center + supportX));
    const count = right - left + 1;
    const weights = new Float32Array(count);
    let sumW = 0;
    for (let j = 0; j < count; j++) {
      const w = lanczos3((left + j - center) * invScaleX);
      weights[j] = w;
      sumW += w;
    }
    const invW = sumW !== 0 ? 1 / sumW : 1;
    for (let j = 0; j < count; j++) weights[j] *= invW;

    for (let y = 0; y < sh; y++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      const rowSrc = y * sw;
      for (let j = 0; j < count; j++) {
        const w = weights[j];
        const idx = (rowSrc + left + j) * 4;
        r += premul[idx] * w;
        g += premul[idx + 1] * w;
        b += premul[idx + 2] * w;
        a += premul[idx + 3] * w;
      }
      const dstIdx = (y * dw + dx) * 4;
      horiz[dstIdx] = r;
      horiz[dstIdx + 1] = g;
      horiz[dstIdx + 2] = b;
      horiz[dstIdx + 3] = a;
    }
  }

  // Vertical pass: dw × sh -> dw × dh
  const out = new Uint8ClampedArray(dw * dh * 4);
  const scaleY = sh / dh;
  const supportY = Math.max(3, 3 * scaleY);
  const invScaleY = scaleY > 1 ? 1 / scaleY : 1;

  for (let dy = 0; dy < dh; dy++) {
    const center = (dy + 0.5) * scaleY - 0.5;
    const top = Math.max(0, Math.floor(center - supportY));
    const bottom = Math.min(sh - 1, Math.ceil(center + supportY));
    const count = bottom - top + 1;
    const weights = new Float32Array(count);
    let sumW = 0;
    for (let j = 0; j < count; j++) {
      const w = lanczos3((top + j - center) * invScaleY);
      weights[j] = w;
      sumW += w;
    }
    const invW = sumW !== 0 ? 1 / sumW : 1;
    for (let j = 0; j < count; j++) weights[j] *= invW;

    for (let x = 0; x < dw; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let j = 0; j < count; j++) {
        const w = weights[j];
        const idx = ((top + j) * dw + x) * 4;
        r += horiz[idx] * w;
        g += horiz[idx + 1] * w;
        b += horiz[idx + 2] * w;
        a += horiz[idx + 3] * w;
      }
      const outIdx = (dy * dw + x) * 4;
      const clampedA = clampByte(a);
      out[outIdx + 3] = clampedA;
      if (clampedA > 0) {
        const invAlpha = 255 / clampedA;
        out[outIdx] = clampByte(r * invAlpha);
        out[outIdx + 1] = clampByte(g * invAlpha);
        out[outIdx + 2] = clampByte(b * invAlpha);
      }
    }
  }

  return typeof ImageData !== 'undefined'
    ? new ImageData(out, dw, dh)
    : ({ data: out, width: dw, height: dh, colorSpace: 'srgb' } as ImageData);
}

/**
 * Contrast-Adaptive Sharpening (CAS-style) in-place.
 * Sharpens soft upscaled edges while suppressing halos on already-high-contrast transitions.
 */
export function applyCasSharpen(imgData: ImageData, sharpness = 55): void {
  const s = Math.max(0, Math.min(100, sharpness)) / 100;
  if (s <= 0) return;

  const { width, height, data } = imgData;
  if (width < 3 || height < 3) return;

  const copy = new Uint8ClampedArray(data);
  const peak = -(0.125 + s * 0.075); // -0.125 .. -0.20

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = (y * width + x) * 4;
      if (copy[i + 3] === 0) continue;

      const iN = ((y - 1) * width + x) * 4;
      const iS = ((y + 1) * width + x) * 4;
      const iW = (y * width + (x - 1)) * 4;
      const iE = (y * width + (x + 1)) * 4;

      for (let ch = 0; ch < 3; ch++) {
        const c = copy[i + ch];
        const n = copy[iN + ch];
        const so = copy[iS + ch];
        const w = copy[iW + ch];
        const e = copy[iE + ch];

        const minV = Math.min(c, n, so, w, e);
        const maxV = Math.max(c, n, so, w, e);
        const softRange = Math.min(minV, 255 - maxV) / Math.max(1, maxV);
        const weight = Math.sqrt(Math.max(0, softRange)) * peak;

        const out = (c + (n + so + w + e) * weight) / (1 + 4 * weight);
        data[i + ch] = clampByte(out);
      }
    }
  }
}

/**
 * Full Smart Upscale pipeline: Lanczos-3 resampling followed by CAS sharpening.
 */
export function smartUpscaleImageData(
  src: ImageData,
  scale: number,
  sharpness = 55
): ImageData {
  const dw = Math.max(1, Math.round(src.width * scale));
  const dh = Math.max(1, Math.round(src.height * scale));
  const upscaled = lanczosUpscale(src, dw, dh);
  if (sharpness > 0) {
    applyCasSharpen(upscaled, sharpness);
  }
  return upscaled;
}
