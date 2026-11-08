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

    let sumDestR = 0, sumDestG = 0, sumDestB = 0, destPerimeterCount = 0;
    let sumSrcR = 0, sumSrcG = 0, sumSrcB = 0, srcPerimeterCount = 0;

    const minX = Math.max(0, Math.floor(bounds.x));
    const maxX = Math.min(docWidth - 1, Math.ceil(bounds.x + bounds.width));
    const minY = Math.max(0, Math.floor(bounds.y));
    const maxY = Math.min(docHeight - 1, Math.ceil(bounds.y + bounds.height));

    for (let dy = minY; dy <= maxY; dy++) {
      const rowOffset = dy * docWidth;
      const layerY = Math.round(dy - layer.y);
      if (layerY < 0 || layerY >= lh) continue;

      for (let dx = minX; dx <= maxX; dx++) {
        const maskVal = selMask[rowOffset + dx];
        const layerX = Math.round(dx - layer.x);
        if (layerX < 0 || layerX >= lw) continue;

        const isBoundary =
          maskVal > 0 &&
          (maskVal < 255 ||
            (dx > 0 && selMask[rowOffset + dx - 1] === 0) ||
            (dx < docWidth - 1 && selMask[rowOffset + dx + 1] === 0) ||
            (dy > 0 && selMask[(dy - 1) * docWidth + dx] === 0) ||
            (dy < docHeight - 1 && selMask[(dy + 1) * docWidth + dx] === 0));

        if (isBoundary) {
          const pIdx = (layerY * lw + layerX) * 4;
          sumDestR += data[pIdx];
          sumDestG += data[pIdx + 1];
          sumDestB += data[pIdx + 2];
          destPerimeterCount++;

          const srcLayerX = layerX + srcOffsetX;
          const srcLayerY = layerY + srcOffsetY;
          if (srcLayerX >= 0 && srcLayerX < lw && srcLayerY >= 0 && srcLayerY < lh) {
            const sIdx = (srcLayerY * lw + srcLayerX) * 4;
            sumSrcR += srcData[sIdx];
            sumSrcG += srcData[sIdx + 1];
            sumSrcB += srcData[sIdx + 2];
            srcPerimeterCount++;
          }
        }
      }
    }

    const avgDestR = destPerimeterCount > 0 ? sumDestR / destPerimeterCount : 128;
    const avgDestG = destPerimeterCount > 0 ? sumDestG / destPerimeterCount : 128;
    const avgDestB = destPerimeterCount > 0 ? sumDestB / destPerimeterCount : 128;

    const avgSrcR = srcPerimeterCount > 0 ? sumSrcR / srcPerimeterCount : avgDestR;
    const avgSrcG = srcPerimeterCount > 0 ? sumSrcG / srcPerimeterCount : avgDestG;
    const avgSrcB = srcPerimeterCount > 0 ? sumSrcB / srcPerimeterCount : avgDestB;

    const shiftR = avgDestR - avgSrcR;
    const shiftG = avgDestG - avgSrcG;
    const shiftB = avgDestB - avgSrcB;

    for (let dy = minY; dy <= maxY; dy++) {
      const rowOffset = dy * docWidth;
      const layerY = Math.round(dy - layer.y);
      if (layerY < 0 || layerY >= lh) continue;

      for (let dx = minX; dx <= maxX; dx++) {
        const maskVal = selMask[rowOffset + dx];
        if (maskVal === 0) continue;

        const layerX = Math.round(dx - layer.x);
        if (layerX < 0 || layerX >= lw) continue;

        const srcLayerX = layerX + srcOffsetX;
        const srcLayerY = layerY + srcOffsetY;
        if (srcLayerX < 0 || srcLayerX >= lw || srcLayerY < 0 || srcLayerY >= lh) continue;

        const sIdx = (srcLayerY * lw + srcLayerX) * 4;
        const dIdx = (layerY * lw + layerX) * 4;

        const patchedR = Math.max(0, Math.min(255, srcData[sIdx] + shiftR));
        const patchedG = Math.max(0, Math.min(255, srcData[sIdx + 1] + shiftG));
        const patchedB = Math.max(0, Math.min(255, srcData[sIdx + 2] + shiftB));

        const alphaBlend = maskVal / 255;
        data[dIdx] = Math.round(data[dIdx] * (1 - alphaBlend) + patchedR * alphaBlend);
        data[dIdx + 1] = Math.round(data[dIdx + 1] * (1 - alphaBlend) + patchedG * alphaBlend);
        data[dIdx + 2] = Math.round(data[dIdx + 2] * (1 - alphaBlend) + patchedB * alphaBlend);
      }
    }

    lctx.putImageData(layerImg, 0, 0);
    layer.invalidateRenderCache();
  }
}
