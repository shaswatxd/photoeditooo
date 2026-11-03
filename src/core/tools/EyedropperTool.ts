import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';

export class EyedropperTool extends BaseTool {
  public readonly name = 'eyedropper';

  public onPointerDown(x: number, y: number, layer: Layer): void {
    this.sampleColor(x, y, layer);
  }

  public onPointerMove(_x: number, _y: number, _layer: Layer): void {}
  public onPointerUp(_layer: Layer): void {}

  /**
   * Sample pixel color from layer(s). If multiple layers are provided,
   * samples through the visible layers top-down to find the topmost opaque pixel.
   */
  public sampleColor(x: number, y: number, layers: Layer[] | Layer): string {
    const list = Array.isArray(layers) ? [...layers].reverse() : [layers];

    for (const layer of list) {
      if (!layer.visible) continue;
      const lx = Math.floor(x - layer.x);
      const ly = Math.floor(y - layer.y);

      if (lx >= 0 && lx < layer.width && ly >= 0 && ly < layer.height) {
        try {
          const pixel = layer.ctx.getImageData(lx, ly, 1, 1).data;
          // If pixel has noticeable opacity, sample it
          if (pixel[3] > 15) {
            const r = pixel[0].toString(16).padStart(2, '0');
            const g = pixel[1].toString(16).padStart(2, '0');
            const b = pixel[2].toString(16).padStart(2, '0');
            return `#${r}${g}${b}`;
          }
        } catch {
          // Ignore boundary access issues
        }
      }
    }

    return '#000000';
  }
}
