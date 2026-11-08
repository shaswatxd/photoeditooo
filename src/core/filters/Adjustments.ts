import { AdjustmentData } from '../../types/editor';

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
      let r = factor * (data[i] - 128) + 128 + brightness;
      let g = factor * (data[i + 1] - 128) + 128 + brightness;
      let b = factor * (data[i + 2] - 128) + 128 + brightness;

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
      hue === 0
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

      // 3. Highlights & Shadows
      if (highlights !== 0 || shadows !== 0) {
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
      }

      // 4. Contrast & Brightness
      if (contrast !== 0 || brightness !== 0) {
        r = contrastFactor * (r - 128) + 128 + brightness;
        g = contrastFactor * (g - 128) + 128 + brightness;
        b = contrastFactor * (b - 128) + 128 + brightness;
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
          let [h, s, l] = this.rgbToHsl(r / 255, g / 255, b / 255);
          h = (h + hueNorm + 1) % 1;
          s = Math.max(0, Math.min(1, s * totalSat));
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
      let r = data[i] / 255;
      let g = data[i + 1] / 255;
      let b = data[i + 2] / 255;

      let [h, s, l] = this.rgbToHsl(r, g, b);

      h = (h + hueDelta / 360 + 1) % 1;
      s = Math.max(0, Math.min(1, s * satFactor));

      let [newR, newG, newB] = this.hslToRgb(h, s, l);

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
   * Generates a 256-byte lookup table for Photoshop-standard Levels adjustments.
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
   * Creates a monotonic cubic spline 256-byte LUT for Photoshop-style Curves adjustments.
   */
  public static createCurveLut(points: { x: number; y: number }[]): Uint8Array {
    const lut = new Uint8Array(256);
    if (!points || points.length === 0) {
      for (let i = 0; i < 256; i++) lut[i] = i;
      return lut;
    }

    // Sort control points by x
    const sorted = [...points].sort((a, b) => a.x - b.x);

    // Linear piecewise interpolation between control points with clamping
    for (let i = 0; i < 256; i++) {
      if (i <= sorted[0].x) {
        lut[i] = Math.max(0, Math.min(255, Math.round(sorted[0].y)));
      } else if (i >= sorted[sorted.length - 1].x) {
        lut[i] = Math.max(0, Math.min(255, Math.round(sorted[sorted.length - 1].y)));
      } else {
        // Find segment
        for (let s = 0; s < sorted.length - 1; s++) {
          const p1 = sorted[s];
          const p2 = sorted[s + 1];
          if (i >= p1.x && i <= p2.x) {
            const t = (i - p1.x) / (p2.x - p1.x);
            // Smooth cosine / hermite curve interpolation
            const smoothT = (1 - Math.cos(t * Math.PI)) / 2;
            const y = p1.y + smoothT * (p2.y - p1.y);
            lut[i] = Math.max(0, Math.min(255, Math.round(y)));
            break;
          }
        }
      }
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
    let minR = 255, maxR = 0;
    let minG = 255, maxG = 0;
    let minB = 255, maxB = 0;

    for (let i = 0; i < len; i += 4) {
      if (data[i + 3] === 0) continue; // Skip fully transparent pixels
      if (data[i] < minR) minR = data[i];
      if (data[i] > maxR) maxR = data[i];
      if (data[i + 1] < minG) minG = data[i + 1];
      if (data[i + 1] > maxG) maxG = data[i + 1];
      if (data[i + 2] < minB) minB = data[i + 2];
      if (data[i + 2] > maxB) maxB = data[i + 2];
    }

    const rangeR = maxR - minR || 1;
    const rangeG = maxG - minG || 1;
    const rangeB = maxB - minB || 1;

    for (let i = 0; i < len; i += 4) {
      data[i] = Math.min(255, Math.max(0, Math.round(((data[i] - minR) / rangeR) * 255)));
      data[i + 1] = Math.min(255, Math.max(0, Math.round(((data[i + 1] - minG) / rangeG) * 255)));
      data[i + 2] = Math.min(255, Math.max(0, Math.round(((data[i + 2] - minB) / rangeB) * 255)));
    }
  }

  private static lutCache = new Map<string, { r: Uint8Array; g: Uint8Array; b: Uint8Array }>();

  /**
   * Generates or retrieves a precomputed 256-entry lookup table for point adjustments.
   * Point adjustments (brightness/contrast, levels, curves, invert, threshold, posterize, sepia)
   * can be executed in a single vectorized pass per pixel, speeding up compositing by 5-10x.
   */
  public static getPointAdjustmentLUT(adjustment: AdjustmentData): { r: Uint8Array; g: Uint8Array; b: Uint8Array } | null {
    const pointTypes = ['brightness-contrast', 'invert', 'black-white', 'threshold', 'posterize', 'levels', 'curves', 'sepia'];
    if (!pointTypes.includes(adjustment.type)) {
      return null;
    }

    const key = `${adjustment.type}_${JSON.stringify(adjustment.params || {})}`;
    const cached = this.lutCache.get(key);
    if (cached) return cached;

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

    const params = adjustment.params || {};
    switch (adjustment.type) {
      case 'brightness-contrast':
        this.applyBrightnessContrast(testImg, params.brightness ?? 0, params.contrast ?? 0);
        break;
      case 'invert':
        this.applyInvert(testImg);
        break;
      case 'black-white':
        this.applyGrayscale(testImg);
        break;
      case 'sepia':
        this.applySepia(testImg);
        break;
      case 'threshold':
        this.applyThreshold(testImg, params.threshold ?? 128);
        break;
      case 'posterize':
        this.applyPosterize(testImg, params.levels ?? 4);
        break;
      case 'levels':
        this.applyLevels(
          testImg,
          params.inBlack ?? 0,
          params.inGamma ?? 1.0,
          params.inWhite ?? 255,
          params.outBlack ?? 0,
          params.outWhite ?? 255
        );
        break;
      case 'curves':
        if (params.masterLut) {
          this.applyCurves(testImg, params.masterLut, params.rLut, params.gLut, params.bLut);
        } else if (Array.isArray(params.points) && params.points.length > 0) {
          this.applyCurves(testImg, this.createCurveLut(params.points));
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
    this.lutCache.set(key, lut);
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
    switch (adjustment.type) {
      case 'brightness-contrast':
        this.applyBrightnessContrast(imageData, params.brightness ?? 0, params.contrast ?? 0);
        break;
      case 'hue-saturation':
        this.applyHueSaturation(imageData, params.hue ?? 0, params.saturation ?? 0);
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
        this.applyThreshold(imageData, params.threshold ?? 128);
        break;
      case 'posterize':
        this.applyPosterize(imageData, params.levels ?? 4);
        break;
      case 'levels':
        this.applyLevels(
          imageData,
          params.inBlack ?? 0,
          params.inGamma ?? 1.0,
          params.inWhite ?? 255,
          params.outBlack ?? 0,
          params.outWhite ?? 255
        );
        break;
      case 'curves':
        if (params.masterLut) {
          this.applyCurves(
            imageData,
            params.masterLut,
            params.rLut,
            params.gLut,
            params.bLut
          );
        } else if (Array.isArray(params.points) && params.points.length > 0) {
          // Curves imported from a PSD carry control points rather than a LUT.
          this.applyCurves(imageData, this.createCurveLut(params.points));
        }
        break;
    }
  }
}
