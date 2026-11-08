import { Layer } from './Layer';
import { createCanvas } from '../utils/canvasHelper';
import { Adjustments } from './filters/Adjustments';
import { Rect } from '../types/editor';

export class Compositor {
  private static strokeCache = new WeakMap<
    Layer,
    {
      canvas: HTMLCanvasElement;
      key: string;
    }
  >();

  private static innerShadowCache = new WeakMap<
    Layer,
    {
      canvas: HTMLCanvasElement;
      key: string;
    }
  >();

  /** One reusable document-sized buffer for clipping masks, per composite. */
  private static clipBuffer: HTMLCanvasElement | null = null;
  private static clipBufferKey = '';
  /** One reusable offscreen buffer per nesting level for group compositing. */
  private static groupBuffers: HTMLCanvasElement[] = [];

  private static getGroupBuffer(depth: number, width: number, height: number): HTMLCanvasElement {
    let buffer = this.groupBuffers[depth];
    if (!buffer || buffer.width !== width || buffer.height !== height) {
      buffer = createCanvas(width, height);
      this.groupBuffers[depth] = buffer;
    }
    return buffer;
  }

  private static getClipBuffer(width: number, height: number): HTMLCanvasElement {
    const key = `${width}x${height}`;
    if (!this.clipBuffer || this.clipBufferKey !== key) {
      this.clipBuffer = createCanvas(width, height);
      this.clipBufferKey = key;
    }
    return this.clipBuffer;
  }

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
    // The cached stroke depends on the layer's pixels, so the content version is
    // part of the key: painting a layer can no longer serve a stale outline.
    const key = `${layer.width}_${layer.height}_${size}_${color}_v${layer.contentVersion}`;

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
   * Composites layers onto target rendering context in order from bottom to top,
   * supporting Layer Masks, Clipping Masks, Layer Groups, and Non-Destructive Adjustment Layers.
   * If dirtyRect is specified, rendering and adjustment calculation is accelerated by bounding to that region.
   */
  public static compositeLayers(
    layers: Layer[],
    targetCtx: CanvasRenderingContext2D,
    docWidth: number,
    docHeight: number,
    clearFirst: boolean = true,
    dirtyRect?: Rect | null
  ): void {
    targetCtx.save();
    if (clearFirst) {
      if (dirtyRect) {
        const rx = Math.max(0, Math.floor(dirtyRect.x));
        const ry = Math.max(0, Math.floor(dirtyRect.y));
        const rw = Math.min(docWidth - rx, Math.ceil(dirtyRect.width));
        const rh = Math.min(docHeight - ry, Math.ceil(dirtyRect.height));
        if (rw > 0 && rh > 0) {
          targetCtx.clearRect(rx, ry, rw, rh);
        }
      } else {
        targetCtx.clearRect(0, 0, docWidth, docHeight);
      }
    }

    if (dirtyRect) {
      targetCtx.beginPath();
      targetCtx.rect(dirtyRect.x, dirtyRect.y, dirtyRect.width, dirtyRect.height);
      targetCtx.clip();
    }

    const layersById = new Map<string, Layer>();
    for (const l of layers) {
      layersById.set(l.id, l);
    }

    this.renderSequence(layers, layers, layersById, targetCtx, docWidth, docHeight, 0, dirtyRect);

    targetCtx.restore();
  }

  /** True when any ancestor group is hidden. */
  private static isHiddenByParent(layer: Layer, layersById: Map<string, Layer>): boolean {
    let gid = layer.groupId;
    while (gid) {
      const parent = layersById.get(gid);
      if (!parent) break;
      if (!parent.visible) return true;
      gid = parent.groupId;
    }
    return false;
  }

  /**
   * Renders one ordered list of layers onto `ctx`. Group nodes render their own
   * children into an offscreen buffer first, which is what makes group opacity,
   * group blend mode and group masks possible (they used to be ignored).
   */
  private static renderSequence(
    list: Layer[],
    allLayers: Layer[],
    layersById: Map<string, Layer>,
    ctx: CanvasRenderingContext2D,
    docWidth: number,
    docHeight: number,
    depth: number,
    dirtyRect?: Rect | null
  ): void {
    let baseLayer: Layer | null = null;
    let baseRenderCanvas: HTMLCanvasElement | null = null;
    const idsInList = new Set(list.map((layer) => layer.id));

    for (const layer of list) {
      if (!layer.visible || this.isHiddenByParent(layer, layersById)) continue;

      // A layer is skipped only when its parent group is part of *this* list:
      // the parent will render it. Inside a group's own buffer the parent is not
      // in the list, so its children render normally.
      if (layer.groupId && idsInList.has(layer.groupId)) continue;

      if (layer.isGroup || layer.type === 'group') {
        this.renderGroup(layer, allLayers, layersById, ctx, docWidth, docHeight, depth, dirtyRect);
        // A clipping mask above a group has no single base layer to clip to.
        baseLayer = null;
        baseRenderCanvas = null;
        continue;
      }

      // Fast-cull layers strictly outside dirtyRect when painting bounded strokes
      if (dirtyRect && layer.type !== 'adjustment' && !layer.clippingMask) {
        const strokePad = layer.styles?.stroke?.enabled ? (layer.styles.stroke.size || 0) : 0;
        const shadowPad = layer.styles?.dropShadow?.enabled
          ? ((layer.styles.dropShadow.blur || 0) * 2 + Math.abs(layer.styles.dropShadow.offsetX || 0) + Math.abs(layer.styles.dropShadow.offsetY || 0))
          : 0;
        const pad = strokePad + shadowPad;
        const lx1 = layer.x - pad;
        const ly1 = layer.y - pad;
        const lx2 = layer.x + layer.width + pad;
        const ly2 = layer.y + layer.height + pad;

        const dx1 = dirtyRect.x;
        const dy1 = dirtyRect.y;
        const dx2 = dirtyRect.x + dirtyRect.width;
        const dy2 = dirtyRect.y + dirtyRect.height;

        if (lx2 < dx1 || lx1 > dx2 || ly2 < dy1 || ly1 > dy2) {
          baseLayer = layer;
          baseRenderCanvas = null;
          continue;
        }
      }

      // 1. Non-destructive Adjustment Layer Execution
      if (layer.type === 'adjustment' && layer.adjustment) {
        try {
          const rx = dirtyRect ? Math.max(0, Math.floor(dirtyRect.x)) : 0;
          const ry = dirtyRect ? Math.max(0, Math.floor(dirtyRect.y)) : 0;
          const rw = dirtyRect ? Math.min(docWidth - rx, Math.ceil(dirtyRect.width)) : docWidth;
          const rh = dirtyRect ? Math.min(docHeight - ry, Math.ceil(dirtyRect.height)) : docHeight;

          if (rw <= 0 || rh <= 0) continue;

          const imgData = ctx.getImageData(rx, ry, rw, rh);
          const originalData = new Uint8ClampedArray(imgData.data);
          Adjustments.applyAdjustmentData(imgData, layer.adjustment);

          const maskData =
            layer.maskCanvas && layer.maskEnabled
              ? layer.maskCtx?.getImageData(0, 0, layer.width, layer.height)?.data
              : null;

          const d = imgData.data;
          const op = layer.opacity;

          for (let i = 0; i < d.length; i += 4) {
            let blendFactor = op;
            if (maskData) {
              const localX = (i / 4) % rw;
              const localY = Math.floor(i / 4 / rw);
              const px = rx + localX;
              const py = ry + localY;
              const lx = px - layer.x;
              const ly = py - layer.y;
              if (lx >= 0 && lx < layer.width && ly >= 0 && ly < layer.height) {
                const mIdx = (ly * layer.width + lx) * 4;
                const maskLum =
                  (maskData[mIdx] * 0.299 + maskData[mIdx + 1] * 0.587 + maskData[mIdx + 2] * 0.114) / 255;
                blendFactor *= maskLum;
              } else {
                blendFactor = 0;
              }
            }

            if (blendFactor < 1) {
              d[i] = Math.round(originalData[i] + (d[i] - originalData[i]) * blendFactor);
              d[i + 1] = Math.round(originalData[i + 1] + (d[i + 1] - originalData[i + 1]) * blendFactor);
              d[i + 2] = Math.round(originalData[i + 2] + (d[i + 2] - originalData[i + 2]) * blendFactor);
            }
          }

          ctx.putImageData(imgData, rx, ry);
        } catch {
          // Fallback if cross-origin tainted
        }
        continue;
      }

      // 2. Standard or Masked Pixel Layer Rendering
      const renderCanvas = layer.getRenderCanvas();

      if (layer.clippingMask && baseLayer && baseRenderCanvas) {
        // Render into the shared clipping buffer instead of allocating a
        // document-sized canvas per clipped layer per frame.
        const clipCanvas = this.getClipBuffer(docWidth, docHeight);
        const clipCtx = clipCanvas.getContext('2d');
        if (clipCtx) {
          clipCtx.clearRect(0, 0, docWidth, docHeight);
          this.renderSingleLayer(layer, renderCanvas, clipCtx);

          // Clip to base layer's alpha contour
          clipCtx.save();
          clipCtx.globalCompositeOperation = 'destination-in';
          clipCtx.drawImage(baseRenderCanvas, baseLayer.x, baseLayer.y);
          clipCtx.restore();

          // Draw clipped result to target
          ctx.save();
          ctx.globalAlpha = layer.opacity;
          ctx.globalCompositeOperation = layer.blendMode;
          ctx.drawImage(clipCanvas, 0, 0);
          ctx.restore();
        }
      } else {
        // Direct layer rendering onto the target context
        this.renderSingleLayer(layer, renderCanvas, ctx);
        baseLayer = layer;
        baseRenderCanvas = renderCanvas;
      }
    }
  }

  /**
   * Composites a group's children into an offscreen document-sized buffer, then
   * draws that buffer with the group's own opacity, blend mode and mask.
   */
  private static renderGroup(
    group: Layer,
    allLayers: Layer[],
    layersById: Map<string, Layer>,
    ctx: CanvasRenderingContext2D,
    docWidth: number,
    docHeight: number,
    depth: number,
    dirtyRect?: Rect | null
  ): void {
    const children = allLayers.filter((layer) => layer.groupId === group.id);
    if (children.length === 0) return;

    const masked = !!group.maskCanvas && group.maskEnabled;
    const opacity = Math.max(0, Math.min(1, group.opacity));
    const plainDraw = opacity >= 1 && !masked && group.blendMode === 'source-over';

    // Fast path: a fully opaque, unmasked, normal group with no nested groups is
    // exactly the same as drawing its children inline.
    const hasNestedGroup = children.some((layer) => layer.isGroup || layer.type === 'group');
    if (plainDraw && !hasNestedGroup && depth < 2) {
      // Still routed through the buffer when nested, to keep ordering identical.
      this.renderSequence(children, allLayers, layersById, ctx, docWidth, docHeight, depth + 1, dirtyRect);
      return;
    }

    const buffer = this.getGroupBuffer(depth, docWidth, docHeight);
    const bufferCtx = buffer.getContext('2d');
    if (!bufferCtx) return;

    bufferCtx.clearRect(0, 0, docWidth, docHeight);
    this.renderSequence(children, allLayers, layersById, bufferCtx, docWidth, docHeight, depth + 1, dirtyRect);

    const mask = group.getMaskAlphaMask();
    if (mask) {
      bufferCtx.save();
      bufferCtx.globalCompositeOperation = 'destination-in';
      bufferCtx.drawImage(mask, 0, 0);
      bufferCtx.restore();
    }

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = group.blendMode;
    ctx.drawImage(buffer, 0, 0);
    ctx.restore();
  }

  /**
   * Helper to render a single layer with its styles (shadow, stroke, overlays) onto a context.
   */
  private static renderSingleLayer(
    layer: Layer,
    renderCanvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D
  ): void {
    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.globalCompositeOperation = layer.blendMode;

    // 1. Drop Shadow Layer Style
    if (layer.styles?.dropShadow?.enabled) {
      const ds = layer.styles.dropShadow;
      ctx.save();
      ctx.shadowColor = ds.color || 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = Math.max(0, ds.blur ?? 8);
      ctx.shadowOffsetX = ds.offsetX ?? 4;
      ctx.shadowOffsetY = ds.offsetY ?? 4;
      ctx.globalAlpha = layer.opacity * Math.max(0, Math.min(1, ds.opacity ?? 0.75));
      ctx.drawImage(renderCanvas, layer.x, layer.y);
      ctx.restore();
    }

    // 2. Outer Glow Layer Style
    if (layer.styles?.outerGlow?.enabled) {
      const og = layer.styles.outerGlow;
      ctx.save();
      ctx.shadowColor = og.color || '#ffff00';
      ctx.shadowBlur = Math.max(1, og.blur ?? 12);
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
      ctx.globalAlpha = layer.opacity * Math.max(0, Math.min(1, og.opacity ?? 0.8));
      ctx.drawImage(renderCanvas, layer.x, layer.y);
      ctx.restore();
    }

    // 3. Base Layer Image (with fillOpacity and Color Overlay)
    const fill = layer.fillOpacity !== undefined ? layer.fillOpacity : 1.0;
    if (fill > 0) {
      ctx.save();
      ctx.globalAlpha = layer.opacity * fill;
      ctx.drawImage(renderCanvas, layer.x, layer.y);

      // Color Overlay
      if (layer.styles?.colorOverlay?.enabled) {
        const co = layer.styles.colorOverlay;
        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = co.color || '#ff0000';
        ctx.globalAlpha = layer.opacity * fill * Math.max(0, Math.min(1, co.opacity ?? 1.0));
        ctx.fillRect(layer.x, layer.y, layer.width, layer.height);
        ctx.restore();
      }

      // Gradient Overlay
      if (layer.styles?.gradientOverlay?.enabled) {
        const go = layer.styles.gradientOverlay;
        const colors = go.colors && go.colors.length >= 2 ? go.colors : ['#3b82f6', '#9333ea'];
        const angleRad = ((go.angle ?? 90) * Math.PI) / 180;
        const cx = layer.x + layer.width / 2;
        const cy = layer.y + layer.height / 2;
        const length = Math.hypot(layer.width, layer.height) / 2;
        const x1 = cx - Math.cos(angleRad) * length;
        const y1 = cy - Math.sin(angleRad) * length;
        const x2 = cx + Math.cos(angleRad) * length;
        const y2 = cy + Math.sin(angleRad) * length;

        const grad = ctx.createLinearGradient(x1, y1, x2, y2);
        for (let i = 0; i < colors.length; i++) {
          grad.addColorStop(i / (colors.length - 1), colors[i]);
        }

        ctx.save();
        ctx.globalCompositeOperation = 'source-atop';
        ctx.fillStyle = grad;
        ctx.globalAlpha = layer.opacity * fill * Math.max(0, Math.min(1, go.opacity ?? 1.0));
        ctx.fillRect(layer.x, layer.y, layer.width, layer.height);
        ctx.restore();
      }

      // Inner Shadow
      if (layer.styles?.innerShadow?.enabled) {
        const is = layer.styles.innerShadow;
        const shadowCanvas = this.renderInnerShadow(layer, renderCanvas);
        if (shadowCanvas) {
          ctx.save();
          ctx.globalCompositeOperation = 'source-atop';
          ctx.globalAlpha = layer.opacity * fill * Math.max(0, Math.min(1, is.opacity ?? 0.75));
          ctx.drawImage(shadowCanvas, layer.x, layer.y);
          ctx.restore();
        }
      }

      ctx.restore();
    }

    // 4. Stroke Layer Style
    if (layer.styles?.stroke?.enabled && (layer.styles.stroke.size ?? 0) > 0) {
      const strokeCanvas = this.renderStroke(layer);
      if (strokeCanvas) {
        const size = Math.max(1, Math.min(100, Math.round(layer.styles.stroke.size)));
        ctx.save();
        ctx.globalAlpha =
          layer.opacity * Math.max(0, Math.min(1, layer.styles.stroke.opacity ?? 1.0));
        ctx.drawImage(strokeCanvas, layer.x - size, layer.y - size);
        ctx.restore();
      }
    }

    ctx.restore();
  }

  /**
   * Builds the inner-shadow buffer for a layer, cached until its pixels or the
   * effect parameters change. Previously this allocated a layer-sized canvas
   * and re-ran two composites on every animation frame.
   */
  private static renderInnerShadow(
    layer: Layer,
    renderCanvas: HTMLCanvasElement
  ): HTMLCanvasElement | null {
    const is = layer.styles?.innerShadow;
    if (!is) return null;

    const key = `${layer.width}x${layer.height}|v${layer.contentVersion}|${is.blur ?? 8}|${is.color || '#000000'}|${is.offsetX ?? 3}|${is.offsetY ?? 3}`;
    const cached = this.innerShadowCache.get(layer);
    if (cached && cached.key === key) return cached.canvas;

    const shadowCanvas = createCanvas(layer.width, layer.height);
    const sctx = shadowCanvas.getContext('2d');
    if (!sctx) return null;

    sctx.save();
    sctx.drawImage(renderCanvas, 0, 0);
    sctx.globalCompositeOperation = 'source-out';
    sctx.fillStyle = '#000000';
    sctx.fillRect(0, 0, layer.width, layer.height);

    sctx.globalCompositeOperation = 'source-in';
    sctx.shadowColor = is.color || '#000000';
    sctx.shadowBlur = Math.max(1, is.blur ?? 8);
    sctx.shadowOffsetX = is.offsetX ?? 3;
    sctx.shadowOffsetY = is.offsetY ?? 3;
    sctx.drawImage(renderCanvas, 0, 0);
    sctx.restore();

    this.innerShadowCache.set(layer, { canvas: shadowCanvas, key });
    return shadowCanvas;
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
    // New pixels and bounds: invalidate cached stroke/render buffers.
    bottom.invalidateRenderCache();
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
