export interface RefineParams {
  smooth: number;     // 0 - 100
  feather: number;    // 0 - 50 px
  contrast: number;   // 0 - 100 %
  shiftEdge: number;  // -100 to 100 %
  decontaminate?: boolean;
  decontaminateAmount?: number; // 0 - 100 %
}

function cloneMask(mask: Uint8Array): Uint8Array {
  const copy = new Uint8Array(mask.length);
  copy.set(mask);
  return copy;
}

export class RefineEdge {
  /**
   * Smooths the mask boundary using a 2-pass separable box average.
   */
  public static smoothMask(
    mask: Uint8Array,
    width: number,
    height: number,
    radius: number
  ): Uint8Array {
    if (radius <= 0) return cloneMask(mask);
    const r = Math.min(15, Math.max(1, Math.round(radius)));
    const out = new Uint8Array(mask.length);
    const temp = new Float32Array(mask.length);

    // Horizontal pass
    for (let y = 0; y < height; y++) {
      const rowOffset = y * width;
      for (let x = 0; x < width; x++) {
        let sum = 0;
        let count = 0;
        const xMin = Math.max(0, x - r);
        const xMax = Math.min(width - 1, x + r);
        for (let kx = xMin; kx <= xMax; kx++) {
          sum += mask[rowOffset + kx];
          count++;
        }
        temp[rowOffset + x] = sum / count;
      }
    }

    // Vertical pass
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        let sum = 0;
        let count = 0;
        const yMin = Math.max(0, y - r);
        const yMax = Math.min(height - 1, y + r);
        for (let ky = yMin; ky <= yMax; ky++) {
          sum += temp[ky * width + x];
          count++;
        }
        out[y * width + x] = Math.round(sum / count);
      }
    }

    return out;
  }

  /**
   * Applies Gaussian-like feathering to mask edges using a multi-pass box blur.
   */
  public static featherMask(
    mask: Uint8Array,
    width: number,
    height: number,
    radius: number
  ): Uint8Array {
    if (radius <= 0) return cloneMask(mask);
    let current = cloneMask(mask);
    const r = Math.min(30, Math.max(1, Math.round(radius)));

    // 2-pass box blur closely approximates Gaussian blur
    for (let p = 0; p < 2; p++) {
      current = this.smoothMask(current, width, height, r);
    }
    return current;
  }

  /**
   * Steepens the edge gradient to make soft selections sharper and crisper.
   */
  public static contrastMask(mask: Uint8Array, contrastPercent: number): Uint8Array {
    if (contrastPercent <= 0) return cloneMask(mask);
    const factor = 1 + (contrastPercent / 100) * 4; // up to 5x steepness
    const out = new Uint8Array(mask.length);

    for (let i = 0; i < mask.length; i++) {
      const v = mask[i];
      if (v === 0 || v === 255) {
        out[i] = v;
      } else {
        const centered = (v - 128) * factor + 128;
        out[i] = Math.max(0, Math.min(255, Math.round(centered)));
      }
    }
    return out;
  }

  /**
   * Expands (positive) or contracts (negative) the mask edge morphologically.
   */
  public static shiftEdgeMask(
    mask: Uint8Array,
    width: number,
    height: number,
    shiftPercent: number
  ): Uint8Array {
    if (shiftPercent === 0) return cloneMask(mask);

    const maxRadius = 15;
    const r = Math.max(1, Math.min(maxRadius, Math.round((Math.abs(shiftPercent) / 100) * maxRadius)));
    const out = new Uint8Array(mask.length);
    const isDilate = shiftPercent > 0;

    for (let y = 0; y < height; y++) {
      const yMin = Math.max(0, y - r);
      const yMax = Math.min(height - 1, y + r);
      const rowOffset = y * width;

      for (let x = 0; x < width; x++) {
        const xMin = Math.max(0, x - r);
        const xMax = Math.min(width - 1, x + r);
        let bestVal = mask[rowOffset + x];

        for (let ky = yMin; ky <= yMax; ky++) {
          const dy = ky - y;
          const kRow = ky * width;
          for (let kx = xMin; kx <= xMax; kx++) {
            const dx = kx - x;
            if (dx * dx + dy * dy <= r * r) {
              const val = mask[kRow + kx];
              if (isDilate) {
                if (val > bestVal) bestVal = val;
              } else {
                if (val < bestVal) bestVal = val;
              }
            }
          }
        }
        out[rowOffset + x] = bestVal;
      }
    }

    return out;
  }

  /**
   * Decontaminates fringe colors on semi-transparent edge pixels by sampling
   * interior opaque pixel colors and pushing them outward to replace halo pixels.
   */
  public static decontaminateColors(
    imageData: ImageData,
    mask: Uint8Array,
    amountPercent: number
  ): ImageData {
    const factor = Math.max(0, Math.min(1, amountPercent / 100));
    if (factor <= 0) return imageData;

    const w = imageData.width;
    const h = imageData.height;
    const data = imageData.data;
    const searchRadius = 4;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        const alpha = mask[idx];

        // Only semi-transparent boundary pixels need color decontamination
        if (alpha > 10 && alpha < 240) {
          let sumR = 0;
          let sumG = 0;
          let sumB = 0;
          let opaqueCount = 0;

          const yMin = Math.max(0, y - searchRadius);
          const yMax = Math.min(h - 1, y + searchRadius);
          const xMin = Math.max(0, x - searchRadius);
          const xMax = Math.min(w - 1, x + searchRadius);

          for (let ky = yMin; ky <= yMax; ky++) {
            const kRow = ky * w;
            for (let kx = xMin; kx <= xMax; kx++) {
              const nIdx = kRow + kx;
              if (mask[nIdx] >= 240) {
                const pIdx = nIdx * 4;
                sumR += data[pIdx];
                sumG += data[pIdx + 1];
                sumB += data[pIdx + 2];
                opaqueCount++;
              }
            }
          }

          if (opaqueCount > 0) {
            const targetR = sumR / opaqueCount;
            const targetG = sumG / opaqueCount;
            const targetB = sumB / opaqueCount;

            const pIdx = idx * 4;
            data[pIdx] = Math.round(data[pIdx] * (1 - factor) + targetR * factor);
            data[pIdx + 1] = Math.round(data[pIdx + 1] * (1 - factor) + targetG * factor);
            data[pIdx + 2] = Math.round(data[pIdx + 2] * (1 - factor) + targetB * factor);
          }
        }
      }
    }

    return imageData;
  }

  /**
   * Refines a selection mask through the full pipeline:
   * Smooth -> Shift Edge -> Feather -> Contrast.
   */
  public static refineSelectionMask(
    mask: Uint8Array,
    width: number,
    height: number,
    params: RefineParams
  ): Uint8Array {
    let result = cloneMask(mask);

    if (params.smooth > 0) {
      result = this.smoothMask(result, width, height, (params.smooth / 100) * 8);
    }

    if (params.shiftEdge !== 0) {
      result = this.shiftEdgeMask(result, width, height, params.shiftEdge);
    }

    if (params.feather > 0) {
      result = this.featherMask(result, width, height, params.feather);
    }

    if (params.contrast > 0) {
      result = this.contrastMask(result, params.contrast);
    }

    return result;
  }
}
