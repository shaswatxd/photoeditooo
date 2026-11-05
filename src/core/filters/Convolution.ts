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

  public static applyNoise(imageData: ImageData, amount: number = 25): void {
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
      const noise = (Math.random() - 0.5) * amount * 2;
      data[i] = Math.max(0, Math.min(255, data[i] + noise));
      data[i + 1] = Math.max(0, Math.min(255, data[i + 1] + noise));
      data[i + 2] = Math.max(0, Math.min(255, data[i + 2] + noise));
    }
  }

  public static applyHighPass(imageData: ImageData): void {
    const data = imageData.data;
    const clone = new Uint8ClampedArray(data);
    const blurred = {
      width: imageData.width,
      height: imageData.height,
      data: new Uint8ClampedArray(clone),
    } as ImageData;
    this.applyGaussianBlur(blurred);
    const bData = blurred.data;

    for (let i = 0; i < data.length; i += 4) {
      data[i] = Math.max(0, Math.min(255, 128 + (clone[i] - bData[i])));
      data[i + 1] = Math.max(0, Math.min(255, 128 + (clone[i + 1] - bData[i + 1])));
      data[i + 2] = Math.max(0, Math.min(255, 128 + (clone[i + 2] - bData[i + 2])));
    }
  }

  /**
   * Pixelate / Mosaic filter: groups pixels into blocks of uniform averaged color.
   */
  public static applyMosaic(imageData: ImageData, blockSize: number = 10): void {
    const bs = Math.max(2, Math.min(100, Math.round(blockSize)));
    const data = imageData.data;
    const w = imageData.width;
    const h = imageData.height;

    for (let by = 0; by < h; by += bs) {
      for (let bx = 0; bx < w; bx += bs) {
        let rSum = 0, gSum = 0, bSum = 0, aSum = 0;
        let count = 0;

        const bw = Math.min(bs, w - bx);
        const bh = Math.min(bs, h - by);

        for (let py = 0; py < bh; py++) {
          for (let px = 0; px < bw; px++) {
            const idx = ((by + py) * w + (bx + px)) * 4;
            rSum += data[idx];
            gSum += data[idx + 1];
            bSum += data[idx + 2];
            aSum += data[idx + 3];
            count++;
          }
        }

        const avgR = Math.round(rSum / count);
        const avgG = Math.round(gSum / count);
        const avgB = Math.round(bSum / count);
        const avgA = Math.round(aSum / count);

        for (let py = 0; py < bh; py++) {
          for (let px = 0; px < bw; px++) {
            const idx = ((by + py) * w + (bx + px)) * 4;
            data[idx] = avgR;
            data[idx + 1] = avgG;
            data[idx + 2] = avgB;
            data[idx + 3] = avgA;
          }
        }
      }
    }
  }
}
