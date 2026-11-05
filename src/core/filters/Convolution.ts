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

  /**
   * Fast separable box blur with variable radius.
   */
  public static applyBoxBlur(imageData: ImageData, radius: number = 3): void {
    const r = Math.max(1, Math.min(30, Math.round(radius)));
    const w = imageData.width;
    const h = imageData.height;
    const d = imageData.data;
    const temp = new Uint8ClampedArray(d.length);

    for (let y = 0; y < h; y++) {
      let rSum = 0, gSum = 0, bSum = 0, aSum = 0, count = 0;
      const yOffset = y * w * 4;

      for (let x = -r; x <= r; x++) {
        if (x >= 0 && x < w) {
          const idx = yOffset + x * 4;
          rSum += d[idx];
          gSum += d[idx + 1];
          bSum += d[idx + 2];
          aSum += d[idx + 3];
          count++;
        }
      }

      for (let x = 0; x < w; x++) {
        const outIdx = yOffset + x * 4;
        temp[outIdx] = rSum / count;
        temp[outIdx + 1] = gSum / count;
        temp[outIdx + 2] = bSum / count;
        temp[outIdx + 3] = aSum / count;

        const removeX = x - r;
        const addX = x + r + 1;
        if (removeX >= 0) {
          const rIdx = yOffset + removeX * 4;
          rSum -= d[rIdx];
          gSum -= d[rIdx + 1];
          bSum -= d[rIdx + 2];
          aSum -= d[rIdx + 3];
          count--;
        }
        if (addX < w) {
          const aIdx = yOffset + addX * 4;
          rSum += d[aIdx];
          gSum += d[aIdx + 1];
          bSum += d[aIdx + 2];
          aSum += d[aIdx + 3];
          count++;
        }
      }
    }

    for (let x = 0; x < w; x++) {
      let rSum = 0, gSum = 0, bSum = 0, aSum = 0, count = 0;

      for (let y = -r; y <= r; y++) {
        if (y >= 0 && y < h) {
          const idx = (y * w + x) * 4;
          rSum += temp[idx];
          gSum += temp[idx + 1];
          bSum += temp[idx + 2];
          aSum += temp[idx + 3];
          count++;
        }
      }

      for (let y = 0; y < h; y++) {
        const outIdx = (y * w + x) * 4;
        d[outIdx] = rSum / count;
        d[outIdx + 1] = gSum / count;
        d[outIdx + 2] = bSum / count;
        d[outIdx + 3] = aSum / count;

        const removeY = y - r;
        const addY = y + r + 1;
        if (removeY >= 0) {
          const rIdx = (removeY * w + x) * 4;
          rSum -= temp[rIdx];
          gSum -= temp[rIdx + 1];
          bSum -= temp[rIdx + 2];
          aSum -= temp[rIdx + 3];
          count--;
        }
        if (addY < h) {
          const aIdx = (addY * w + x) * 4;
          rSum += temp[aIdx];
          gSum += temp[aIdx + 1];
          bSum += temp[aIdx + 2];
          aSum += temp[aIdx + 3];
          count++;
        }
      }
    }
  }

  /**
   * Radial vignette shading.
   */
  public static applyVignette(imageData: ImageData, strength: number = 0.5): void {
    const w = imageData.width;
    const h = imageData.height;
    const d = imageData.data;
    const cx = w / 2;
    const cy = h / 2;
    const maxDist = Math.hypot(cx, cy);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dist = Math.hypot(x - cx, y - cy) / maxDist;
        const factor = Math.max(0, 1 - Math.pow(dist, 2) * strength);
        const idx = (y * w + x) * 4;
        d[idx] = Math.round(d[idx] * factor);
        d[idx + 1] = Math.round(d[idx + 1] * factor);
        d[idx + 2] = Math.round(d[idx + 2] * factor);
      }
    }
  }

  /**
   * Motion Blur: Directional linear blur along an angle.
   */
  public static applyMotionBlur(imageData: ImageData, angleDeg: number = 0, distance: number = 12): void {
    const dist = Math.max(1, Math.min(100, Math.round(distance)));
    const rad = (angleDeg * Math.PI) / 180;
    const w = imageData.width;
    const h = imageData.height;
    const src = new Uint8ClampedArray(imageData.data);
    const dst = imageData.data;
    const steps = Math.max(3, dist);

    const cos = Math.cos(rad);
    const sin = Math.sin(rad);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let r = 0, g = 0, b = 0, a = 0;
        let count = 0;

        for (let s = -steps / 2; s <= steps / 2; s++) {
          const sampleX = Math.round(x + (s / (steps / 2)) * (dist / 2) * cos);
          const sampleY = Math.round(y + (s / (steps / 2)) * (dist / 2) * sin);

          if (sampleX >= 0 && sampleX < w && sampleY >= 0 && sampleY < h) {
            const sIdx = (sampleY * w + sampleX) * 4;
            r += src[sIdx];
            g += src[sIdx + 1];
            b += src[sIdx + 2];
            a += src[sIdx + 3];
            count++;
          }
        }

        const outIdx = (y * w + x) * 4;
        dst[outIdx] = Math.round(r / count);
        dst[outIdx + 1] = Math.round(g / count);
        dst[outIdx + 2] = Math.round(b / count);
        dst[outIdx + 3] = Math.round(a / count);
      }
    }
  }

  /**
   * Distort: Ripple filter.
   */
  public static applyRipple(imageData: ImageData, amplitude: number = 8, wavelength: number = 30): void {
    const w = imageData.width;
    const h = imageData.height;
    const src = new Uint8ClampedArray(imageData.data);
    const dst = imageData.data;

    for (let y = 0; y < h; y++) {
      const offsetX = Math.sin((y / wavelength) * Math.PI * 2) * amplitude;
      for (let x = 0; x < w; x++) {
        const sx = Math.max(0, Math.min(w - 1, Math.round(x + offsetX)));
        const srcIdx = (y * w + sx) * 4;
        const dstIdx = (y * w + x) * 4;
        dst[dstIdx] = src[srcIdx];
        dst[dstIdx + 1] = src[srcIdx + 1];
        dst[dstIdx + 2] = src[srcIdx + 2];
        dst[dstIdx + 3] = src[srcIdx + 3];
      }
    }
  }

  /**
   * Distort: Twirl filter.
   */
  public static applyTwirl(imageData: ImageData, angleDeg: number = 60): void {
    const w = imageData.width;
    const h = imageData.height;
    const cx = w / 2;
    const cy = h / 2;
    const maxRadius = Math.min(cx, cy);
    const maxAngleRad = (angleDeg * Math.PI) / 180;
    const src = new Uint8ClampedArray(imageData.data);
    const dst = imageData.data;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.hypot(dx, dy);

        let sx = x;
        let sy = y;

        if (dist < maxRadius && dist > 0) {
          const factor = (maxRadius - dist) / maxRadius;
          const theta = Math.atan2(dy, dx) + maxAngleRad * factor;
          sx = Math.round(cx + dist * Math.cos(theta));
          sy = Math.round(cy + dist * Math.sin(theta));
          sx = Math.max(0, Math.min(w - 1, sx));
          sy = Math.max(0, Math.min(h - 1, sy));
        }

        const srcIdx = (sy * w + sx) * 4;
        const dstIdx = (y * w + x) * 4;
        dst[dstIdx] = src[srcIdx];
        dst[dstIdx + 1] = src[srcIdx + 1];
        dst[dstIdx + 2] = src[srcIdx + 2];
        dst[dstIdx + 3] = src[srcIdx + 3];
      }
    }
  }

  /**
   * Pixelate: Color Halftone effect.
   */
  public static applyHalftone(imageData: ImageData, dotSize: number = 6): void {
    const bs = Math.max(3, Math.min(40, Math.round(dotSize)));
    const w = imageData.width;
    const h = imageData.height;
    const d = imageData.data;
    const radius = bs / 2;

    for (let by = 0; by < h; by += bs) {
      for (let bx = 0; bx < w; bx += bs) {
        let lumSum = 0;
        let count = 0;
        const bw = Math.min(bs, w - bx);
        const bh = Math.min(bs, h - by);

        for (let py = 0; py < bh; py++) {
          for (let px = 0; px < bw; px++) {
            const idx = ((by + py) * w + (bx + px)) * 4;
            lumSum += 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
            count++;
          }
        }

        const avgLum = lumSum / count; // 0 to 255
        const activeRadius = (1 - avgLum / 255) * radius;

        const cellCx = bx + bw / 2;
        const cellCy = by + bh / 2;

        for (let py = 0; py < bh; py++) {
          for (let px = 0; px < bw; px++) {
            const curX = bx + px;
            const curY = by + py;
            const dist = Math.hypot(curX - cellCx, curY - cellCy);
            const idx = (curY * w + curX) * 4;

            if (dist <= activeRadius) {
              d[idx] = 0;
              d[idx + 1] = 0;
              d[idx + 2] = 0;
            } else {
              d[idx] = 255;
              d[idx + 1] = 255;
              d[idx + 2] = 255;
            }
          }
        }
      }
    }
  }

  /**
   * Render: Clouds procedural noise filter (Photoshop classic).
   */
  public static applyClouds(imageData: ImageData): void {
    const w = imageData.width;
    const h = imageData.height;
    const d = imageData.data;

    // Fast integer-hash noise synthesis
    const noise2D = (x: number, y: number): number => {
      let n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
      return n - Math.floor(n);
    };

    const smoothNoise = (x: number, y: number): number => {
      const corners = (noise2D(x - 1, y - 1) + noise2D(x + 1, y - 1) + noise2D(x - 1, y + 1) + noise2D(x + 1, y + 1)) / 16;
      const sides = (noise2D(x - 1, y) + noise2D(x + 1, y) + noise2D(x, y - 1) + noise2D(x, y + 1)) / 8;
      const center = noise2D(x, y) / 4;
      return corners + sides + center;
    };

    const interpolatedNoise = (x: number, y: number): number => {
      const intX = Math.floor(x);
      const fracX = x - intX;
      const intY = Math.floor(y);
      const fracY = y - intY;

      const v1 = smoothNoise(intX, intY);
      const v2 = smoothNoise(intX + 1, intY);
      const v3 = smoothNoise(intX, intY + 1);
      const v4 = smoothNoise(intX + 1, intY + 1);

      const i1 = v1 * (1 - fracX) + v2 * fracX;
      const i2 = v3 * (1 - fracX) + v4 * fracX;
      return i1 * (1 - fracY) + i2 * fracY;
    };

    const perlin = (x: number, y: number): number => {
      let total = 0;
      let p = 0.5;
      for (let i = 0; i < 4; i++) {
        const freq = Math.pow(2, i) * 0.015;
        const amp = Math.pow(p, i);
        total += interpolatedNoise(x * freq, y * freq) * amp;
      }
      return Math.max(0, Math.min(1, total));
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const val = Math.round(perlin(x, y) * 255);
        const idx = (y * w + x) * 4;
        d[idx] = val;
        d[idx + 1] = val;
        d[idx + 2] = val;
        d[idx + 3] = 255;
      }
    }
  }
}
