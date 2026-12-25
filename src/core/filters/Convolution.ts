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

  /**
   * Gaussian blur of any size, as three box blurs in a row (within a few percent of
   * the true curve, and the time does not grow with the radius). Colors are weighted
   * by opacity, so transparent pixels do not leave a dark edge.
   */
  public static applyGaussianBlurRadius(imageData: ImageData, radius: number): void {
    const sigma = Math.max(0.3, Math.min(100, radius));
    const { width: w, height: h, data } = imageData;
    // Three box widths whose combined spread equals sigma.
    let low = Math.floor(Math.sqrt(4 * sigma * sigma + 1));
    if (low % 2 === 0) low--;
    const small = Math.round((12 * sigma * sigma - 3 * low * low - 12 * low - 9) / (-4 * low - 4));
    const radii = [0, 1, 2].map((i) => ((i < small ? low : low + 2) - 1) / 2);

    const size = Math.max(w, h);
    let line = new Float32Array(size);
    let out = new Float32Array(size);
    const blurLine = (n: number) => {
      for (const r of radii) {
        // Pixels past the edge repeat the edge pixel.
        let sum = line[0] * (r + 1);
        for (let i = 1; i <= r; i++) sum += line[Math.min(i, n - 1)];
        for (let i = 0; i < n; i++) {
          out[i] = sum / (2 * r + 1);
          sum += line[Math.min(i + r + 1, n - 1)] - line[Math.max(i - r, 0)];
        }
        [line, out] = [out, line];
      }
    };

    // 16 bits per value keep the rounding between the two passes invisible.
    const work = new Uint16Array(data.length);
    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      work[i] = data[i] * a;
      work[i + 1] = data[i + 1] * a;
      work[i + 2] = data[i + 2] * a;
      work[i + 3] = a * 255;
    }
    const pass = (lines: number, n: number, lineStep: number, step: number) => {
      for (let l = 0; l < lines; l++) {
        for (let c = 0; c < 4; c++) {
          const start = l * lineStep + c;
          for (let i = 0, p = start; i < n; i++, p += step) line[i] = work[p];
          blurLine(n);
          for (let i = 0, p = start; i < n; i++, p += step) work[p] = line[i] + 0.5;
        }
      }
    };
    pass(h, w, w * 4, 4);
    pass(w, h, 4, w * 4);

    for (let i = 0; i < data.length; i += 4) {
      const a = work[i + 3];
      if (a > 0) {
        data[i] = (work[i] / a) * 255;
        data[i + 1] = (work[i + 1] / a) * 255;
        data[i + 2] = (work[i + 2] / a) * 255;
      }
      data[i + 3] = a / 255;
    }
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
   * Render: Clouds procedural noise filter.
   */
  public static applyClouds(imageData: ImageData): void {
    const w = imageData.width;
    const h = imageData.height;
    const d = imageData.data;

    // Fast integer-hash noise synthesis
    const noise2D = (x: number, y: number): number => {
      const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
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
      const p = 0.5;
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

  /**
   * Surface Blur: Edge-preserving bilateral filter that smooths flat surfaces while preserving sharp edges.
   */
  public static applySurfaceBlur(imageData: ImageData, radius: number = 5, threshold: number = 25): void {
    const r = Math.max(1, Math.min(25, Math.round(radius)));
    const thresh = Math.max(1, Math.min(255, Math.round(threshold)));
    const w = imageData.width;
    const h = imageData.height;
    const src = new Uint8ClampedArray(imageData.data);
    const dst = imageData.data;

    const threshSq2 = 2 * thresh * thresh;
    const radiusSq2 = 2 * r * r;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const centerIdx = (y * w + x) * 4;
        const cr = src[centerIdx];
        const cg = src[centerIdx + 1];
        const cb = src[centerIdx + 2];
        const ca = src[centerIdx + 3];

        if (ca === 0) continue;

        let rSum = 0, gSum = 0, bSum = 0, wSum = 0;

        const yMin = Math.max(0, y - r);
        const yMax = Math.min(h - 1, y + r);
        const xMin = Math.max(0, x - r);
        const xMax = Math.min(w - 1, x + r);

        for (let ny = yMin; ny <= yMax; ny++) {
          const dy = ny - y;
          const dySq = dy * dy;
          for (let nx = xMin; nx <= xMax; nx++) {
            const dx = nx - x;
            const spatialDistSq = dx * dx + dySq;
            if (spatialDistSq > r * r) continue;

            const nIdx = (ny * w + nx) * 4;
            const nr = src[nIdx];
            const ng = src[nIdx + 1];
            const nb = src[nIdx + 2];

            const colorDiff = (Math.abs(nr - cr) + Math.abs(ng - cg) + Math.abs(nb - cb)) / 3;
            const colorDistSq = colorDiff * colorDiff;

            const weight = Math.exp(-spatialDistSq / radiusSq2 - colorDistSq / threshSq2);
            rSum += nr * weight;
            gSum += ng * weight;
            bSum += nb * weight;
            wSum += weight;
          }
        }

        if (wSum > 0) {
          dst[centerIdx] = Math.round(rSum / wSum);
          dst[centerIdx + 1] = Math.round(gSum / wSum);
          dst[centerIdx + 2] = Math.round(bSum / wSum);
        }
      }
    }
  }

  /**
   * Lens Blur: Circular aperture disc bokeh filter with highlight specular boosting.
   */
  public static applyLensBlur(imageData: ImageData, radius: number = 6, brightness: number = 0): void {
    const r = Math.max(1, Math.min(30, Math.round(radius)));
    const w = imageData.width;
    const h = imageData.height;
    const src = new Uint8ClampedArray(imageData.data);
    const dst = imageData.data;
    const rSq = r * r;
    const rows = 2 * r + 1;

    // The disc as one span per row: half its width at each distance from the center.
    const half = Array.from({ length: rows }, (_, k) => Math.floor(Math.sqrt(rSq - (k - r) * (k - r))));
    const highlightFactor = 1 + Math.max(0, brightness / 50);

    // Running totals along each source row, so a span is one subtraction however wide it is.
    // Only the rows the disc touches are kept.
    const stride = (w + 1) * 4;
    const totals = new Float64Array(rows * stride);
    const addRow = (y: number) => {
      let t = (y % rows) * stride;
      totals.fill(0, t, t + 4);
      for (let x = 0, idx = y * w * 4; x < w; x++, idx += 4, t += 4) {
        let pr = src[idx];
        let pg = src[idx + 1];
        let pb = src[idx + 2];
        if (highlightFactor > 1) {
          const lum = (0.299 * pr + 0.587 * pg + 0.114 * pb) / 255;
          if (lum > 0.7) {
            const boost = (lum - 0.7) * (highlightFactor - 1);
            pr = Math.min(255, pr * (1 + boost));
            pg = Math.min(255, pg * (1 + boost));
            pb = Math.min(255, pb * (1 + boost));
          }
        }
        totals[t + 4] = totals[t] + pr;
        totals[t + 5] = totals[t + 1] + pg;
        totals[t + 6] = totals[t + 2] + pb;
        totals[t + 7] = totals[t + 3] + src[idx + 3];
      }
    };
    for (let y = 0; y < Math.min(r, h); y++) addRow(y);

    const sums = new Float64Array(w * 4);
    const counts = new Int32Array(w);
    for (let y = 0; y < h; y++) {
      if (y + r < h) addRow(y + r);
      sums.fill(0);
      counts.fill(0);
      for (let k = 0; k < rows; k++) {
        const ny = y + k - r;
        if (ny < 0 || ny >= h) continue;
        const base = (ny % rows) * stride;
        const reach = half[k];
        for (let x = 0, o = 0; x < w; x++, o += 4) {
          const from = x > reach ? x - reach : 0;
          const to = x + reach + 1 < w ? x + reach + 1 : w;
          const a = base + from * 4;
          const b = base + to * 4;
          sums[o] += totals[b] - totals[a];
          sums[o + 1] += totals[b + 1] - totals[a + 1];
          sums[o + 2] += totals[b + 2] - totals[a + 2];
          sums[o + 3] += totals[b + 3] - totals[a + 3];
          counts[x] += to - from;
        }
      }
      for (let x = 0, o = 0, out = y * w * 4; x < w; x++, o += 4, out += 4) {
        dst[out] = Math.round(sums[o] / counts[x]);
        dst[out + 1] = Math.round(sums[o + 1] / counts[x]);
        dst[out + 2] = Math.round(sums[o + 2] / counts[x]);
        dst[out + 3] = Math.round(sums[o + 3] / counts[x]);
      }
    }
  }

  /**
   * Radial Blur: Spin or Zoom radial streak blur around center point.
   */
  public static applyRadialBlur(
    imageData: ImageData,
    mode: 'spin' | 'zoom' = 'spin',
    amount: number = 10,
    centerX?: number,
    centerY?: number
  ): void {
    const amt = Math.max(1, Math.min(50, Math.round(amount)));
    const w = imageData.width;
    const h = imageData.height;
    const cx = centerX ?? w / 2;
    const cy = centerY ?? h / 2;
    const src = new Uint8ClampedArray(imageData.data);
    const dst = imageData.data;
    const steps = Math.max(5, Math.min(20, Math.round(amt * 0.8)));

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const dist = Math.hypot(dx, dy);

        let rSum = 0, gSum = 0, bSum = 0, aSum = 0, count = 0;

        if (mode === 'spin') {
          const angle = Math.atan2(dy, dx);
          const maxTheta = (amt * 0.015);

          for (let s = -steps; s <= steps; s++) {
            const theta = angle + (s / steps) * maxTheta;
            const sx = Math.round(cx + dist * Math.cos(theta));
            const sy = Math.round(cy + dist * Math.sin(theta));
            if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
              const sIdx = (sy * w + sx) * 4;
              rSum += src[sIdx];
              gSum += src[sIdx + 1];
              bSum += src[sIdx + 2];
              aSum += src[sIdx + 3];
              count++;
            }
          }
        } else {
          // Zoom mode
          const maxZoom = amt * 0.01;
          for (let s = -steps; s <= steps; s++) {
            const scale = 1 + (s / steps) * maxZoom;
            const sx = Math.round(cx + dx * scale);
            const sy = Math.round(cy + dy * scale);
            if (sx >= 0 && sx < w && sy >= 0 && sy < h) {
              const sIdx = (sy * w + sx) * 4;
              rSum += src[sIdx];
              gSum += src[sIdx + 1];
              bSum += src[sIdx + 2];
              aSum += src[sIdx + 3];
              count++;
            }
          }
        }

        const outIdx = (y * w + x) * 4;
        if (count > 0) {
          dst[outIdx] = Math.round(rSum / count);
          dst[outIdx + 1] = Math.round(gSum / count);
          dst[outIdx + 2] = Math.round(bSum / count);
          dst[outIdx + 3] = Math.round(aSum / count);
        }
      }
    }
  }

  /**
   * Median Filter: Non-linear statistical filter that removes noise while preserving sharp boundaries.
   */
  public static applyMedian(imageData: ImageData, radius: number = 2): void {
    const r = Math.max(1, Math.min(5, Math.round(radius)));
    const w = imageData.width;
    const h = imageData.height;
    const src = new Uint8ClampedArray(imageData.data);
    const dst = imageData.data;
    const winSize = (2 * r + 1) * (2 * r + 1);
    const rList = new Uint8Array(winSize);
    const gList = new Uint8Array(winSize);
    const bList = new Uint8Array(winSize);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        let count = 0;
        const yMin = Math.max(0, y - r);
        const yMax = Math.min(h - 1, y + r);
        const xMin = Math.max(0, x - r);
        const xMax = Math.min(w - 1, x + r);

        for (let ny = yMin; ny <= yMax; ny++) {
          for (let nx = xMin; nx <= xMax; nx++) {
            const idx = (ny * w + nx) * 4;
            rList[count] = src[idx];
            gList[count] = src[idx + 1];
            bList[count] = src[idx + 2];
            count++;
          }
        }

        // Partial quick-select / sort for median
        const subR = rList.subarray(0, count).slice().sort();
        const subG = gList.subarray(0, count).slice().sort();
        const subB = bList.subarray(0, count).slice().sort();
        const mid = Math.floor(count / 2);

        const outIdx = (y * w + x) * 4;
        dst[outIdx] = subR[mid];
        dst[outIdx + 1] = subG[mid];
        dst[outIdx + 2] = subB[mid];
      }
    }
  }

  /**
   * Reduce Noise: Adaptive noise filtering preserving texture details.
   */
  public static applyReduceNoise(imageData: ImageData, strength: number = 5): void {
    const s = Math.max(1, Math.min(20, Math.round(strength)));
    this.applySurfaceBlur(imageData, Math.max(2, Math.round(s / 2)), s * 4);
  }

  /**
   * Dust & Scratches: Removes isolated blemishes and scratches exceeding a difference threshold.
   */
  public static applyDustAndScratches(imageData: ImageData, radius: number = 2, threshold: number = 15): void {
    const r = Math.max(1, Math.min(5, Math.round(radius)));
    const thresh = Math.max(1, Math.min(100, Math.round(threshold)));
    const w = imageData.width;
    const h = imageData.height;
    const src = new Uint8ClampedArray(imageData.data);
    const dst = imageData.data;

    const winSize = (2 * r + 1) * (2 * r + 1);
    const rList = new Uint8Array(winSize);
    const gList = new Uint8Array(winSize);
    const bList = new Uint8Array(winSize);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const centerIdx = (y * w + x) * 4;
        const cr = src[centerIdx];
        const cg = src[centerIdx + 1];
        const cb = src[centerIdx + 2];

        let count = 0;
        const yMin = Math.max(0, y - r);
        const yMax = Math.min(h - 1, y + r);
        const xMin = Math.max(0, x - r);
        const xMax = Math.min(w - 1, x + r);

        for (let ny = yMin; ny <= yMax; ny++) {
          for (let nx = xMin; nx <= xMax; nx++) {
            const idx = (ny * w + nx) * 4;
            rList[count] = src[idx];
            gList[count] = src[idx + 1];
            bList[count] = src[idx + 2];
            count++;
          }
        }

        const subR = rList.subarray(0, count).slice().sort();
        const subG = gList.subarray(0, count).slice().sort();
        const subB = bList.subarray(0, count).slice().sort();
        const mid = Math.floor(count / 2);

        const medR = subR[mid];
        const medG = subG[mid];
        const medB = subB[mid];

        // Only replace if center differs from median by more than threshold
        if (Math.abs(cr - medR) > thresh) dst[centerIdx] = medR;
        if (Math.abs(cg - medG) > thresh) dst[centerIdx + 1] = medG;
        if (Math.abs(cb - medB) > thresh) dst[centerIdx + 2] = medB;
      }
    }
  }

  /**
   * Film Grain: Authentic luminance-scaled analog grain simulation.
   */
  public static applyFilmGrain(imageData: ImageData, amount: number = 20): void {
    const amt = Math.max(1, Math.min(100, Math.round(amount)));
    const data = imageData.data;
    const len = data.length;

    for (let i = 0; i < len; i += 4) {
      if (data[i + 3] === 0) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

      // Real photographic grain is strongest in midtones and softer in extreme whites/blacks
      const midtoneScale = 1 - Math.abs(lum - 0.5) * 1.5;
      const noise = (Math.random() - 0.5) * amt * Math.max(0.2, midtoneScale);

      data[i] = Math.max(0, Math.min(255, Math.round(r + noise)));
      data[i + 1] = Math.max(0, Math.min(255, Math.round(g + noise)));
      data[i + 2] = Math.max(0, Math.min(255, Math.round(b + noise)));
    }
  }

  /**
   * Glow: Bloom effect that bleeds luminous highlights smoothly.
   */
  public static applyGlow(
    imageData: ImageData,
    radius: number = 8,
    intensity: number = 0.5,
    threshold: number = 160
  ): void {
    const w = imageData.width;
    const h = imageData.height;
    const d = imageData.data;

    // Create highlight mask buffer
    const hlBuf = new Uint8ClampedArray(d.length);
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      if (lum > threshold) {
        const factor = (lum - threshold) / (255 - threshold);
        hlBuf[i] = Math.round(d[i] * factor);
        hlBuf[i + 1] = Math.round(d[i + 1] * factor);
        hlBuf[i + 2] = Math.round(d[i + 2] * factor);
        hlBuf[i + 3] = d[i + 3];
      }
    }

    const hlImg = { width: w, height: h, data: hlBuf } as ImageData;
    this.applyBoxBlur(hlImg, Math.max(1, Math.min(30, radius)));

    // Screen blend highlights onto original
    const k = Math.max(0, Math.min(1.5, intensity));
    for (let i = 0; i < d.length; i += 4) {
      const hr = (hlBuf[i] / 255) * k;
      const hg = (hlBuf[i + 1] / 255) * k;
      const hb = (hlBuf[i + 2] / 255) * k;

      d[i] = Math.min(255, Math.round((1 - (1 - d[i] / 255) * (1 - hr)) * 255));
      d[i + 1] = Math.min(255, Math.round((1 - (1 - d[i + 1] / 255) * (1 - hg)) * 255));
      d[i + 2] = Math.min(255, Math.round((1 - (1 - d[i + 2] / 255) * (1 - hb)) * 255));
    }
  }

  /**
   * Chromatic Aberration: Lateral color fringing offsetting R and B color channels.
   */
  public static applyChromaticAberration(imageData: ImageData, shiftX: number = 4, shiftY: number = 0): void {
    const sx = Math.round(shiftX);
    const sy = Math.round(shiftY);
    if (sx === 0 && sy === 0) return;

    const w = imageData.width;
    const h = imageData.height;
    const src = new Uint8ClampedArray(imageData.data);
    const dst = imageData.data;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const outIdx = (y * w + x) * 4;

        // Red shifts +sx, +sy
        const rx = Math.max(0, Math.min(w - 1, x + sx));
        const ry = Math.max(0, Math.min(h - 1, y + sy));
        const rIdx = (ry * w + rx) * 4;

        // Blue shifts -sx, -sy
        const bx = Math.max(0, Math.min(w - 1, x - sx));
        const by = Math.max(0, Math.min(h - 1, y - sy));
        const bIdx = (by * w + bx) * 4;

        dst[outIdx] = src[rIdx];         // R shifted
        dst[outIdx + 1] = src[outIdx + 1]; // G unchanged
        dst[outIdx + 2] = src[bIdx + 2]; // B shifted opposite
      }
    }
  }

  /**
   * Lens Distortion: Barrel / Pincushion radial lens curvature.
   */
  public static applyLensDistortion(imageData: ImageData, amount: number = 20): void {
    if (amount === 0) return;
    const k = (amount / 100) * 0.4;
    const w = imageData.width;
    const h = imageData.height;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.hypot(cx, cy);
    const src = new Uint8ClampedArray(imageData.data);
    const dst = imageData.data;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const dx = (x - cx) / maxR;
        const dy = (y - cy) / maxR;
        const r = Math.hypot(dx, dy);

        // Brown-Conrady model
        const factor = 1 + k * r * r;
        const srcX = Math.round(cx + dx * factor * maxR);
        const srcY = Math.round(cy + dy * factor * maxR);

        const outIdx = (y * w + x) * 4;
        if (srcX >= 0 && srcX < w && srcY >= 0 && srcY < h) {
          const sIdx = (srcY * w + srcX) * 4;
          dst[outIdx] = src[sIdx];
          dst[outIdx + 1] = src[sIdx + 1];
          dst[outIdx + 2] = src[sIdx + 2];
          dst[outIdx + 3] = src[sIdx + 3];
        } else {
          dst[outIdx + 3] = 0; // Transparent outside bounds
        }
      }
    }
  }

  /**
   * Unsharp Mask: Classic professional sharpening with radius, amount, and threshold.
   */
  public static applyUnsharpMask(
    imageData: ImageData,
    radius: number = 2,
    amount: number = 100,
    threshold: number = 0
  ): void {
    const w = imageData.width;
    const h = imageData.height;
    const src = new Uint8ClampedArray(imageData.data);
    const dst = imageData.data;

    // Create blurred copy
    const blurred = { width: w, height: h, data: new Uint8ClampedArray(src) } as ImageData;
    this.applyBoxBlur(blurred, Math.max(1, Math.min(20, Math.round(radius))));
    const bData = blurred.data;

    const factor = amount / 100;
    const thresh = Math.max(0, Math.round(threshold));

    for (let i = 0; i < dst.length; i += 4) {
      if (dst[i + 3] === 0) continue;

      const diffR = src[i] - bData[i];
      const diffG = src[i + 1] - bData[i + 1];
      const diffB = src[i + 2] - bData[i + 2];

      if (Math.abs(diffR) >= thresh) {
        dst[i] = Math.max(0, Math.min(255, Math.round(src[i] + diffR * factor)));
      }
      if (Math.abs(diffG) >= thresh) {
        dst[i + 1] = Math.max(0, Math.min(255, Math.round(src[i + 1] + diffG * factor)));
      }
      if (Math.abs(diffB) >= thresh) {
        dst[i + 2] = Math.max(0, Math.min(255, Math.round(src[i + 2] + diffB * factor)));
      }
    }
  }
}
