/**
 * Develops camera RAW pixels: 16-bit linear RGB in, 8-bit sRGB out. Working
 * on linear 16-bit data keeps far more highlight and shadow detail than
 * editing the camera's JPEG preview.
 */

export interface DevelopSettings {
  /** Exposure in stops, -3..3. */
  exposure: number;
  /** -100 (cooler) .. 100 (warmer). */
  temperature: number;
  /** -100 (greener) .. 100 (more magenta). */
  tint: number;
  /** -100..100: negative recovers bright areas. */
  highlights: number;
  /** -100..100: positive opens up dark areas. */
  shadows: number;
  /** -100..100. */
  contrast: number;
  /** -100..100: saturation that spares already-strong colours and skin. */
  vibrance: number;
  /** -100..100. */
  saturation: number;
}

export const DEFAULT_DEVELOP: DevelopSettings = {
  exposure: 0,
  temperature: 0,
  tint: 0,
  highlights: -30,
  shadows: 20,
  contrast: 10,
  vibrance: 15,
  saturation: 0,
};

/** Linear RGB, 3 values per pixel, 0..65535. */
export interface LinearImage {
  data: Uint16Array;
  width: number;
  height: number;
}

/**
 * Gain that brings the bright end of the photo near white: the 99th
 * percentile of brightness is mapped to 0.9, like a camera's own rendering.
 */
export function autoGain(img: LinearImage): number {
  const bins = new Uint32Array(1024);
  const { data } = img;
  const n = data.length / 3;
  const step = Math.max(1, Math.floor(n / 200_000));
  let count = 0;
  for (let p = 0; p < n; p += step) {
    const y = (0.2126 * data[p * 3] + 0.7152 * data[p * 3 + 1] + 0.0722 * data[p * 3 + 2]) / 65535;
    bins[Math.min(1023, Math.floor(y * 1024))]++;
    count++;
  }
  let acc = 0;
  let p99 = 1;
  for (let i = 0; i < 1024; i++) {
    acc += bins[i];
    if (acc >= count * 0.99) {
      p99 = (i + 1) / 1024;
      break;
    }
  }
  return Math.min(16, Math.max(1, 0.9 / p99));
}

/** Box-averaged smaller copy, for a fast live preview. */
export function downsampleLinear(img: LinearImage, maxEdge: number): LinearImage {
  const k = Math.max(1, Math.ceil(Math.max(img.width, img.height) / maxEdge));
  const width = Math.max(1, Math.floor(img.width / k));
  const height = Math.max(1, Math.floor(img.height / k));
  const out = new Uint16Array(width * height * 3);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const sum = [0, 0, 0];
      for (let dy = 0; dy < k; dy++)
        for (let dx = 0; dx < k; dx++) {
          const i = ((y * k + dy) * img.width + x * k + dx) * 3;
          sum[0] += img.data[i];
          sum[1] += img.data[i + 1];
          sum[2] += img.data[i + 2];
        }
      const o = (y * width + x) * 3;
      for (let c = 0; c < 3; c++) out[o + c] = sum[c] / (k * k);
    }
  }
  return { data: out, width, height };
}

const toSrgb = (v: number) => (v <= 0.0031308 ? 12.92 * v : 1.055 * Math.pow(v, 1 / 2.4) - 0.055);

/** Develops `img` into RGBA bytes. `gain` comes from autoGain on the full image. */
export function developRaw(img: LinearImage, gain: number, s: DevelopSettings): Uint8ClampedArray<ArrayBuffer> {
  const n = img.width * img.height;
  const out = new Uint8ClampedArray(new ArrayBuffer(n * 4));
  const exp = gain * Math.pow(2, s.exposure);
  const temp = s.temperature / 100;
  const tint = s.tint / 100;
  // White balance as channel gains, normalized so green stays put.
  const wr = 1 + 0.35 * temp;
  const wb = 1 - 0.35 * temp;
  const wg = 1 - 0.25 * tint;
  const hl = s.highlights / 100;
  const sh = s.shadows / 100;
  const ct = s.contrast / 100;
  const vib = s.vibrance / 100;
  const sat = s.saturation / 100;
  // Tone curve over linear luma 0..4 (up to two stops over white), as a table.
  // Highlights < 0 blend in a soft shoulder that brings clipped detail back;
  // > 0 brightens the top end.
  const recover = Math.max(0, -hl);
  const boost = Math.max(0, hl);
  const KNEE = 0.6;
  const LUT = 4096;
  const tone = new Float32Array(LUT + 1);
  for (let i = 0; i <= LUT; i++) {
    const x = (i / LUT) * 4;
    const clipped = Math.min(1, x * (1 + boost * 0.3 * x));
    const soft = x <= KNEE ? x : KNEE + (1 - KNEE) * (1 - Math.exp(-(x - KNEE) / (1 - KNEE)));
    let g = toSrgb(Math.min(1, clipped * (1 - recover) + soft * recover));
    // Shadows: lift or deepen the lower half.
    g += sh * 0.7 * g * (1 - g) * (1 - g);
    // Contrast: S-curve around mid grey.
    g += ct * 0.5 * (g - 0.5) * (1 - Math.abs(2 * g - 1));
    tone[i] = Math.min(1, Math.max(0, g));
  }

  const d = img.data;
  for (let p = 0; p < n; p++) {
    let r = (d[p * 3] / 65535) * exp * wr;
    let g = (d[p * 3 + 1] / 65535) * exp * wg;
    let b = (d[p * 3 + 2] / 65535) * exp * wb;
    const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
    if (y > 0) {
      // Map luma through the curve and scale colour with it, so hues hold.
      const target = tone[Math.round(Math.min(1, y / 4) * LUT)];
      const k = 1 / y;
      r = target * Math.min(4, Math.pow(Math.max(0, r * k), 1 / 2.2));
      g = target * Math.min(4, Math.pow(Math.max(0, g * k), 1 / 2.2));
      b = target * Math.min(4, Math.pow(Math.max(0, b * k), 1 / 2.2));
    } else {
      r = g = b = 0;
    }
    // Vibrance and saturation in display space.
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const chroma = max - min;
    const amount = 1 + sat + vib * (1 - Math.min(1, chroma * 1.5));
    r = l + (r - l) * amount;
    g = l + (g - l) * amount;
    b = l + (b - l) * amount;
    const o = p * 4;
    out[o] = r * 255;
    out[o + 1] = g * 255;
    out[o + 2] = b * 255;
    out[o + 3] = 255;
  }
  return out;
}
