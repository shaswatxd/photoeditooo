import { AdjustmentData } from '../../types/editor';
import { histogramHigh, histogramLow } from './autoEnhance';

export interface ToneBalance {
  cyanRed: number;      // -100 to 100
  magentaGreen: number; // -100 to 100
  yellowBlue: number;   // -100 to 100
}

export interface ChannelMixerChannel {
  r: number;
  g: number;
  b: number;
  constant?: number;
}

export interface ChannelMixerMatrix {
  red?: ChannelMixerChannel;
  green?: ChannelMixerChannel;
  blue?: ChannelMixerChannel;
  monochrome?: boolean;
  mono?: ChannelMixerChannel;
}

export type SelectiveColorKey =
  | 'reds'
  | 'yellows'
  | 'greens'
  | 'cyans'
  | 'blues'
  | 'magentas'
  | 'whites'
  | 'neutrals'
  | 'blacks';

export interface SelectiveColorValues {
  cyan: number;
  magenta: number;
  yellow: number;
  black: number;
}

export type SelectiveColorData = Partial<Record<SelectiveColorKey, SelectiveColorValues>>;

export interface CubeLUT3D {
  title?: string;
  size: number;
  data: Float32Array;
}

export class Adjustments {
  public static applyInvert(imageData: ImageData): void {
    const data = imageData.data;
    const len = data.length;
    for (let i = 0; i < len; i += 4) {
      data[i] = 255 - data[i];         // R
      data[i + 1] = 255 - data[i + 1]; // G
      data[i + 2] = 255 - data[i + 2]; // B
    }
  }

  public static applyGrayscale(imageData: ImageData): void {
    const data = imageData.data;
    const len = data.length;
    for (let i = 0; i < len; i += 4) {
      const gray = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      data[i] = gray;
      data[i + 1] = gray;
      data[i + 2] = gray;
    }
  }

  public static applyBrightnessContrast(
    imageData: ImageData,
    brightness: number, // -100 to 100
    contrast: number    // -100 to 100
  ): void {
    const data = imageData.data;
    const len = data.length;

    // Contrast factor: [-100, 100] -> [0, 3]
    const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));

    for (let i = 0; i < len; i += 4) {
      // Contrast then Brightness
      const r = factor * (data[i] - 128) + 128 + brightness;
      const g = factor * (data[i + 1] - 128) + 128 + brightness;
      const b = factor * (data[i + 2] - 128) + 128 + brightness;

      data[i] = Math.max(0, Math.min(255, Math.round(r)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }
  }

  /**
   * High-performance single-pass Pro Adjustments & Camera Raw suite.
   * Processes exposure, white balance, highlights, shadows, vibrance, contrast, and saturation in one O(N) pass.
   */
  public static applyProAdjustments(
    imageData: ImageData,
    opts: {
      brightness?: number;
      contrast?: number;
      exposure?: number;
      temperature?: number;
      tint?: number;
      highlights?: number;
      shadows?: number;
      vibrance?: number;
      saturation?: number;
      hue?: number;
      whites?: number;
      blacks?: number;
      gamma?: number;
      clarity?: number;
    }
  ): void {
    const {
      brightness = 0,
      contrast = 0,
      exposure = 0,
      temperature = 0,
      tint = 0,
      highlights = 0,
      shadows = 0,
      vibrance = 0,
      saturation = 0,
      hue = 0,
      whites = 0,
      blacks = 0,
      gamma = 1.0,
      clarity = 0,
    } = opts;

    if (
      brightness === 0 &&
      contrast === 0 &&
      exposure === 0 &&
      temperature === 0 &&
      tint === 0 &&
      highlights === 0 &&
      shadows === 0 &&
      vibrance === 0 &&
      saturation === 0 &&
      hue === 0 &&
      whites === 0 &&
      blacks === 0 &&
      gamma === 1.0 &&
      clarity === 0
    ) {
      return;
    }

    const data = imageData.data;
    const len = data.length;

    const contrastFactor = (259 * (contrast + 255)) / (255 * (259 - contrast));
    const exposureFactor = Math.pow(2, exposure / 50);
    const tempR = temperature * 0.5;
    const tempB = -temperature * 0.5;
    const tintG = -tint * 0.4;
    const tintRB = tint * 0.2;
    const satFactor = (saturation + 100) / 100;
    const hasHue = hue !== 0;
    const hueNorm = hue / 360;

    for (let i = 0; i < len; i += 4) {
      let r = data[i];
      let g = data[i + 1];
      let b = data[i + 2];
      const a = data[i + 3];
      if (a === 0) continue;

      // 1. Exposure
      if (exposure !== 0) {
        r *= exposureFactor;
        g *= exposureFactor;
        b *= exposureFactor;
      }

      // 2. White Balance (Temperature & Tint)
      if (temperature !== 0) {
        r += tempR;
        b += tempB;
      }
      if (tint !== 0) {
        g += tintG;
        r += tintRB;
        b += tintRB;
      }

      // 3. Highlights, Shadows, Whites, Blacks
      if (highlights !== 0 || shadows !== 0 || whites !== 0 || blacks !== 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        if (highlights !== 0 && lum > 128) {
          const w = (lum - 128) / 128;
          const hShift = highlights * 0.4 * w;
          r += hShift;
          g += hShift;
          b += hShift;
        }
        if (shadows !== 0 && lum < 128) {
          const w = (128 - lum) / 128;
          const sShift = shadows * 0.4 * w;
          r += sShift;
          g += sShift;
          b += sShift;
        }
        if (whites !== 0 && lum > 160) {
          const w = (lum - 160) / 95;
          const wShift = whites * 0.45 * w;
          r += wShift;
          g += wShift;
          b += wShift;
        }
        if (blacks !== 0 && lum < 95) {
          const w = (95 - lum) / 95;
          const bShift = blacks * 0.45 * w;
          r += bShift;
          g += bShift;
          b += bShift;
        }
      }

      // 4. Clarity, Contrast & Brightness, Gamma
      if (clarity !== 0) {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const midW = Math.max(0, 1 - Math.abs(lum - 128) / 128);
        const cShift = (clarity / 100) * 0.35 * midW;
        r = (r - 128) * (1 + cShift) + 128;
        g = (g - 128) * (1 + cShift) + 128;
        b = (b - 128) * (1 + cShift) + 128;
      }

      if (contrast !== 0 || brightness !== 0) {
        r = contrastFactor * (r - 128) + 128 + brightness;
        g = contrastFactor * (g - 128) + 128 + brightness;
        b = contrastFactor * (b - 128) + 128 + brightness;
      }

      if (gamma !== 1.0 && gamma > 0.05) {
        const invG = 1.0 / gamma;
        r = Math.pow(Math.max(0, Math.min(255, r)) / 255, invG) * 255;
        g = Math.pow(Math.max(0, Math.min(255, g)) / 255, invG) * 255;
        b = Math.pow(Math.max(0, Math.min(255, b)) / 255, invG) * 255;
      }

      r = Math.max(0, Math.min(255, r));
      g = Math.max(0, Math.min(255, g));
      b = Math.max(0, Math.min(255, b));

      // 5. Vibrance & Saturation
      if (vibrance !== 0 || saturation !== 0 || hasHue) {
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const gray = 0.299 * r + 0.587 * g + 0.114 * b;

        let vFactor = 1.0;
        if (vibrance !== 0) {
          const currentSat = (maxC - minC) / 255;
          vFactor = 1 + (vibrance / 100) * (1 - currentSat);
        }

        const totalSat = satFactor * vFactor;
        if (totalSat !== 1.0 && !hasHue) {
          r = gray + (r - gray) * totalSat;
          g = gray + (g - gray) * totalSat;
          b = gray + (b - gray) * totalSat;
        }

        if (hasHue) {
          const [h0, s0, l] = this.rgbToHsl(r / 255, g / 255, b / 255);
          const h = (h0 + hueNorm + 1) % 1;
          const s = Math.max(0, Math.min(1, s0 * totalSat));
          const [nr, ng, nb] = this.hslToRgb(h, s, l);
          r = nr * 255;
          g = ng * 255;
          b = nb * 255;
        }
      }

      data[i] = Math.max(0, Math.min(255, Math.round(r)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
      data[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
    }
  }

  public static applyHueSaturation(
    imageData: ImageData,
    hueDelta: number,        // -180 to 180
    saturationDelta: number  // -100 to 100
  ): void {
    const data = imageData.data;
    const len = data.length;
    const satFactor = (saturationDelta + 100) / 100;

    for (let i = 0; i < len; i += 4) {
      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;

      const [h0, s0, l] = this.rgbToHsl(r, g, b);

      const h = (h0 + hueDelta / 360 + 1) % 1;
      const s = Math.max(0, Math.min(1, s0 * satFactor));

      const [newR, newG, newB] = this.hslToRgb(h, s, l);

      data[i] = Math.round(newR * 255);
      data[i + 1] = Math.round(newG * 255);
      data[i + 2] = Math.round(newB * 255);
    }
  }

  /**
   * Red-eye removal.
   *
   * Flash red-eye shows up as a bright, saturated red where the green and blue
   * channels are still present but far behind. That shape is what the detector
   * looks for, so a pure red graphic (g and b near zero) is left alone. `isInside`
   * limits the fix to a selection when one exists.
   *
   * The red channel is pulled down to the level of the other two and blended
   * slightly, so the repaired pupil keeps its tonal shape instead of turning
   * into a flat disc.
   */
  public static applyRedEye(
    imageData: ImageData,
    isInside?: (x: number, y: number) => boolean,
    rowWidth?: number
  ): number {
    const data = imageData.data;
    const len = data.length;
    const width = rowWidth ?? imageData.width;
    let changed = 0;

    for (let i = 0; i < len; i += 4) {
      if (data[i + 3] === 0) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      // Needs real green/blue underneath and a red channel clearly ahead.
      const otherMax = Math.max(g, b);
      if (g < 25 || b < 20) continue;
      if (r <= 60 || r <= 1.5 * otherMax || r - otherMax <= 35) continue;

      if (isInside) {
        const pixelIndex = i / 4;
        const x = pixelIndex % width;
        const y = Math.floor(pixelIndex / width);
        if (!isInside(x, y)) continue;
      }

      const neutral = (g + b) / 2;
      data[i] = Math.round(r * 0.25 + neutral * 0.75);
      changed++;
    }

    return changed;
  }

  private static rgbToHsl(r: number, g: number, b: number): [number, number, number] {
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    let h = 0, s = 0;
    const l = (max + min) / 2;

    if (max !== min) {
      const d = max - min;
      s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
      switch (max) {
        case r: h = (g - b) / d + (g < b ? 6 : 0); break;
        case g: h = (b - r) / d + 2; break;
        case b: h = (r - g) / d + 4; break;
      }
      h /= 6;
    }

    return [h, s, l];
  }

  private static hslToRgb(h: number, s: number, l: number): [number, number, number] {
    if (s === 0) {
      return [l, l, l];
    }

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;

    const r = this.hue2rgb(p, q, h + 1 / 3);
    const g = this.hue2rgb(p, q, h);
    const b = this.hue2rgb(p, q, h - 1 / 3);

    return [r, g, b];
  }

  private static hue2rgb(p: number, q: number, t: number): number {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  }

  /**
   * Computes high-performance 256-bin histograms for R, G, B, and Luminance channels.
   */
  public static computeHistogram(imageData: ImageData): {
    r: Uint32Array;
    g: Uint32Array;
    b: Uint32Array;
    luminance: Uint32Array;
    maxCount: number;
  } {
    const r = new Uint32Array(256);
    const g = new Uint32Array(256);
    const b = new Uint32Array(256);
    const luminance = new Uint32Array(256);

    const data = imageData.data;
    const len = data.length;
    let maxCount = 0;

    for (let i = 0; i < len; i += 4) {
      const red = data[i];
      const green = data[i + 1];
      const blue = data[i + 2];
      const lum = Math.round(0.299 * red + 0.587 * green + 0.114 * blue);

      r[red]++;
      g[green]++;
      b[blue]++;
      luminance[lum]++;

      if (luminance[lum] > maxCount) maxCount = luminance[lum];
    }

    return { r, g, b, luminance, maxCount };
  }

  /**
   * Generates a 256-byte lookup table for Levels adjustments.
   */
  public static createLevelsLut(
    inBlack: number = 0,
    inGamma: number = 1.0,
    inWhite: number = 255,
    outBlack: number = 0,
    outWhite: number = 255
  ): Uint8Array {
    const lut = new Uint8Array(256);
    const inRange = Math.max(1, inWhite - inBlack);
    const outRange = outWhite - outBlack;
    const invGamma = 1.0 / Math.max(0.01, inGamma);

    for (let i = 0; i < 256; i++) {
      const norm = Math.max(0, Math.min(1, (i - inBlack) / inRange));
      const gammaVal = Math.pow(norm, invGamma);
      const outVal = Math.round(outBlack + gammaVal * outRange);
      lut[i] = Math.max(0, Math.min(255, outVal));
    }

    return lut;
  }

  /**
   * Applies Levels transformation using a precomputed 256-byte LUT.
   */
  public static applyLevels(
    imageData: ImageData,
    inBlack: number = 0,
    inGamma: number = 1.0,
    inWhite: number = 255,
    outBlack: number = 0,
    outWhite: number = 255
  ): void {
    const lut = this.createLevelsLut(inBlack, inGamma, inWhite, outBlack, outWhite);
    const data = imageData.data;
    const len = data.length;

    for (let i = 0; i < len; i += 4) {
      data[i] = lut[data[i]];
      data[i + 1] = lut[data[i + 1]];
      data[i + 2] = lut[data[i + 2]];
    }
  }

  /**
   * Creates a 256-entry Curves LUT with monotone cubic (Fritsch–Carlson)
   * interpolation: a straight line through two points stays straight (the
   * default diagonal is an exact identity), and more points give a smooth
   * curve that never overshoots between them. The previous cosine easing
   * bent even the untouched diagonal into an S-curve, so OK in an untouched
   * Curves dialog raised contrast.
   */
  public static createCurveLut(points: { x: number; y: number }[]): Uint8Array {
    const lut = new Uint8Array(256);
    if (!points || points.length === 0) {
      for (let i = 0; i < 256; i++) lut[i] = i;
      return lut;
    }

    // Sorted, with duplicate x values collapsed (the later point wins).
    const sorted = [...points].sort((a, b) => a.x - b.x);
    const xs: number[] = [];
    const ys: number[] = [];
    for (const p of sorted) {
      if (xs.length > 0 && p.x === xs[xs.length - 1]) {
        ys[ys.length - 1] = p.y;
      } else {
        xs.push(p.x);
        ys.push(p.y);
      }
    }
    const n = xs.length;
    const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));

    if (n === 1) {
      lut.fill(clamp(ys[0]));
      return lut;
    }

    const slopes: number[] = [];
    for (let k = 0; k < n - 1; k++) slopes.push((ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]));

    const tangents: number[] = new Array(n);
    tangents[0] = slopes[0];
    tangents[n - 1] = slopes[n - 2];
    for (let k = 1; k < n - 1; k++) {
      tangents[k] = slopes[k - 1] * slopes[k] <= 0 ? 0 : (slopes[k - 1] + slopes[k]) / 2;
    }
    for (let k = 0; k < n - 1; k++) {
      if (slopes[k] === 0) {
        tangents[k] = 0;
        tangents[k + 1] = 0;
        continue;
      }
      const a = tangents[k] / slopes[k];
      const b = tangents[k + 1] / slopes[k];
      const h = a * a + b * b;
      if (h > 9) {
        const tau = 3 / Math.sqrt(h);
        tangents[k] = tau * a * slopes[k];
        tangents[k + 1] = tau * b * slopes[k];
      }
    }

    let seg = 0;
    for (let i = 0; i < 256; i++) {
      if (i <= xs[0]) {
        lut[i] = clamp(ys[0]);
        continue;
      }
      if (i >= xs[n - 1]) {
        lut[i] = clamp(ys[n - 1]);
        continue;
      }
      while (seg < n - 2 && i > xs[seg + 1]) seg++;
      const span = xs[seg + 1] - xs[seg];
      const t = (i - xs[seg]) / span;
      const t2 = t * t;
      const t3 = t2 * t;
      const y =
        (2 * t3 - 3 * t2 + 1) * ys[seg] +
        (t3 - 2 * t2 + t) * span * tangents[seg] +
        (-2 * t3 + 3 * t2) * ys[seg + 1] +
        (t3 - t2) * span * tangents[seg + 1];
      lut[i] = clamp(y);
    }

    return lut;
  }

  /**
   * Applies Curves transformation using master and channel LUTs.
   */
  public static applyCurves(
    imageData: ImageData,
    masterLut: Uint8Array,
    rLut?: Uint8Array,
    gLut?: Uint8Array,
    bLut?: Uint8Array
  ): void {
    const data = imageData.data;
    const len = data.length;

    for (let i = 0; i < len; i += 4) {
      let r = masterLut[data[i]];
      let g = masterLut[data[i + 1]];
      let b = masterLut[data[i + 2]];

      if (rLut) r = rLut[r];
      if (gLut) g = gLut[g];
      if (bLut) b = bLut[b];

      data[i] = r;
      data[i + 1] = g;
      data[i + 2] = b;
    }
  }

  /**
   * Classic Sepia filter using standard W3C color matrix formula.
   */
  public static applySepia(imageData: ImageData): void {
    const data = imageData.data;
    const len = data.length;
    for (let i = 0; i < len; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      data[i] = Math.min(255, Math.round(0.393 * r + 0.769 * g + 0.189 * b));
      data[i + 1] = Math.min(255, Math.round(0.349 * r + 0.686 * g + 0.168 * b));
      data[i + 2] = Math.min(255, Math.round(0.272 * r + 0.534 * g + 0.131 * b));
    }
  }

  /**
   * Threshold adjustment (converts image to 1-bit high-contrast black & white).
   */
  public static applyThreshold(imageData: ImageData, threshold: number = 128): void {
    const data = imageData.data;
    const len = data.length;
    for (let i = 0; i < len; i += 4) {
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      const val = lum >= threshold ? 255 : 0;
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
    }
  }

  /**
   * Posterize adjustment (reduces tonal steps per color channel).
   */
  public static applyPosterize(imageData: ImageData, levels: number = 4): void {
    const lvl = Math.max(2, Math.min(255, Math.round(levels)));
    const step = 255 / (lvl - 1);
    const data = imageData.data;
    const len = data.length;
    for (let i = 0; i < len; i += 4) {
      data[i] = Math.min(255, Math.round(Math.round(data[i] / step) * step));
      data[i + 1] = Math.min(255, Math.round(Math.round(data[i + 1] / step) * step));
      data[i + 2] = Math.min(255, Math.round(Math.round(data[i + 2] / step) * step));
    }
  }

  /**
   * Solarize filter (inverts luminance for pixels above threshold).
   */
  public static applySolarize(imageData: ImageData, threshold: number = 128): void {
    const data = imageData.data;
    const len = data.length;
    for (let i = 0; i < len; i += 4) {
      if (data[i] > threshold) data[i] = 255 - data[i];
      if (data[i + 1] > threshold) data[i + 1] = 255 - data[i + 1];
      if (data[i + 2] > threshold) data[i + 2] = 255 - data[i + 2];
    }
  }

  /**
   * Auto Contrast (stretches RGB histogram to full 0..255 range).
   */
  public static applyAutoContrast(imageData: ImageData): void {
    const data = imageData.data;
    const len = data.length;
    // Per-channel histograms. The ends are found at 0.1% / 99.9%, so a few stray
    // black or white pixels (dust, a watermark, a hot pixel) cannot stop the stretch.
    const histR = new Uint32Array(256);
    const histG = new Uint32Array(256);
    const histB = new Uint32Array(256);
    let total = 0;
    for (let i = 0; i < len; i += 4) {
      if (data[i + 3] === 0) continue; // Skip fully transparent pixels
      histR[data[i]]++;
      histG[data[i + 1]]++;
      histB[data[i + 2]]++;
      total++;
    }
    if (total === 0) return;
    const CLIP = 0.001;
    const minR = histogramLow(histR, total, CLIP), maxR = histogramHigh(histR, total, CLIP);
    const minG = histogramLow(histG, total, CLIP), maxG = histogramHigh(histG, total, CLIP);
    const minB = histogramLow(histB, total, CLIP), maxB = histogramHigh(histB, total, CLIP);

    const rangeR = maxR - minR || 1;
    const rangeG = maxG - minG || 1;
    const rangeB = maxB - minB || 1;

    for (let i = 0; i < len; i += 4) {
      data[i] = Math.min(255, Math.max(0, Math.round(((data[i] - minR) / rangeR) * 255)));
      data[i + 1] = Math.min(255, Math.max(0, Math.round(((data[i + 1] - minG) / rangeG) * 255)));
      data[i + 2] = Math.min(255, Math.max(0, Math.round(((data[i + 2] - minB) / rangeB) * 255)));
    }
  }

  private static readonly MAX_LUT_CACHE_SIZE = 64;
  private static lutCache = new Map<string, { r: Uint8Array; g: Uint8Array; b: Uint8Array }>();

  /**
   * Generates or retrieves a precomputed 256-entry lookup table for point adjustments.
   * Point adjustments (brightness/contrast, levels, curves, invert, threshold, posterize, sepia)
   * can be executed in a single vectorized pass per pixel, speeding up compositing by 5-10x.
   */
  public static getPointAdjustmentLUT(adjustment: AdjustmentData): { r: Uint8Array; g: Uint8Array; b: Uint8Array } | null {
    // Only edits that treat each channel alone. Black and white, sepia and threshold mix
    // the channels, so a per-channel table would leave the photo's colors in place.
    const pointTypes = ['brightness-contrast', 'invert', 'posterize', 'levels', 'curves'];
    if (!pointTypes.includes(adjustment.type)) {
      return null;
    }

    const params = adjustment.params || {};
    const hasTypedArray = Object.values(params).some(
      (v) => v instanceof Uint8Array || v instanceof Uint8ClampedArray
    );
    const key = hasTypedArray ? null : `${adjustment.type}_${JSON.stringify(params)}`;
    if (key) {
      const cached = this.lutCache.get(key);
      if (cached) {
        // Refresh LRU order.
        this.lutCache.delete(key);
        this.lutCache.set(key, cached);
        return cached;
      }
    }

    // Run adjustment over a 256-pixel strip (all possible 0..255 values)
    const stripData = new Uint8ClampedArray(256 * 4);
    for (let i = 0; i < 256; i++) {
      stripData[i * 4] = i;
      stripData[i * 4 + 1] = i;
      stripData[i * 4 + 2] = i;
      stripData[i * 4 + 3] = 255;
    }

    let testImg: ImageData;
    if (typeof ImageData !== 'undefined') {
      testImg = new ImageData(stripData, 256, 1);
    } else {
      testImg = { width: 256, height: 1, data: stripData } as unknown as ImageData;
    }

    const num = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
    switch (adjustment.type) {
      case 'brightness-contrast':
        this.applyBrightnessContrast(testImg, num(params.brightness, 0), num(params.contrast, 0));
        break;
      case 'invert':
        this.applyInvert(testImg);
        break;
      case 'posterize':
        this.applyPosterize(testImg, num(params.levels, 4));
        break;
      case 'levels':
        this.applyLevels(
          testImg,
          num(params.inBlack, 0),
          num(params.inGamma, 1.0),
          num(params.inWhite, 255),
          num(params.outBlack, 0),
          num(params.outWhite, 255)
        );
        break;
      case 'curves':
        if (params.masterLut instanceof Uint8Array) {
          this.applyCurves(
            testImg,
            params.masterLut,
            params.rLut instanceof Uint8Array ? params.rLut : undefined,
            params.gLut instanceof Uint8Array ? params.gLut : undefined,
            params.bLut instanceof Uint8Array ? params.bLut : undefined
          );
        } else if (Array.isArray(params.points) && params.points.length > 0) {
          this.applyCurves(testImg, this.createCurveLut(params.points as { x: number; y: number }[]));
        }
        break;
    }

    const r = new Uint8Array(256);
    const g = new Uint8Array(256);
    const b = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      r[i] = stripData[i * 4];
      g[i] = stripData[i * 4 + 1];
      b[i] = stripData[i * 4 + 2];
    }

    const lut = { r, g, b };
    if (key) {
      if (this.lutCache.size >= this.MAX_LUT_CACHE_SIZE) {
        const oldest = this.lutCache.keys().next().value;
        if (oldest !== undefined) this.lutCache.delete(oldest);
      }
      this.lutCache.set(key, lut);
    }
    return lut;
  }

  /**
   * Applies a precomputed 256-entry RGB LUT to an ImageData buffer in a single vectorized pass.
   */
  public static applyLUT(
    imageData: ImageData,
    lut: { r: Uint8Array; g: Uint8Array; b: Uint8Array }
  ): void {
    const data = imageData.data;
    const len = data.length;
    const rLut = lut.r;
    const gLut = lut.g;
    const bLut = lut.b;

    for (let i = 0; i < len; i += 4) {
      data[i] = rLut[data[i]];
      data[i + 1] = gLut[data[i + 1]];
      data[i + 2] = bLut[data[i + 2]];
    }
  }

  /**
   * Dispatches and applies non-destructive adjustment data to an ImageData buffer.
   * Automatically uses the precomputed LUT engine for point adjustments.
   */
  public static applyAdjustmentData(imageData: ImageData, adjustment: AdjustmentData): void {
    const lut = this.getPointAdjustmentLUT(adjustment);
    if (lut) {
      this.applyLUT(imageData, lut);
      return;
    }

    const params = adjustment.params || {};
    const num = (v: unknown, fb: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fb);
    switch (adjustment.type) {
      case 'brightness-contrast':
        this.applyBrightnessContrast(imageData, num(params.brightness, 0), num(params.contrast, 0));
        break;
      case 'hue-saturation':
        this.applyHueSaturation(imageData, num(params.hue, 0), num(params.saturation, 0));
        break;
      case 'invert':
        this.applyInvert(imageData);
        break;
      case 'black-white':
        this.applyGrayscale(imageData);
        break;
      case 'sepia':
        this.applySepia(imageData);
        break;
      case 'threshold':
        this.applyThreshold(imageData, num(params.threshold, 128));
        break;
      case 'posterize':
        this.applyPosterize(imageData, num(params.levels, 4));
        break;
      case 'levels':
        this.applyLevels(
          imageData,
          num(params.inBlack, 0),
          num(params.inGamma, 1.0),
          num(params.inWhite, 255),
          num(params.outBlack, 0),
          num(params.outWhite, 255)
        );
        break;
      case 'curves':
        if (params.masterLut instanceof Uint8Array) {
          this.applyCurves(
            imageData,
            params.masterLut,
            params.rLut instanceof Uint8Array ? params.rLut : undefined,
            params.gLut instanceof Uint8Array ? params.gLut : undefined,
            params.bLut instanceof Uint8Array ? params.bLut : undefined
          );
        } else if (Array.isArray(params.points) && params.points.length > 0) {
          // Curves imported from a PSD carry control points rather than a LUT.
          this.applyCurves(imageData, this.createCurveLut(params.points as { x: number; y: number }[]));
        }
        break;
      case 'color-balance':
        this.applyColorBalance(
          imageData,
          params.shadows as ToneBalance | undefined,
          params.midtones as ToneBalance | undefined,
          params.highlights as ToneBalance | undefined,
          typeof params.preserveLuminosity === 'boolean' ? params.preserveLuminosity : true
        );
        break;
      case 'channel-mixer':
        this.applyChannelMixer(imageData, params as Parameters<typeof Adjustments.applyChannelMixer>[1]);
        break;
      case 'selective-color':
        this.applySelectiveColor(
          imageData,
          (params.adjustments as Parameters<typeof Adjustments.applySelectiveColor>[1]) || {},
          typeof params.relative === 'boolean' ? params.relative : false
        );
        break;
      case 'gradient-map':
        if (Array.isArray(params.stops)) {
          this.applyGradientMap(imageData, params.stops as Parameters<typeof Adjustments.applyGradientMap>[1]);
        }
        break;
      case 'lookup':
        if (params.lut && typeof params.lut === 'object') {
          this.apply3DLUT(imageData, params.lut as CubeLUT3D);
        }
        break;
    }
  }

  /**
   * Color Balance adjustment across Shadows, Midtones, and Highlights.
   * Modifies Cyan/Red, Magenta/Green, and Yellow/Blue balances with optional luminosity preservation.
   */
  public static applyColorBalance(
    imageData: ImageData,
    shadows: ToneBalance = { cyanRed: 0, magentaGreen: 0, yellowBlue: 0 },
    midtones: ToneBalance = { cyanRed: 0, magentaGreen: 0, yellowBlue: 0 },
    highlights: ToneBalance = { cyanRed: 0, magentaGreen: 0, yellowBlue: 0 },
    preserveLuminosity: boolean = true
  ): void {
    const data = imageData.data;
    const len = data.length;

    const hasShadows = shadows.cyanRed !== 0 || shadows.magentaGreen !== 0 || shadows.yellowBlue !== 0;
    const hasMidtones = midtones.cyanRed !== 0 || midtones.magentaGreen !== 0 || midtones.yellowBlue !== 0;
    const hasHighlights = highlights.cyanRed !== 0 || highlights.magentaGreen !== 0 || highlights.yellowBlue !== 0;

    if (!hasShadows && !hasMidtones && !hasHighlights) return;

    for (let i = 0; i < len; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;

      const r0 = data[i];
      const g0 = data[i + 1];
      const b0 = data[i + 2];

      const lum = (0.299 * r0 + 0.587 * g0 + 0.114 * b0) / 255;

      const wS = Math.max(0, 1 - lum * 2);
      const wH = Math.max(0, (lum - 0.5) * 2);
      const wM = Math.max(0, 1 - Math.abs(lum - 0.5) * 2);

      const dR = (wS * shadows.cyanRed + wM * midtones.cyanRed + wH * highlights.cyanRed) * 0.6;
      const dG = (wS * shadows.magentaGreen + wM * midtones.magentaGreen + wH * highlights.magentaGreen) * 0.6;
      const dB = (wS * shadows.yellowBlue + wM * midtones.yellowBlue + wH * highlights.yellowBlue) * 0.6;

      let r1 = r0 + dR;
      let g1 = g0 + dG;
      let b1 = b0 + dB;

      if (preserveLuminosity) {
        const lum1 = 0.299 * r1 + 0.587 * g1 + 0.114 * b1;
        const lum0 = 0.299 * r0 + 0.587 * g0 + 0.114 * b0;
        const diff = lum0 - lum1;
        r1 += diff;
        g1 += diff;
        b1 += diff;
      }

      data[i] = Math.max(0, Math.min(255, Math.round(r1)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(g1)));
      data[i + 2] = Math.max(0, Math.min(255, Math.round(b1)));
    }
  }

  /**
   * Channel Mixer: recombines source color channels into target channels or grayscale monochrome.
   */
  public static applyChannelMixer(
    imageData: ImageData,
    matrix: ChannelMixerMatrix
  ): void {
    const data = imageData.data;
    const len = data.length;

    const isMono = !!matrix.monochrome;
    const mono = matrix.mono || { r: 40, g: 40, b: 20, constant: 0 };
    const red = matrix.red || { r: 100, g: 0, b: 0, constant: 0 };
    const green = matrix.green || { r: 0, g: 100, b: 0, constant: 0 };
    const blue = matrix.blue || { r: 0, g: 0, b: 100, constant: 0 };

    for (let i = 0; i < len; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];

      if (isMono) {
        const val = Math.max(
          0,
          Math.min(
            255,
            Math.round((r * mono.r + g * mono.g + b * mono.b) / 100 + (mono.constant ?? 0) * 2.55)
          )
        );
        data[i] = val;
        data[i + 1] = val;
        data[i + 2] = val;
      } else {
        const nr = Math.max(
          0,
          Math.min(
            255,
            Math.round((r * red.r + g * red.g + b * red.b) / 100 + (red.constant ?? 0) * 2.55)
          )
        );
        const ng = Math.max(
          0,
          Math.min(
            255,
            Math.round((r * green.r + g * green.g + b * green.b) / 100 + (green.constant ?? 0) * 2.55)
          )
        );
        const nb = Math.max(
          0,
          Math.min(
            255,
            Math.round((r * blue.r + g * blue.g + b * blue.b) / 100 + (blue.constant ?? 0) * 2.55)
          )
        );
        data[i] = nr;
        data[i + 1] = ng;
        data[i + 2] = nb;
      }
    }
  }

  /**
   * Selective Color adjustment: adjusts CMYK values within specific color ranges.
   */
  public static applySelectiveColor(
    imageData: ImageData,
    adjustments: SelectiveColorData,
    relative: boolean = false
  ): void {
    const data = imageData.data;
    const len = data.length;

    for (let i = 0; i < len; i += 4) {
      const a = data[i + 3];
      if (a === 0) continue;

      const r = data[i] / 255;
      const g = data[i + 1] / 255;
      const b = data[i + 2] / 255;

      const max = Math.max(r, g, b);
      const min = Math.min(r, g, b);

      const activeAdjustments: { key: SelectiveColorKey; weight: number }[] = [];

      if (r > g && r > b) {
        activeAdjustments.push({ key: 'reds', weight: (r - Math.max(g, b)) / r });
      }
      if (r > b && g > b) {
        activeAdjustments.push({ key: 'yellows', weight: (Math.min(r, g) - b) / Math.max(r, g) });
      }
      if (g > r && g > b) {
        activeAdjustments.push({ key: 'greens', weight: (g - Math.max(r, b)) / g });
      }
      if (g > r && b > r) {
        activeAdjustments.push({ key: 'cyans', weight: (Math.min(g, b) - r) / Math.max(g, b) });
      }
      if (b > r && b > g) {
        activeAdjustments.push({ key: 'blues', weight: (b - Math.max(r, g)) / b });
      }
      if (r > g && b > g) {
        activeAdjustments.push({ key: 'magentas', weight: (Math.min(r, b) - g) / Math.max(r, b) });
      }
      if (min > 0.5) {
        activeAdjustments.push({ key: 'whites', weight: (min - 0.5) * 2 });
      }
      if (max < 0.5) {
        activeAdjustments.push({ key: 'blacks', weight: (0.5 - max) * 2 });
      }
      if (max >= 0.1 && min <= 0.9) {
        activeAdjustments.push({ key: 'neutrals', weight: 1 - Math.abs(max - 0.5) * 2 });
      }

      const rawC = 1 - r;
      const rawM = 1 - g;
      const rawY = 1 - b;
      let k = Math.min(rawC, rawM, rawY);
      const denom = 1 - k;
      let c = denom > 1e-6 ? (rawC - k) / denom : 0;
      let m = denom > 1e-6 ? (rawM - k) / denom : 0;
      let y = denom > 1e-6 ? (rawY - k) / denom : 0;

      let touched = false;
      for (const { key, weight } of activeAdjustments) {
        const adj = adjustments[key];
        if (!adj) continue;

        const deltaC = (adj.cyan ?? 0) / 100;
        const deltaM = (adj.magenta ?? 0) / 100;
        const deltaY = (adj.yellow ?? 0) / 100;
        const deltaK = (adj.black ?? 0) / 100;
        if (deltaC === 0 && deltaM === 0 && deltaY === 0 && deltaK === 0) continue;
        touched = true;

        if (relative) {
          c += c * deltaC * weight;
          m += m * deltaM * weight;
          y += y * deltaY * weight;
          k += k * deltaK * weight;
        } else {
          c += deltaC * weight;
          m += deltaM * weight;
          y += deltaY * weight;
          k += deltaK * weight;
        }
      }
      if (!touched) continue;

      c = Math.max(0, Math.min(1, c));
      m = Math.max(0, Math.min(1, m));
      y = Math.max(0, Math.min(1, y));
      k = Math.max(0, Math.min(1, k));

      const nr = Math.max(0, Math.min(255, Math.round((1 - Math.min(1, c * (1 - k) + k)) * 255)));
      const ng = Math.max(0, Math.min(255, Math.round((1 - Math.min(1, m * (1 - k) + k)) * 255)));
      const nb = Math.max(0, Math.min(255, Math.round((1 - Math.min(1, y * (1 - k) + k)) * 255)));

      data[i] = nr;
      data[i + 1] = ng;
      data[i + 2] = nb;
    }
  }

  /**
   * Gradient Map: maps image luminance (0..255) to colors sampled along a gradient ramp.
   */
  public static applyGradientMap(
    imageData: ImageData,
    stops: { offset: number; color: string }[]
  ): void {
    if (!stops || stops.length === 0) return;
    const sorted = [...stops].sort((a, b) => a.offset - b.offset);

    const lutR = new Uint8Array(256);
    const lutG = new Uint8Array(256);
    const lutB = new Uint8Array(256);

    const parseColor = (col: string): [number, number, number] => {
      if (col.startsWith('#')) {
        const hex = col.slice(1);
        if (hex.length === 3) {
          return [
            parseInt(hex[0] + hex[0], 16) || 0,
            parseInt(hex[1] + hex[1], 16) || 0,
            parseInt(hex[2] + hex[2], 16) || 0,
          ];
        }
        return [
          parseInt(hex.slice(0, 2), 16) || 0,
          parseInt(hex.slice(2, 4), 16) || 0,
          parseInt(hex.slice(4, 6), 16) || 0,
        ];
      }
      return [0, 0, 0];
    };

    const parsedStops = sorted.map((s) => ({
      offset: Math.max(0, Math.min(1, s.offset)),
      rgb: parseColor(s.color),
    }));

    for (let i = 0; i < 256; i++) {
      const t = i / 255;
      if (t <= parsedStops[0].offset) {
        lutR[i] = parsedStops[0].rgb[0];
        lutG[i] = parsedStops[0].rgb[1];
        lutB[i] = parsedStops[0].rgb[2];
      } else if (t >= parsedStops[parsedStops.length - 1].offset) {
        const last = parsedStops[parsedStops.length - 1];
        lutR[i] = last.rgb[0];
        lutG[i] = last.rgb[1];
        lutB[i] = last.rgb[2];
      } else {
        for (let s = 0; s < parsedStops.length - 1; s++) {
          const s0 = parsedStops[s];
          const s1 = parsedStops[s + 1];
          if (t >= s0.offset && t <= s1.offset) {
            const range = s1.offset - s0.offset || 1;
            const frac = (t - s0.offset) / range;
            lutR[i] = Math.round(s0.rgb[0] + (s1.rgb[0] - s0.rgb[0]) * frac);
            lutG[i] = Math.round(s0.rgb[1] + (s1.rgb[1] - s0.rgb[1]) * frac);
            lutB[i] = Math.round(s0.rgb[2] + (s1.rgb[2] - s0.rgb[2]) * frac);
            break;
          }
        }
      }
    }

    const data = imageData.data;
    const len = data.length;

    for (let i = 0; i < len; i += 4) {
      if (data[i + 3] === 0) continue;
      const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      data[i] = lutR[lum];
      data[i + 1] = lutG[lum];
      data[i + 2] = lutB[lum];
    }
  }

  /**
   * Parses standard Adobe/Resolve .cube 3D LUT text file into a trilinear grid.
   */
  public static parseCubeLUT(cubeText: string): CubeLUT3D | null {
    const lines = cubeText.split(/\r?\n/);
    let size = 0;
    let title = '';
    const rgbValues: number[] = [];

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;

      if (line.startsWith('TITLE')) {
        title = line.replace(/^TITLE\s*"?/, '').replace(/"?$/, '');
        continue;
      }
      if (line.startsWith('LUT_3D_SIZE')) {
        const parts = line.split(/\s+/);
        size = parseInt(parts[1], 10) || 0;
        continue;
      }
      if (line.startsWith('LUT_1D_SIZE')) {
        continue;
      }

      const parts = line.split(/\s+/).map(Number);
      if (parts.length >= 3 && !isNaN(parts[0]) && !isNaN(parts[1]) && !isNaN(parts[2])) {
        rgbValues.push(parts[0], parts[1], parts[2]);
      }
    }

    if (size <= 1 || rgbValues.length < size * size * size * 3) {
      return null;
    }

    return {
      title,
      size,
      data: new Float32Array(rgbValues.slice(0, size * size * size * 3)),
    };
  }

  /**
   * Applies a 3D LUT to an ImageData buffer using trilinear interpolation.
   */
  public static apply3DLUT(imageData: ImageData, lut: CubeLUT3D): void {
    const data = imageData.data;
    const len = data.length;
    const size = lut.size;
    const lutData = lut.data;
    const maxIdx = size - 1;

    // A byte has 256 values, so where each one falls in the table is worked out once.
    const low = new Int32Array(256);
    const high = new Int32Array(256);
    const part = new Float64Array(256);
    for (let v = 0; v < 256; v++) {
      const at = (v / 255) * maxIdx;
      low[v] = Math.floor(at);
      high[v] = Math.min(maxIdx, low[v] + 1);
      part[v] = at - low[v];
    }
    const row = size * 3;
    const plane = size * size * 3;

    for (let i = 0; i < len; i += 4) {
      if (data[i + 3] === 0) continue;

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const dr = part[r];
      const dg = part[g];
      const db = part[b];
      const r0 = low[r] * 3;
      const r1 = high[r] * 3;
      const g0b0 = low[g] * row + low[b] * plane;
      const g1b0 = high[g] * row + low[b] * plane;
      const g0b1 = low[g] * row + high[b] * plane;
      const g1b1 = high[g] * row + high[b] * plane;

      for (let ch = 0; ch < 3; ch++) {
        const c000 = lutData[g0b0 + r0 + ch];
        const c100 = lutData[g0b0 + r1 + ch];
        const c010 = lutData[g1b0 + r0 + ch];
        const c110 = lutData[g1b0 + r1 + ch];
        const c001 = lutData[g0b1 + r0 + ch];
        const c101 = lutData[g0b1 + r1 + ch];
        const c011 = lutData[g1b1 + r0 + ch];
        const c111 = lutData[g1b1 + r1 + ch];

        const c00 = c000 * (1 - dr) + c100 * dr;
        const c10 = c010 * (1 - dr) + c110 * dr;
        const c01 = c001 * (1 - dr) + c101 * dr;
        const c11 = c011 * (1 - dr) + c111 * dr;

        const c0 = c00 * (1 - dg) + c10 * dg;
        const c1 = c01 * (1 - dg) + c11 * dg;

        const c = c0 * (1 - db) + c1 * db;
        data[i + ch] = Math.max(0, Math.min(255, Math.round(c * 255)));
      }
    }
  }
}
