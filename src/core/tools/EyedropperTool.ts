import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { Compositor } from '../Compositor';
import { createCanvas } from '../../utils/canvasHelper';

export class EyedropperTool extends BaseTool {
  public readonly name = 'eyedropper';

  public onPointerDown(x: number, y: number, layer: Layer): void {
    this.sampleColor(x, y, layer);
  }

  public onPointerMove(_x: number, _y: number, _layer: Layer): void {}
  public onPointerUp(_layer: Layer): void {}

  /**
   * Sample pixel color from the composited layer stack (respecting blend modes,
   * opacity, masks, clipping masks, adjustments, smart filters, and styles).
   * Falls back to direct layer read if compositing fails in a headless test env.
   */
  public sampleColor(x: number, y: number, layers: Layer[] | Layer): string {
    const px = Math.floor(x);
    const py = Math.floor(y);
    const ordered = Array.isArray(layers) ? layers : [layers];

    if (ordered.length > 0) {
      let maxRight = 1;
      let maxBottom = 1;
      for (const l of ordered) {
        if (l.x + l.width > maxRight) maxRight = Math.ceil(l.x + l.width);
        if (l.y + l.height > maxBottom) maxBottom = Math.ceil(l.y + l.height);
      }
      if (px >= 0 && py >= 0 && px < maxRight && py < maxBottom) {
        try {
          const sample = createCanvas(maxRight, maxBottom);
          const sCtx = sample.getContext('2d');
          if (sCtx) {
            Compositor.compositeLayers(ordered, sCtx, maxRight, maxBottom, true, {
              x: px,
              y: py,
              width: 1,
              height: 1,
            });
            const pixel = sCtx.getImageData(px, py, 1, 1).data;
            sample.width = 0;
            sample.height = 0;
            if (pixel[3] > 15) {
              const r = pixel[0].toString(16).padStart(2, '0');
              const g = pixel[1].toString(16).padStart(2, '0');
              const b = pixel[2].toString(16).padStart(2, '0');
              return `#${r}${g}${b}`;
            }
          } else {
            sample.width = 0;
            sample.height = 0;
          }
        } catch {
          // Fall through to raw layer sampling below.
        }
      }
    }

    const list = [...ordered].reverse();
    for (const layer of list) {
      if (!layer.visible) continue;
      const lx = Math.floor(x - layer.x);
      const ly = Math.floor(y - layer.y);

      if (lx >= 0 && lx < layer.width && ly >= 0 && ly < layer.height) {
        try {
          const pixel = layer.ctx.getImageData(lx, ly, 1, 1).data;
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
