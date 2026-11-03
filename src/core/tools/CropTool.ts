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
    const rx = Math.round(cropRect.x);
    const ry = Math.round(cropRect.y);
    const rw = Math.max(1, Math.round(cropRect.width));
    const rh = Math.max(1, Math.round(cropRect.height));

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
