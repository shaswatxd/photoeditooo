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

  /**
   * Seamless texture-preserving boundary inpainting
   */
  public applyHealingStroke(points: Point[], radius: number, layer: Layer): void {
    // 1. Compute overall bounding box of the stroke with safety padding
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const p of points) {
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
    const data = imgData.data;

    // 2. Identify target mask pixels and surrounding boundary pixels
    const rSq = radius * radius;
    const outerSq = (radius + 4) * (radius + 4);

    const isTarget = new Uint8Array(bbW * bbH);
    const isBoundary = new Uint8Array(bbW * bbH);
    const boundaryPoints: { x: number; y: number; r: number; g: number; b: number; a: number }[] = [];

    // Map each pixel to whether it falls within distance of any stroke point
    for (let py = 0; py < bbH; py++) {
      const docY = bbY + py;
      for (let px = 0; px < bbW; px++) {
        const docX = bbX + px;
        let minDistSq = Infinity;

        for (const pt of points) {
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
          isBoundary[pIdx] = 1;
          const dIdx = pIdx * 4;
          boundaryPoints.push({
            x: px,
            y: py,
            r: data[dIdx],
            g: data[dIdx + 1],
            b: data[dIdx + 2],
            a: data[dIdx + 3],
          });
        }
      }
    }

    // Fallback if no boundary sampled
    if (boundaryPoints.length === 0) return;

    // 3. Interpolate target pixels using inverse-distance weighting from boundary
    // Sample a maximum of 32 equidistant boundary anchors for high performance
    const step = Math.max(1, Math.floor(boundaryPoints.length / 32));
    const anchors: typeof boundaryPoints = [];
    for (let i = 0; i < boundaryPoints.length; i += step) {
      anchors.push(boundaryPoints[i]);
    }

    for (let py = 0; py < bbH; py++) {
      for (let px = 0; px < bbW; px++) {
        const pIdx = py * bbW + px;
        if (isTarget[pIdx] !== 1) continue;

        let totalWeight = 0;
        let accR = 0;
        let accG = 0;
        let accB = 0;
        let accA = 0;

        for (let i = 0; i < anchors.length; i++) {
          const a = anchors[i];
          const dx = px - a.x;
          const dy = py - a.y;
          const distSq = dx * dx + dy * dy + 1;
          const weight = 1 / distSq;

          totalWeight += weight;
          accR += a.r * weight;
          accG += a.g * weight;
          accB += a.b * weight;
          accA += a.a * weight;
        }

        if (totalWeight > 0) {
          const dIdx = pIdx * 4;
          data[dIdx] = Math.round(accR / totalWeight);
          data[dIdx + 1] = Math.round(accG / totalWeight);
          data[dIdx + 2] = Math.round(accB / totalWeight);
          data[dIdx + 3] = Math.round(accA / totalWeight);
        }
      }
    }

    layer.ctx.putImageData(imgData, bbX, bbY);
  }
}
