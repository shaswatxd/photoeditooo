import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { createCanvas } from '../../utils/canvasHelper';
import { SelectionMask } from '../SelectionMask';

export interface PatchToolOptions {
  feather: number; // 1 - 20 px
  mode: 'source' | 'destination'; // default 'source'
}

export class PatchTool extends BaseTool {
  public readonly name = 'patch';
  public options: PatchToolOptions;

  public isDragging: boolean = false;
  public startX: number = 0;
  public startY: number = 0;
  public currentX: number = 0;
  public currentY: number = 0;
  public docWidth: number = 0;
  public docHeight: number = 0;

  constructor(options?: Partial<PatchToolOptions>) {
    super();
    this.options = {
      feather: options?.feather ?? 3,
      mode: options?.mode ?? 'source',
    };
  }

  public onPointerDown(x: number, y: number, _layer: Layer, _pressure?: number): void {
    if (!this.selectionMask || !this.selectionMask.hasSelection()) {
      this.isDragging = false;
      return;
    }

    if (this.selectionMask.isInside(x, y)) {
      this.isDragging = true;
      this.startX = x;
      this.startY = y;
      this.currentX = x;
      this.currentY = y;
    } else {
      this.isDragging = false;
    }
  }

  public onPointerMove(x: number, y: number, _layer: Layer, _pressure?: number): void {
    if (!this.isDragging) return;
    this.currentX = x;
    this.currentY = y;
  }

  public onPointerUp(layer: Layer): void {
    if (!this.isDragging || !this.selectionMask || !this.selectionMask.hasSelection() || layer.locked) {
      this.isDragging = false;
      return;
    }

    const deltaX = Math.round(this.currentX - this.startX);
    const deltaY = Math.round(this.currentY - this.startY);
    this.isDragging = false;

    if (deltaX === 0 && deltaY === 0) return;

    const dw = this.docWidth || layer.width;
    const dh = this.docHeight || layer.height;
    this.applySeamlessPatch(layer, this.selectionMask, deltaX, deltaY, dw, dh);
  }

  public startPatch(x: number, y: number, layer: Layer, selection?: SelectionMask): boolean {
    if (selection) this.selectionMask = selection;
    this.onPointerDown(x, y, layer);
    return this.isDragging;
  }

  public commitPatch(layer: Layer, selection: SelectionMask, docWidth: number, docHeight: number): boolean {
    if (!this.isDragging || !selection.hasSelection() || layer.locked) {
      this.isDragging = false;
      return false;
    }

    const deltaX = Math.round(this.currentX - this.startX);
    const deltaY = Math.round(this.currentY - this.startY);
    this.isDragging = false;

    if (deltaX === 0 && deltaY === 0) return false;

    this.applySeamlessPatch(layer, selection, deltaX, deltaY, docWidth, docHeight);
    return true;
  }

  public applySeamlessPatch(
    layer: Layer,
    selection: SelectionMask,
    deltaX: number,
    deltaY: number,
    docWidth: number,
    docHeight: number
  ): void {
    const lctx = layer.ctx;
    const lw = layer.width;
    const lh = layer.height;

    const selMask = selection.getMaskData(docWidth, docHeight);
    const bounds = selection.getBounds();
    if (!bounds) return;

    const srcOffsetX = this.options.mode === 'source' ? deltaX : -deltaX;
    const srcOffsetY = this.options.mode === 'source' ? deltaY : -deltaY;

    const layerImg = lctx.getImageData(0, 0, lw, lh);
    const data = layerImg.data;

    const tempCanvas = createCanvas(lw, lh);
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) return;
    tempCtx.putImageData(layerImg, 0, 0);
    const srcImg = tempCtx.getImageData(0, 0, lw, lh);
    const srcData = srcImg.data;

    const minX = Math.max(0, Math.floor(bounds.x));
    const maxX = Math.min(docWidth - 1, Math.ceil(bounds.x + bounds.width));
    const minY = Math.max(0, Math.floor(bounds.y));
    const maxY = Math.min(docHeight - 1, Math.ceil(bounds.y + bounds.height));
    const bw = maxX - minX + 1;
    const bh = maxY - minY + 1;
    if (bw <= 0 || bh <= 0) return;

    // Seamless blending: on the patch's edge the correction is exactly "destination
    // minus source", and inside it is spread smoothly (a membrane / Laplace solve). Edges
    // then match their surroundings even when the light changes across the patch; a
    // single average shift (the old method) left one side too bright and the other too dark.
    const state = new Uint8Array(bw * bh); // 0 outside, 1 inside (solved), 2 edge (fixed)
    const fR = new Float32Array(bw * bh);
    const fG = new Float32Array(bw * bh);
    const fB = new Float32Array(bw * bh);
    const layerIdx = (gx: number, gy: number) => {
      const lx = Math.round(minX + gx - layer.x);
      const ly = Math.round(minY + gy - layer.y);
      return lx < 0 || ly < 0 || lx >= lw || ly >= lh ? -1 : ly * lw + lx;
    };
    const srcIdx = (gx: number, gy: number) => {
      const i = layerIdx(gx, gy);
      if (i < 0) return -1;
      const lx = (i % lw) + srcOffsetX;
      const ly = Math.floor(i / lw) + srcOffsetY;
      return lx < 0 || ly < 0 || lx >= lw || ly >= lh ? -1 : ly * lw + lx;
    };
    const masked = (gx: number, gy: number) =>
      gx >= 0 && gy >= 0 && gx < bw && gy < bh && selMask[(minY + gy) * docWidth + minX + gx] > 0;

    let sumR = 0, sumG = 0, sumB = 0, edges = 0;
    for (let gy = 0; gy < bh; gy++)
      for (let gx = 0; gx < bw; gx++) {
        if (!masked(gx, gy)) continue;
        const d = layerIdx(gx, gy);
        const sIx = srcIdx(gx, gy);
        if (d < 0 || sIx < 0) continue;
        const g = gy * bw + gx;
        const edge =
          selMask[(minY + gy) * docWidth + minX + gx] < 255 ||
          !masked(gx - 1, gy) || !masked(gx + 1, gy) || !masked(gx, gy - 1) || !masked(gx, gy + 1);
        if (edge) {
          state[g] = 2;
          fR[g] = data[d * 4] - srcData[sIx * 4];
          fG[g] = data[d * 4 + 1] - srcData[sIx * 4 + 1];
          fB[g] = data[d * 4 + 2] - srcData[sIx * 4 + 2];
          sumR += fR[g]; sumG += fG[g]; sumB += fB[g]; edges++;
        } else {
          state[g] = 1;
        }
      }
    if (edges === 0) return;

    // Start the inside at the average correction, then relax (Gauss-Seidel with
    // over-relaxation) toward the smooth surface that meets every edge value.
    for (let g = 0; g < state.length; g++)
      if (state[g] === 1) {
        fR[g] = sumR / edges;
        fG[g] = sumG / edges;
        fB[g] = sumB / edges;
      }
    const OMEGA = 1.9;
    const iterations = Math.min(400, Math.max(60, Math.round(Math.max(bw, bh) * 1.5)));
    for (let it = 0; it < iterations; it++) {
      for (let gy = 0; gy < bh; gy++)
        for (let gx = 0; gx < bw; gx++) {
          const g = gy * bw + gx;
          if (state[g] !== 1) continue;
          let r = 0, gg = 0, b = 0, n = 0;
          const nb = [g - 1, g + 1, g - bw, g + bw];
          for (let k = 0; k < 4; k++) {
            const q = nb[k];
            if ((k === 0 && gx === 0) || (k === 1 && gx === bw - 1) || q < 0 || q >= state.length || !state[q]) continue;
            r += fR[q]; gg += fG[q]; b += fB[q]; n++;
          }
          if (!n) continue;
          fR[g] += OMEGA * (r / n - fR[g]);
          fG[g] += OMEGA * (gg / n - fG[g]);
          fB[g] += OMEGA * (b / n - fB[g]);
        }
    }

    for (let gy = 0; gy < bh; gy++)
      for (let gx = 0; gx < bw; gx++) {
        const g = gy * bw + gx;
        if (!state[g]) continue;
        const d = layerIdx(gx, gy);
        const sIx = srcIdx(gx, gy);
        if (d < 0 || sIx < 0) continue;
        const alpha = selMask[(minY + gy) * docWidth + minX + gx] / 255;
        const pr = Math.max(0, Math.min(255, srcData[sIx * 4] + fR[g]));
        const pg = Math.max(0, Math.min(255, srcData[sIx * 4 + 1] + fG[g]));
        const pb = Math.max(0, Math.min(255, srcData[sIx * 4 + 2] + fB[g]));
        data[d * 4] = Math.round(data[d * 4] * (1 - alpha) + pr * alpha);
        data[d * 4 + 1] = Math.round(data[d * 4 + 1] * (1 - alpha) + pg * alpha);
        data[d * 4 + 2] = Math.round(data[d * 4 + 2] * (1 - alpha) + pb * alpha);
      }

    lctx.putImageData(layerImg, 0, 0);
    layer.invalidateRenderCache();
  }
}
