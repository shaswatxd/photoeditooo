import { Layer } from './Layer';
import { createCanvas } from '../utils/canvasHelper';

export class Compositor {
  private static strokeCache = new WeakMap<
    Layer,
    {
      canvas: HTMLCanvasElement;
      key: string;
    }
  >();

  /**
   * Clears cached stroke rendering for a specific layer.
   */
  public static clearStrokeCache(layer?: Layer): void {
    if (layer) {
      this.strokeCache.delete(layer);
    }
  }

  /**
   * Renders the outline stroke for a given layer.
   * Caches rendered stroke canvas to avoid expensive convolution every frame.
   */
  public static renderStroke(layer: Layer, forceRefresh = false): HTMLCanvasElement | null {
    if (!layer.styles?.stroke?.enabled || (layer.styles.stroke.size ?? 0) <= 0) {
      return null;
    }

    const stroke = layer.styles.stroke;
    const size = Math.max(1, Math.min(50, Math.round(stroke.size)));
    const color = stroke.color || '#ff0000';
    const key = `${layer.width}_${layer.height}_${size}_${color}`;

    if (!forceRefresh) {
      const cached = this.strokeCache.get(layer);
      if (cached && cached.key === key) {
        return cached.canvas;
      }
    }

    const strokeCanvas = createCanvas(layer.width + size * 2, layer.height + size * 2);
    const sctx = strokeCanvas.getContext('2d');
    if (!sctx) return null;

    const steps = Math.max(8, Math.min(24, Math.round(size * 2)));
    for (let i = 0; i < steps; i++) {
      const angle = (i / steps) * Math.PI * 2;
      const ox = size + Math.cos(angle) * size;
      const oy = size + Math.sin(angle) * size;
      sctx.drawImage(layer.canvas, ox, oy);
    }
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = color;
    sctx.fillRect(0, 0, strokeCanvas.width, strokeCanvas.height);

    sctx.globalCompositeOperation = 'destination-out';
    sctx.drawImage(layer.canvas, size, size);

    this.strokeCache.set(layer, {
      canvas: strokeCanvas,
      key,
    });

    return strokeCanvas;
  }

  /**
   * Composites layers onto target rendering context in order from bottom to top.
   */
  public static compositeLayers(
    layers: Layer[],
    targetCtx: CanvasRenderingContext2D,
    docWidth: number,
    docHeight: number,
    clearFirst: boolean = true
  ): void {
    targetCtx.save();
    if (clearFirst) {
      targetCtx.clearRect(0, 0, docWidth, docHeight);
    }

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

      // 2. Base layer image (affected by fillOpacity)
      const fill = layer.fillOpacity !== undefined ? layer.fillOpacity : 1.0;
      if (fill > 0) {
        targetCtx.save();
        targetCtx.globalAlpha = layer.opacity * fill;
        targetCtx.drawImage(layer.canvas, layer.x, layer.y);
        targetCtx.restore();
      }

      // 3. Stroke Layer Style
      if (layer.styles?.stroke?.enabled && (layer.styles.stroke.size ?? 0) > 0) {
        const strokeCanvas = this.renderStroke(layer);
        if (strokeCanvas) {
          const size = Math.max(1, Math.min(100, Math.round(layer.styles.stroke.size)));
          targetCtx.save();
          targetCtx.globalAlpha =
            layer.opacity * Math.max(0, Math.min(1, layer.styles.stroke.opacity ?? 1.0));
          targetCtx.drawImage(strokeCanvas, layer.x - size, layer.y - size);
          targetCtx.restore();
        }
      }

      targetCtx.restore();
    }

    targetCtx.restore();
  }

  /**
   * Merges top layer into bottom layer preserving appearance, styles, offsets, opacity, and blend modes.
   */
  public static mergeLayers(bottom: Layer, top: Layer): void {
    if (!top.visible) {
      // If top is invisible, merging top down leaves bottom layer visually unchanged
      return;
    }

    // 1. Calculate style expansion padding for top layer
    let topPadLeft = 0;
    let topPadRight = 0;
    let topPadTop = 0;
    let topPadBottom = 0;

    if (top.styles?.stroke?.enabled && (top.styles.stroke.size ?? 0) > 0) {
      const strokeSize = Math.max(1, Math.min(100, Math.round(top.styles.stroke.size)));
      topPadLeft = Math.max(topPadLeft, strokeSize);
      topPadRight = Math.max(topPadRight, strokeSize);
      topPadTop = Math.max(topPadTop, strokeSize);
      topPadBottom = Math.max(topPadBottom, strokeSize);
    }

    if (top.styles?.dropShadow?.enabled) {
      const ds = top.styles.dropShadow;
      const blur = Math.max(0, ds.blur ?? 8);
      const ox = ds.offsetX ?? 4;
      const oy = ds.offsetY ?? 4;
      topPadLeft = Math.max(topPadLeft, Math.max(0, blur - ox));
      topPadRight = Math.max(topPadRight, Math.max(0, blur + ox));
      topPadTop = Math.max(topPadTop, Math.max(0, blur - oy));
      topPadBottom = Math.max(topPadBottom, Math.max(0, blur + oy));
    }

    // 2. Compute union bounding box
    const minX = Math.min(bottom.x, top.x - topPadLeft);
    const minY = Math.min(bottom.y, top.y - topPadTop);
    const maxX = Math.max(bottom.x + bottom.width, top.x + top.width + topPadRight);
    const maxY = Math.max(bottom.y + bottom.height, top.y + top.height + topPadBottom);

    const unionW = Math.max(1, maxX - minX);
    const unionH = Math.max(1, maxY - minY);

    const mergedCanvas = createCanvas(unionW, unionH);
    const mCtx = mergedCanvas.getContext('2d');
    if (!mCtx) return;

    // 3. Draw bottom layer onto mergedCanvas
    mCtx.drawImage(bottom.canvas, bottom.x - minX, bottom.y - minY);

    // 4. Draw top layer with opacity, blend mode, and styles
    mCtx.save();
    mCtx.globalAlpha = top.opacity;
    mCtx.globalCompositeOperation = top.blendMode;

    // Drop shadow
    if (top.styles?.dropShadow?.enabled) {
      const ds = top.styles.dropShadow;
      mCtx.save();
      mCtx.shadowColor = ds.color || 'rgba(0,0,0,0.5)';
      mCtx.shadowBlur = Math.max(0, ds.blur ?? 8);
      mCtx.shadowOffsetX = ds.offsetX ?? 4;
      mCtx.shadowOffsetY = ds.offsetY ?? 4;
      mCtx.globalAlpha = top.opacity * Math.max(0, Math.min(1, ds.opacity ?? 0.75));
      mCtx.drawImage(top.canvas, top.x - minX, top.y - minY);
      mCtx.restore();
    }

    // Top base canvas
    mCtx.drawImage(top.canvas, top.x - minX, top.y - minY);

    // Stroke
    if (top.styles?.stroke?.enabled && (top.styles.stroke.size ?? 0) > 0) {
      const strokeCanvas = this.renderStroke(top);
      if (strokeCanvas) {
        const size = Math.max(1, Math.min(100, Math.round(top.styles.stroke.size)));
        mCtx.save();
        mCtx.globalAlpha =
          top.opacity * Math.max(0, Math.min(1, top.styles.stroke.opacity ?? 1.0));
        mCtx.drawImage(strokeCanvas, top.x - minX - size, top.y - minY - size);
        mCtx.restore();
      }
    }

    mCtx.restore();

    // Release bottom's previous canvas
    try {
      bottom.canvas.width = 0;
      bottom.canvas.height = 0;
    } catch {}

    // Update bottom layer with new merged canvas and union bounds
    bottom.canvas = mergedCanvas;
    bottom.ctx = mCtx;
    bottom.width = unionW;
    bottom.height = unionH;
    bottom.x = minX;
    bottom.y = minY;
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
