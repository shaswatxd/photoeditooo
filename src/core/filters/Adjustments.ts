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
}
