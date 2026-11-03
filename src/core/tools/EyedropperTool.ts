import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';

export class EyedropperTool extends BaseTool {
  public readonly name = 'eyedropper';

  public onPointerDown(x: number, y: number, layer: Layer): void {
    this.sampleColor(x, y, layer);
  }

  public onPointerMove(_x: number, _y: number, _layer: Layer): void {}
  public onPointerUp(_layer: Layer): void {}

  public sampleColor(x: number, y: number, layer: Layer): string {
    const lx = Math.floor(x - layer.x);
    const ly = Math.floor(y - layer.y);

    if (lx < 0 || lx >= layer.width || ly < 0 || ly >= layer.height) {
      return '#000000';
    }

    try {
      const pixel = layer.ctx.getImageData(lx, ly, 1, 1).data;
      const r = pixel[0].toString(16).padStart(2, '0');
      const g = pixel[1].toString(16).padStart(2, '0');
      const b = pixel[2].toString(16).padStart(2, '0');
      return `#${r}${g}${b}`;
    } catch {
      return '#000000';
    }
  }
}
