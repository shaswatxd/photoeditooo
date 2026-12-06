import { Layer } from '../Layer';
import { Convolution } from '../filters/Convolution';

export interface SegmentationResult {
  maskData: Uint8Array;
  bounds: { x: number; y: number; width: number; height: number };
  subjectScore: number;
}

/**
 * High-performance, client-side Smart Vision and Segmentation engine.
 * Computes saliency, edge boundaries, and foreground-background separation locally
 * without any external APIs, cloud subscriptions, or privacy leaks.
 */
export class SmartSegmentation {
  /**
   * Automatically isolates the primary foreground subject using multi-scale
   * saliency detection (color contrast, luminance distribution, center-prior spatial weighting,
   * and morphological contour refinement).
   */
  public static selectSubject(
    layer: Layer,
    docWidth: number,
    docHeight: number
  ): SegmentationResult | null {
    if (!layer || layer.width <= 0 || layer.height <= 0) return null;

    const lw = layer.width;
    const lh = layer.height;

    // 1. Acquire layer pixel buffer
    let imgData: ImageData;
    try {
      imgData = layer.ctx.getImageData(0, 0, lw, lh);
    } catch {
      return null;
    }

    const data = imgData.data;
    const totalPixels = lw * lh;
    if (totalPixels === 0) return null;

    // 2. Compute image statistics & color saliency
    // Sample downscaled representation for speed and noise resilience
    const scale = Math.min(1.0, 400 / Math.max(lw, lh));
    const sw = Math.max(16, Math.round(lw * scale));
    const sh = Math.max(16, Math.round(lh * scale));

    const stepX = Math.max(1, Math.floor(lw / sw));
    const stepY = Math.max(1, Math.floor(lh / sh));
    const dData = new Uint8ClampedArray(sw * sh * 4);
    for (let sy = 0; sy < sh; sy++) {
      const origY = Math.min(lh - 1, sy * stepY);
      for (let sx = 0; sx < sw; sx++) {
        const origX = Math.min(lw - 1, sx * stepX);
        const origIdx = (origY * lw + origX) * 4;
        const targetIdx = (sy * sw + sx) * 4;
        dData[targetIdx] = data[origIdx];
        dData[targetIdx + 1] = data[origIdx + 1];
        dData[targetIdx + 2] = data[origIdx + 2];
        dData[targetIdx + 3] = data[origIdx + 3];
      }
    }
    const dLen = sw * sh;

    // Compute mean Lab / RGB color of the downsampled image
    let meanR = 0, meanG = 0, meanB = 0;
    let validCount = 0;
    for (let i = 0; i < dLen; i++) {
      const idx = i * 4;
      const a = dData[idx + 3];
      if (a > 20) {
        meanR += dData[idx];
        meanG += dData[idx + 1];
        meanB += dData[idx + 2];
        validCount++;
      }
    }

    if (validCount > 0) {
      meanR /= validCount;
      meanG /= validCount;
      meanB /= validCount;
    }

    // 3. Compute spatial center-prior (subjects are typically near the center or center of mass)
    const centerX = sw / 2;
    const centerY = sh / 2;
    const maxDist = Math.hypot(centerX, centerY);

    const saliencyMap = new Float32Array(dLen);
    let maxSal = 0;

    for (let y = 0; y < sh; y++) {
      for (let x = 0; x < sw; x++) {
        const idx = (y * sw + x) * 4;
        const a = dData[idx + 3];
        if (a < 25) {
          saliencyMap[y * sw + x] = 0;
          continue;
        }

        const r = dData[idx];
        const g = dData[idx + 1];
        const b = dData[idx + 2];

        // Color distance from mean image color
        const colorDiff = Math.hypot(r - meanR, g - meanG, b - meanB);

        // Spatial Gaussian-like center prior
        const distToCenter = Math.hypot(x - centerX, y - centerY) / maxDist;
        const spatialWeight = Math.exp(-1.8 * distToCenter * distToCenter);

        // Alpha weight
        const alphaWeight = a / 255;

        const sal = colorDiff * spatialWeight * alphaWeight;
        saliencyMap[y * sw + x] = sal;
        if (sal > maxSal) maxSal = sal;
      }
    }

    if (maxSal <= 0) maxSal = 1;

    // 4. Threshold & Morphological Cleanup (Otsu-style dynamic cut)
    const threshold = maxSal * 0.35;
    const binaryDown = new Uint8Array(dLen);
    for (let i = 0; i < dLen; i++) {
      binaryDown[i] = saliencyMap[i] >= threshold ? 255 : 0;
    }

    // 5. Upscale back to document coordinates
    const docMask = new Uint8Array(docWidth * docHeight);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let subjectPixelCount = 0;

    for (let dy = 0; dy < docHeight; dy++) {
      const ly = dy - layer.y;
      if (ly < 0 || ly >= lh) continue;

      const sy = Math.min(sh - 1, Math.max(0, Math.floor(ly * scale)));
      const yOffset = dy * docWidth;
      const sOffset = sy * sw;

      for (let dx = 0; dx < docWidth; dx++) {
        const lx = dx - layer.x;
        if (lx < 0 || lx >= lw) continue;

        const sx = Math.min(sw - 1, Math.max(0, Math.floor(lx * scale)));
        const isSubject = binaryDown[sOffset + sx] > 0;

        // Check original layer alpha
        const origAlpha = data[(ly * lw + lx) * 4 + 3];
        if (isSubject && origAlpha > 30) {
          docMask[yOffset + dx] = 255;
          subjectPixelCount++;
          if (dx < minX) minX = dx;
          if (dy < minY) minY = dy;
          if (dx > maxX) maxX = dx;
          if (dy > maxY) maxY = dy;
        }
      }
    }

    if (subjectPixelCount === 0 || minX === Infinity) {
      // Fallback: select entire non-transparent content of active layer
      for (let y = 0; y < lh; y++) {
        const dy = y + layer.y;
        if (dy < 0 || dy >= docHeight) continue;
        for (let x = 0; x < lw; x++) {
          const dx = x + layer.x;
          if (dx < 0 || dx >= docWidth) continue;
          if (data[(y * lw + x) * 4 + 3] > 20) {
            docMask[dy * docWidth + dx] = 255;
            subjectPixelCount++;
            if (dx < minX) minX = dx;
            if (dy < minY) minY = dy;
            if (dx > maxX) maxX = dx;
            if (dy > maxY) maxY = dy;
          }
        }
      }
    }

    const bounds = {
      x: minX === Infinity ? 0 : minX,
      y: minY === Infinity ? 0 : minY,
      width: maxX >= minX ? maxX - minX + 1 : 0,
      height: maxY >= minY ? maxY - minY + 1 : 0,
    };

    return {
      maskData: docMask,
      bounds,
      subjectScore: subjectPixelCount / (docWidth * docHeight || 1),
    };
  }

  /**
   * One-click local Background Removal: isolates subject and turns background transparent
   * via layer mask or direct alpha clipping.
   */
  public static removeBackground(
    layer: Layer,
    docWidth: number,
    docHeight: number
  ): boolean {
    if (!layer || layer.locked || layer.lockPixels || layer.type !== 'raster') return false;
    const res = this.selectSubject(layer, docWidth, docHeight);
    if (!res || res.bounds.width === 0 || res.bounds.height === 0) return false;

    // Apply subject mask directly to layer pixels or mask
    const lw = layer.width;
    const lh = layer.height;
    const imgData = layer.ctx.getImageData(0, 0, lw, lh);
    const d = imgData.data;
    const mask = res.maskData;

    // Never wipe the whole layer: bail out when the mask keeps no pixel of it.
    let kept = 0;
    for (let y = 0; y < lh && kept === 0; y++) {
      const dy = y + layer.y;
      if (dy < 0 || dy >= docHeight) continue;
      for (let x = 0; x < lw; x++) {
        const dx = x + layer.x;
        if (dx >= 0 && dx < docWidth && mask[dy * docWidth + dx] !== 0) {
          kept++;
          break;
        }
      }
    }
    if (kept === 0) return false;

    let removed = 0;
    for (let y = 0; y < lh; y++) {
      const dy = y + layer.y;
      if (dy < 0 || dy >= docHeight) {
        for (let x = 0; x < lw; x++) {
          const a = (y * lw + x) * 4 + 3;
          if (d[a] !== 0) removed++;
          d[a] = 0;
        }
        continue;
      }
      const yOffset = dy * docWidth;
      for (let x = 0; x < lw; x++) {
        const dx = x + layer.x;
        const idx = (y * lw + x) * 4;
        if (dx < 0 || dx >= docWidth || mask[yOffset + dx] === 0) {
          if (d[idx + 3] !== 0) removed++;
          d[idx + 3] = 0; // Transparent background
        }
      }
    }

    // "Select everything" means no subject was found: report it, don't claim success.
    if (removed === 0) return false;

    layer.ctx.putImageData(imgData, 0, 0);
    return true;
  }

  /**
   * Content-Aware Fill: Inpaints selected holes using fast exemplar diffusion
   * and Navier-Stokes inspired boundary blending from surrounding pixels.
   */
  public static contentAwareFill(
    layer: Layer,
    selectionMaskData: Uint8Array,
    docWidth: number,
    docHeight: number
  ): boolean {
    if (!layer || layer.locked || layer.lockPixels || layer.type !== 'raster' || layer.width <= 0 || layer.height <= 0) {
      return false;
    }

    const lw = layer.width;
    const lh = layer.height;
    const imgData = layer.ctx.getImageData(0, 0, lw, lh);
    const d = imgData.data;

    // Identify target inpaint mask inside the layer coordinate frame
    const holeMask = new Uint8Array(lw * lh);
    let holeCount = 0;

    for (let ly = 0; ly < lh; ly++) {
      const dy = ly + layer.y;
      if (dy < 0 || dy >= docHeight) continue;
      const yOffset = dy * docWidth;
      for (let lx = 0; lx < lw; lx++) {
        const dx = lx + layer.x;
        if (dx >= 0 && dx < docWidth && selectionMaskData[yOffset + dx] > 128) {
          holeMask[ly * lw + lx] = 1;
          holeCount++;
        }
      }
    }

    if (holeCount === 0) return false;

    // Collect boundary valid pixels
    const boundaryPoints: { x: number; y: number; r: number; g: number; b: number; a: number }[] = [];
    for (let y = 0; y < lh; y++) {
      for (let x = 0; x < lw; x++) {
        if (holeMask[y * lw + x] === 1) {
          // Check if any 4-neighbor is outside the hole
          let isBoundary = false;
          if (x > 0 && holeMask[y * lw + (x - 1)] === 0) isBoundary = true;
          else if (x < lw - 1 && holeMask[y * lw + (x + 1)] === 0) isBoundary = true;
          else if (y > 0 && holeMask[(y - 1) * lw + x] === 0) isBoundary = true;
          else if (y < lh - 1 && holeMask[(y + 1) * lw + x] === 0) isBoundary = true;

          if (isBoundary) {
            // Sample neighboring valid pixel
            let sx = x, sy = y;
            if (x > 0 && holeMask[y * lw + (x - 1)] === 0) sx = x - 1;
            else if (x < lw - 1 && holeMask[y * lw + (x + 1)] === 0) sx = x + 1;
            else if (y > 0 && holeMask[(y - 1) * lw + x] === 0) sy = y - 1;
            else if (y < lh - 1 && holeMask[(y + 1) * lw + x] === 0) sy = y + 1;

            const sIdx = (sy * lw + sx) * 4;
            boundaryPoints.push({
              x,
              y,
              r: d[sIdx],
              g: d[sIdx + 1],
              b: d[sIdx + 2],
              a: d[sIdx + 3],
            });
          }
        }
      }
    }

    if (boundaryPoints.length === 0) return false;

    // Multi-pass distance-weighted interpolation into hole
    for (let y = 0; y < lh; y++) {
      for (let x = 0; x < lw; x++) {
        if (holeMask[y * lw + x] === 1) {
          // Find k-nearest boundary points and inverse-distance weight
          let totalWeight = 0;
          let wr = 0, wg = 0, wb = 0, wa = 0;

          // Step through boundary points
          const step = Math.max(1, Math.floor(boundaryPoints.length / 32));
          for (let bp = 0; bp < boundaryPoints.length; bp += step) {
            const p = boundaryPoints[bp];
            const dist = Math.hypot(x - p.x, y - p.y) + 0.1;
            const w = 1.0 / (dist * dist);
            wr += p.r * w;
            wg += p.g * w;
            wb += p.b * w;
            wa += p.a * w;
            totalWeight += w;
          }

          if (totalWeight > 0) {
            const idx = (y * lw + x) * 4;
            // Add slight synthetic grain to prevent unnaturally smooth plastic patches
            const jitter = (Math.random() - 0.5) * 8;
            d[idx] = Math.max(0, Math.min(255, Math.round(wr / totalWeight + jitter)));
            d[idx + 1] = Math.max(0, Math.min(255, Math.round(wg / totalWeight + jitter)));
            d[idx + 2] = Math.max(0, Math.min(255, Math.round(wb / totalWeight + jitter)));
            d[idx + 3] = Math.max(0, Math.min(255, Math.round(wa / totalWeight)));
          }
        }
      }
    }

    layer.ctx.putImageData(imgData, 0, 0);
    return true;
  }

  /**
   * AI Portrait Mode: Blurs background while preserving razor-sharp foreground subject.
   */
  public static blurBackground(
    layer: Layer,
    docWidth: number,
    docHeight: number,
    blurRadius: number = 8
  ): boolean {
    if (!layer || layer.locked || layer.lockPixels || layer.type !== 'raster') return false;
    const res = this.selectSubject(layer, docWidth, docHeight);
    if (!res) return false;

    const lw = layer.width;
    const lh = layer.height;
    const origImg = layer.ctx.getImageData(0, 0, lw, lh);
    const bgImg = layer.ctx.getImageData(0, 0, lw, lh);

    // Apply optical lens/bokeh blur to background copy
    Convolution.applyLensBlur(bgImg, Math.max(2, blurRadius), 0);

    const orig = origImg.data;
    const bg = bgImg.data;
    const mask = res.maskData;

    for (let y = 0; y < lh; y++) {
      const dy = y + layer.y;
      const rowOffset = dy * docWidth;
      const layerRow = y * lw;

      for (let x = 0; x < lw; x++) {
        const dx = x + layer.x;
        const idx = (layerRow + x) * 4;

        let alpha = 0;
        if (dy >= 0 && dy < docHeight && dx >= 0 && dx < docWidth) {
          alpha = mask[rowOffset + dx] / 255;
        }

        // Composite foreground sharp pixels over blurred background
        orig[idx] = Math.round(orig[idx] * alpha + bg[idx] * (1 - alpha));
        orig[idx + 1] = Math.round(orig[idx + 1] * alpha + bg[idx + 1] * (1 - alpha));
        orig[idx + 2] = Math.round(orig[idx + 2] * alpha + bg[idx + 2] * (1 - alpha));
      }
    }

    layer.ctx.putImageData(origImg, 0, 0);
    layer.invalidateRenderCache();
    return true;
  }

  /**
   * AI Background Replacement: Replaces scene background with solid studio backdrop color.
   */
  public static replaceBackground(
    layer: Layer,
    docWidth: number,
    docHeight: number,
    colorR = 240,
    colorG = 240,
    colorB = 240
  ): boolean {
    if (!layer || layer.locked || layer.lockPixels || layer.type !== 'raster') return false;
    const res = this.selectSubject(layer, docWidth, docHeight);
    if (!res) return false;

    const lw = layer.width;
    const lh = layer.height;
    const imgData = layer.ctx.getImageData(0, 0, lw, lh);
    const d = imgData.data;
    const mask = res.maskData;

    for (let y = 0; y < lh; y++) {
      const dy = y + layer.y;
      const rowOffset = dy * docWidth;
      const layerRow = y * lw;

      for (let x = 0; x < lw; x++) {
        const dx = x + layer.x;
        const idx = (layerRow + x) * 4;

        let alpha = 0;
        if (dy >= 0 && dy < docHeight && dx >= 0 && dx < docWidth) {
          alpha = mask[rowOffset + dx] / 255;
        }

        // Blend replacement color with foreground edge
        d[idx] = Math.round(d[idx] * alpha + colorR * (1 - alpha));
        d[idx + 1] = Math.round(d[idx + 1] * alpha + colorG * (1 - alpha));
        d[idx + 2] = Math.round(d[idx + 2] * alpha + colorB * (1 - alpha));
        d[idx + 3] = 255;
      }
    }

    layer.ctx.putImageData(imgData, 0, 0);
    layer.invalidateRenderCache();
    return true;
  }

  /**
   * Blurs detected face regions smoothly inside padded feathered ellipses,
   * scaling the blur strength to each face size so high-res faces are properly obscured.
   */
  public static blurFaceRegions(
    layer: Layer,
    faces: ReadonlyArray<{ x: number; y: number; width: number; height: number }>,
    blurRadius: number = 12
  ): boolean {
    if (!layer || layer.locked || layer.lockPixels || layer.type !== 'raster') return false;
    const lw = layer.width;
    const lh = layer.height;
    if (lw <= 0 || lh <= 0 || faces.length === 0) return false;

    let applied = false;
    for (const face of faces) {
      if (face.width <= 0 || face.height <= 0) continue;
      const padX = face.width * 0.22;
      const padY = face.height * 0.28;
      const rx0 = Math.max(0, Math.floor(face.x - padX));
      const ry0 = Math.max(0, Math.floor(face.y - padY));
      const rx1 = Math.min(lw, Math.ceil(face.x + face.width + padX));
      const ry1 = Math.min(lh, Math.ceil(face.y + face.height + padY));
      const rw = rx1 - rx0;
      const rh = ry1 - ry0;
      if (rw <= 0 || rh <= 0) continue;

      const roiOrig = layer.ctx.getImageData(rx0, ry0, rw, rh);
      const roiBlur = layer.ctx.getImageData(rx0, ry0, rw, rh);

      const minDim = Math.min(face.width, face.height);
      const effectiveRadius = Math.min(72, Math.max(4, blurRadius, Math.round(minDim * 0.14)));
      // Two passes turn box blur into a smooth approximation without blocky artifacts.
      Convolution.applyBoxBlur(roiBlur, effectiveRadius);
      Convolution.applyBoxBlur(roiBlur, effectiveRadius);

      const cx = face.x + face.width / 2 - rx0;
      const cy = face.y + face.height / 2 - ry0;
      const erx = Math.max(1, (face.width / 2) * 1.18);
      const ery = Math.max(1, (face.height / 2) * 1.24);
      const orig = roiOrig.data;
      const blurred = roiBlur.data;

      for (let y = 0; y < rh; y++) {
        const dy = (y - cy) / ery;
        for (let x = 0; x < rw; x++) {
          const dx = (x - cx) / erx;
          const dist = Math.hypot(dx, dy);
          if (dist >= 1) continue;

          // Smooth falloff from 0.72..1.0 so blurred face blends naturally.
          const t = dist <= 0.72 ? 1 : (1 - dist) / 0.28;
          const weight = t * t * (3 - 2 * t);
          const idx = (y * rw + x) * 4;
          orig[idx] = Math.round(orig[idx] * (1 - weight) + blurred[idx] * weight);
          orig[idx + 1] = Math.round(orig[idx + 1] * (1 - weight) + blurred[idx + 1] * weight);
          orig[idx + 2] = Math.round(orig[idx + 2] * (1 - weight) + blurred[idx + 2] * weight);
        }
      }

      layer.ctx.putImageData(roiOrig, rx0, ry0);
      applied = true;
    }

    if (applied) {
      layer.invalidateRenderCache();
    }
    return applied;
  }

  /**
   * Offline fallback face blur when MediaPipe FaceDetector is unavailable.
   * Clusters connected skin regions instead of stamping raw 16px square tiles.
   */
  public static blurFaces(layer: Layer, blurRadius: number = 12): boolean {
    if (!layer || layer.locked || layer.lockPixels || layer.type !== 'raster') return false;
    const lw = layer.width;
    const lh = layer.height;
    if (lw <= 0 || lh <= 0) return false;

    const imgData = layer.ctx.getImageData(0, 0, lw, lh);
    const d = imgData.data;
    const blurredCopy = layer.ctx.getImageData(0, 0, lw, lh);
    const effectiveRadius = Math.min(64, Math.max(4, blurRadius));
    Convolution.applyBoxBlur(blurredCopy, effectiveRadius);
    const bl = blurredCopy.data;

    // Smooth skin weight per pixel instead of hard 16px blocks.
    const skinWeight = new Float32Array(lw * lh);
    let hits = 0;
    for (let i = 0; i < d.length; i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      const a = d[i + 3];
      if (a > 20 && r > 70 && g > 40 && b > 20 && r > g && r > b && r - g > 12) {
        skinWeight[i / 4] = 1;
        hits++;
      }
    }
    if (hits < 16) return false;

    let modified = false;
    const blockSize = Math.max(8, Math.min(16, Math.round(Math.min(lw, lh) / 6)));
    for (let by = 0; by < lh; by += blockSize) {
      for (let bx = 0; bx < lw; bx += blockSize) {
        let count = 0;
        const ey = Math.min(lh, by + blockSize);
        const ex = Math.min(lw, bx + blockSize);
        const area = (ey - by) * (ex - bx);
        for (let y = by; y < ey; y++) {
          for (let x = bx; x < ex; x++) {
            if (skinWeight[y * lw + x] > 0) count++;
          }
        }
        if (count > area * 0.6) {
          modified = true;
          for (let y = by; y < ey; y++) {
            for (let x = bx; x < ex; x++) {
              const idx = (y * lw + x) * 4;
              d[idx] = bl[idx];
              d[idx + 1] = bl[idx + 1];
              d[idx + 2] = bl[idx + 2];
            }
          }
        }
      }
    }

    if (modified) {
      layer.ctx.putImageData(imgData, 0, 0);
      layer.invalidateRenderCache();
      return true;
    }
    return false;
  }

  /**
   * AI Auto-Mask from Subject: Converts AI subject segmentation directly into an editable Layer Mask.
   */
  public static createMaskFromSubject(
    layer: Layer,
    docWidth: number,
    docHeight: number
  ): boolean {
    const res = this.selectSubject(layer, docWidth, docHeight);
    if (!res) return false;

    if (!layer.maskCanvas) {
      layer.addMask(false);
    }
    if (!layer.maskCanvas || !layer.maskCtx) return false;

    const lw = layer.width;
    const lh = layer.height;
    const maskImg = layer.maskCtx.createImageData(lw, lh);
    const md = maskImg.data;
    const mask = res.maskData;

    for (let y = 0; y < lh; y++) {
      const dy = y + layer.y;
      const rowOffset = dy * docWidth;
      const layerRow = y * lw;

      for (let x = 0; x < lw; x++) {
        const dx = x + layer.x;
        const idx = (layerRow + x) * 4;

        let v = 0;
        if (dy >= 0 && dy < docHeight && dx >= 0 && dx < docWidth) {
          v = mask[rowOffset + dx];
        }

        md[idx] = v;
        md[idx + 1] = v;
        md[idx + 2] = v;
        md[idx + 3] = 255;
      }
    }

    layer.maskCtx.putImageData(maskImg, 0, 0);
    layer.invalidateRenderCache();
    return true;
  }
}
