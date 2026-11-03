import { Layer } from './Layer';

export class Compositor {
  /**
   * Composites layers onto target rendering context in order from bottom to top.
   */
  public static compositeLayers(
    layers: Layer[],
    targetCtx: CanvasRenderingContext2D,
    docWidth: number,
    docHeight: number
  ): void {
    targetCtx.save();
    targetCtx.clearRect(0, 0, docWidth, docHeight);

    for (const layer of layers) {
      if (!layer.visible) continue;

      targetCtx.save();
      targetCtx.globalAlpha = layer.opacity;
      targetCtx.globalCompositeOperation = layer.blendMode;
      targetCtx.drawImage(layer.canvas, layer.x, layer.y);
      targetCtx.restore();
    }

    targetCtx.restore();
  }

  /**
   * Produces a merged composite ImageData or Canvas for export or preview.
   */
  public static renderToCanvas(
    layers: Layer[],
    docWidth: number,
    docHeight: number,
    targetCanvas: HTMLCanvasElement
  ): void {
    targetCanvas.width = docWidth;
    targetCanvas.height = docHeight;
    const ctx = targetCanvas.getContext('2d');
    if (!ctx) return;

    this.compositeLayers(layers, ctx, docWidth, docHeight);
  }
}
