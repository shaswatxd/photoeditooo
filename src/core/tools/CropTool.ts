import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { Rect } from '../../types/editor';
import { createCanvas } from '../../utils/canvasHelper';

export interface CropResult {
  newWidth: number;
  newHeight: number;
}

export class CropTool extends BaseTool {
  public readonly name = 'crop';

  public onPointerDown(_x: number, _y: number, _layer: Layer): void {}
  public onPointerMove(_x: number, _y: number, _layer: Layer): void {}
  public onPointerUp(_layer: Layer): void {}

  /**
   * Destructively crops the canvas and layers: trims pixels outside the crop boundary,
   * updates layer offsets, and releases discarded pixel memory.
   */
  public applyCrop(cropRect: Rect, layers: Layer[]): CropResult {
    const rawW = Math.round(cropRect.width);
    const rawH = Math.round(cropRect.height);
    const rw = Math.max(1, Math.abs(rawW));
    const rh = Math.max(1, Math.abs(rawH));
    const rx = rawW < 0 ? Math.round(cropRect.x) + rawW : Math.round(cropRect.x);
    const ry = rawH < 0 ? Math.round(cropRect.y) + rawH : Math.round(cropRect.y);

    for (const layer of layers) {
      const layerLeft = layer.x;
      const layerTop = layer.y;
      const layerRight = layer.x + layer.width;
      const layerBottom = layer.y + layer.height;

      const cropLeft = rx;
      const cropTop = ry;
      const cropRight = rx + rw;
      const cropBottom = ry + rh;

      const interLeft = Math.max(layerLeft, cropLeft);
      const interTop = Math.max(layerTop, cropTop);
      const interRight = Math.min(layerRight, cropRight);
      const interBottom = Math.min(layerBottom, cropBottom);

      const interW = interRight - interLeft;
      const interH = interBottom - interTop;

      if (interW <= 0 || interH <= 0) {
        // Layer is completely outside crop rect: replace with a 1x1 empty canvas
        const emptyCanvas = createCanvas(1, 1);
        try {
          layer.canvas.width = 0;
          layer.canvas.height = 0;
        } catch {}
        layer.canvas = emptyCanvas;
        layer.ctx = emptyCanvas.getContext('2d')!;
        layer.width = 1;
        layer.height = 1;
        layer.x = 0;
        layer.y = 0;
      } else {
        // Intersecting region: allocate new trimmed canvas and copy retained pixels
        const newCanvas = createCanvas(interW, interH);
        const newCtx = newCanvas.getContext('2d');
        if (newCtx) {
          const srcX = interLeft - layerLeft;
          const srcY = interTop - layerTop;
          newCtx.drawImage(
            layer.canvas,
            srcX,
            srcY,
            interW,
            interH,
            0,
            0,
            interW,
            interH
          );
        }

        // Release old canvas memory
        try {
          layer.canvas.width = 0;
          layer.canvas.height = 0;
        } catch {}

        layer.canvas = newCanvas;
        layer.ctx = newCtx!;
        layer.width = interW;
        layer.height = interH;
        // Position relative to the new document origin
        layer.x = interLeft - rx;
        layer.y = interTop - ry;
      }
    }

    return {
      newWidth: rw,
      newHeight: rh,
    };
  }
}
