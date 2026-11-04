import { Layer } from './Layer';
import { createCanvas } from '../utils/canvasHelper';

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

      // 1. Drop Shadow Layer Style
      if (layer.styles?.dropShadow?.enabled) {
        const ds = layer.styles.dropShadow;
        targetCtx.save();
        targetCtx.shadowColor = ds.color || 'rgba(0,0,0,0.5)';
        targetCtx.shadowBlur = Math.max(0, ds.blur ?? 8);
        targetCtx.shadowOffsetX = ds.offsetX ?? 4;
        targetCtx.shadowOffsetY = ds.offsetY ?? 4;
        targetCtx.globalAlpha = layer.opacity * Math.max(0, Math.min(1, ds.opacity ?? 0.75));
        targetCtx.drawImage(layer.canvas, layer.x, layer.y);
        targetCtx.restore();
      }

      // 2. Base layer image
      targetCtx.drawImage(layer.canvas, layer.x, layer.y);

      // 3. Stroke Layer Style
      if (layer.styles?.stroke?.enabled && (layer.styles.stroke.size ?? 0) > 0) {
        const stroke = layer.styles.stroke;
        const size = Math.max(1, Math.min(100, Math.round(stroke.size)));
        const strokeCanvas = createCanvas(layer.width + size * 2, layer.height + size * 2);
        const sctx = strokeCanvas.getContext('2d');
        if (sctx) {
          const steps = Math.max(8, Math.min(32, Math.round(size * 4)));
          for (let i = 0; i < steps; i++) {
            const angle = (i / steps) * Math.PI * 2;
            const ox = size + Math.cos(angle) * size;
            const oy = size + Math.sin(angle) * size;
            sctx.drawImage(layer.canvas, ox, oy);
          }
          sctx.globalCompositeOperation = 'source-in';
          sctx.fillStyle = stroke.color || '#ff0000';
          sctx.fillRect(0, 0, strokeCanvas.width, strokeCanvas.height);

          sctx.globalCompositeOperation = 'destination-out';
          sctx.drawImage(layer.canvas, size, size);

          targetCtx.save();
          targetCtx.globalAlpha = layer.opacity * Math.max(0, Math.min(1, stroke.opacity ?? 1.0));
          targetCtx.drawImage(strokeCanvas, layer.x - size, layer.y - size);
          targetCtx.restore();
        }
      }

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
