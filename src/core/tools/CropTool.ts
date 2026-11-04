import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { Rect } from '../../types/editor';

export interface CropResult {
  newWidth: number;
  newHeight: number;
}

export class CropTool extends BaseTool {
  public readonly name = 'crop';

  public onPointerDown(_x: number, _y: number, _layer: Layer): void {}
  public onPointerMove(_x: number, _y: number, _layer: Layer): void {}
  public onPointerUp(_layer: Layer): void {}

  public applyCrop(cropRect: Rect, layers: Layer[]): CropResult {
    const rawW = Math.round(cropRect.width);
    const rawH = Math.round(cropRect.height);
    const rw = Math.max(1, Math.abs(rawW));
    const rh = Math.max(1, Math.abs(rawH));
    const rx = rawW < 0 ? Math.round(cropRect.x) + rawW : Math.round(cropRect.x);
    const ry = rawH < 0 ? Math.round(cropRect.y) + rawH : Math.round(cropRect.y);

    for (const layer of layers) {
      // Adjust layer offset relative to the new document origin (rx, ry)
      layer.setPosition(layer.x - rx, layer.y - ry);
    }

    return {
      newWidth: rw,
      newHeight: rh,
    };
  }
}
