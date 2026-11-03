export class Convolution {
  public static applyKernel(
    imageData: ImageData,
    weights: number[],
    opaque: boolean = true
  ): void {
    const side = Math.round(Math.sqrt(weights.length));
    const halfSide = Math.floor(side / 2);
    const src = imageData.data;
    const sw = imageData.width;
    const sh = imageData.height;

    // Temporary buffer to hold source pixels
    const output = new Uint8ClampedArray(src.length);

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const dstOff = (y * sw + x) * 4;
        let r = 0, g = 0, b = 0, a = 0;

        for (let cy = 0; cy < side; cy++) {
          for (let cx = 0; cx < side; cx++) {
            const scx = Math.min(sw - 1, Math.max(0, x + cx - halfSide));
            const scy = Math.min(sh - 1, Math.max(0, y + cy - halfSide));
            const srcOff = (scy * sw + scx) * 4;
            const wt = weights[cy * side + cx];

            r += src[srcOff] * wt;
            g += src[srcOff + 1] * wt;
            b += src[srcOff + 2] * wt;
            a += src[srcOff + 3] * wt;
          }
        }

        output[dstOff] = Math.max(0, Math.min(255, Math.round(r)));
        output[dstOff + 1] = Math.max(0, Math.min(255, Math.round(g)));
        output[dstOff + 2] = Math.max(0, Math.min(255, Math.round(b)));
        output[dstOff + 3] = opaque ? src[dstOff + 3] : Math.max(0, Math.min(255, Math.round(a)));
      }
    }

    src.set(output);
  }

  public static applyGaussianBlur(imageData: ImageData): void {
    // 3x3 Gaussian kernel
    const kernel = [
      1 / 16, 2 / 16, 1 / 16,
      2 / 16, 4 / 16, 2 / 16,
      1 / 16, 2 / 16, 1 / 16,
    ];
    this.applyKernel(imageData, kernel);
  }

  public static applySharpen(imageData: ImageData): void {
    const kernel = [
      0, -1, 0,
      -1, 5, -1,
      0, -1, 0,
    ];
    this.applyKernel(imageData, kernel);
  }

  public static applyEdgeDetect(imageData: ImageData): void {
    const kernel = [
      -1, -1, -1,
      -1,  8, -1,
      -1, -1, -1,
    ];
    this.applyKernel(imageData, kernel);
  }

  public static applyEmboss(imageData: ImageData): void {
    const kernel = [
      -2, -1, 0,
      -1,  1, 1,
       0,  1, 2,
    ];
    this.applyKernel(imageData, kernel);
  }
}
