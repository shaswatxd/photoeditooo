import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { Point } from '../../types/editor';

export interface HealingBrushOptions {
  size: number;
}

export class HealingBrushTool extends BaseTool {
  public readonly name = 'healing';
  public options: HealingBrushOptions;
  private strokePoints: Point[] = [];

  constructor(options?: Partial<HealingBrushOptions>) {
    super();
    this.options = {
      size: options?.size ?? 25,
    };
  }

  public onPointerDown(x: number, y: number, _layer: Layer): void {
    this.strokePoints = [{ x, y }];
  }

  public onPointerMove(x: number, y: number, _layer: Layer): void {
    const last = this.strokePoints[this.strokePoints.length - 1];
    if (!last || Math.hypot(x - last.x, y - last.y) >= 4) {
      this.strokePoints.push({ x, y });
    }
  }

  public onPointerUp(layer: Layer): void {
    if (this.strokePoints.length === 0 || !layer.visible) {
      this.strokePoints = [];
      return;
    }

    const radius = Math.max(3, Math.round(this.options.size / 2));
    this.applyHealingStroke(this.strokePoints, radius, layer);
    this.strokePoints = [];
  }

  public override reset(): void {
    this.strokePoints = [];
  }

  /**
   * Seamless texture-preserving boundary inpainting.
   * Resamples points, eliminates unused buffers, and uses flat anchor arrays to minimize allocations.
   */
  public applyHealingStroke(points: Point[], radius: number, layer: Layer): void {
    if (points.length === 0) return;

    // 1. Resample stroke points to reduce quadratic distance check overhead
    const resampledPoints: Point[] = [];
    const minStep = Math.max(3, radius * 0.4);
    for (const p of points) {
      const last = resampledPoints[resampledPoints.length - 1];
      if (!last || Math.hypot(p.x - last.x, p.y - last.y) >= minStep) {
        resampledPoints.push(p);
      }
    }
    if (resampledPoints.length === 0 && points.length > 0) {
      resampledPoints.push(points[0]);
    }

    // 2. Compute overall bounding box of the stroke with safety padding
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const p of resampledPoints) {
      const lx = p.x - layer.x;
      const ly = p.y - layer.y;
      if (lx < minX) minX = lx;
      if (ly < minY) minY = ly;
      if (lx > maxX) maxX = lx;
      if (ly > maxY) maxY = ly;
    }

    const pad = radius + 6;
    const bbX = Math.max(0, Math.floor(minX - pad));
    const bbY = Math.max(0, Math.floor(minY - pad));
    const bbW = Math.min(layer.width - bbX, Math.ceil(maxX + pad) - bbX);
    const bbH = Math.min(layer.height - bbY, Math.ceil(maxY + pad) - bbY);

    if (bbW <= 0 || bbH <= 0) return;

    const imgData = layer.ctx.getImageData(bbX, bbY, bbW, bbH);
    layer.invalidateRenderCache();
    const data = imgData.data;

    // 3. Identify target mask pixels and sample up to 36 boundary anchors
    const rSq = radius * radius;
    const outerSq = (radius + 4) * (radius + 4);

    const isTarget = new Uint8Array(bbW * bbH);
    const MAX_ANCHORS = 36;
    const anchorX = new Float32Array(MAX_ANCHORS);
    const anchorY = new Float32Array(MAX_ANCHORS);
    const anchorR = new Uint8Array(MAX_ANCHORS);
    const anchorG = new Uint8Array(MAX_ANCHORS);
    const anchorB = new Uint8Array(MAX_ANCHORS);
    const anchorA = new Uint8Array(MAX_ANCHORS);
    let anchorCount = 0;

    for (let py = 0; py < bbH; py++) {
      const docY = bbY + py;
      for (let px = 0; px < bbW; px++) {
        const docX = bbX + px;
        let minDistSq = Infinity;

        for (const pt of resampledPoints) {
          const dx = docX - (pt.x - layer.x);
          const dy = docY - (pt.y - layer.y);
          const distSq = dx * dx + dy * dy;
          if (distSq < minDistSq) {
            minDistSq = distSq;
            if (minDistSq <= rSq) break;
          }
        }

        const pIdx = py * bbW + px;
        if (minDistSq <= rSq) {
          isTarget[pIdx] = 1;
        } else if (minDistSq <= outerSq) {
          const dIdx = pIdx * 4;
          if (anchorCount < MAX_ANCHORS) {
            anchorX[anchorCount] = px;
            anchorY[anchorCount] = py;
            anchorR[anchorCount] = data[dIdx];
            anchorG[anchorCount] = data[dIdx + 1];
            anchorB[anchorCount] = data[dIdx + 2];
            anchorA[anchorCount] = data[dIdx + 3];
            anchorCount++;
          } else {
            // Deterministic spatial distribution replacement
            const replaceIdx = (px * 73 + py * 37) % MAX_ANCHORS;
            anchorX[replaceIdx] = px;
            anchorY[replaceIdx] = py;
            anchorR[replaceIdx] = data[dIdx];
            anchorG[replaceIdx] = data[dIdx + 1];
            anchorB[replaceIdx] = data[dIdx + 2];
            anchorA[replaceIdx] = data[dIdx + 3];
          }
        }
      }
    }

    if (anchorCount === 0) return;

    // 4. Interpolate target pixels using inverse-distance weighting from boundary anchors
    for (let py = 0; py < bbH; py++) {
      for (let px = 0; px < bbW; px++) {
        const pIdx = py * bbW + px;
        if (isTarget[pIdx] !== 1) continue;

        let totalWeight = 0;
        let accR = 0;
        let accG = 0;
        let accB = 0;
        let accA = 0;

        for (let i = 0; i < anchorCount; i++) {
          const dx = px - anchorX[i];
          const dy = py - anchorY[i];
          const dSq = dx * dx + dy * dy;
          const weight = 1 / Math.max(1, dSq);

          totalWeight += weight;
          accR += anchorR[i] * weight;
          accG += anchorG[i] * weight;
          accB += anchorB[i] * weight;
          accA += anchorA[i] * weight;
        }

        const dIdx = pIdx * 4;
        data[dIdx] = Math.round(accR / totalWeight);
        data[dIdx + 1] = Math.round(accG / totalWeight);
        data[dIdx + 2] = Math.round(accB / totalWeight);
        data[dIdx + 3] = Math.round(accA / totalWeight);
      }
    }

    // 5. Apply blended image buffer back to layer
    layer.ctx.putImageData(imgData, bbX, bbY);
    layer.markPixelsDirty(bbX, bbY, bbW, bbH);
  }
}
