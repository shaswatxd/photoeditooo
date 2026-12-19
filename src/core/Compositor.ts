import { Layer } from './Layer';
import { createCanvas } from '../utils/canvasHelper';
import { Adjustments } from './filters/Adjustments';
import { Rect } from '../types/editor';

interface AdjustmentCacheEntry {
  canvas: HTMLCanvasElement;
  key: string;
  pixels: number;
}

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

  /** Bounded LRU cache of intermediate full-document composites immediately after adjustment layers. */
  private static adjustmentCache = new Map<string, AdjustmentCacheEntry>();
  private static readonly MAX_ADJUSTMENT_CACHE_ENTRIES = 4;
  private static readonly MAX_ADJUSTMENT_CACHE_PIXELS = 64_000_000;

  /** One reusable document-sized buffer for clipping masks, per composite. */
  private static clipBuffer: HTMLCanvasElement | null = null;
  private static clipBufferKey = '';
  /** One reusable offscreen buffer per nesting level for group compositing. */
  private static groupBuffers: HTMLCanvasElement[] = [];

  private static releaseCanvas(canvas: HTMLCanvasElement): void {
    try {
      canvas.width = 0;
      canvas.height = 0;
    } catch {
      // Ignore mock canvases in headless tests
    }
  }

  /**
   * Clears cached intermediate adjustment layer composites.
   * Pass a layer id to clear one entry, or omit to clear all cached entries.
   */
  public static clearAdjustmentCache(layerId?: string): void {
    if (layerId !== undefined) {
      const existing = this.adjustmentCache.get(layerId);
      if (existing) {
        this.releaseCanvas(existing.canvas);
        this.adjustmentCache.delete(layerId);
      }
      return;
    }
    for (const entry of this.adjustmentCache.values()) {
      this.releaseCanvas(entry.canvas);
    }
    this.adjustmentCache.clear();
  }

  /** Returns current adjustment cache occupancy (entry count and total cached pixels). */
  public static getAdjustmentCacheStats(): { entries: number; pixels: number } {
    let pixels = 0;
    for (const entry of this.adjustmentCache.values()) {
      pixels += entry.pixels;
    }
    return { entries: this.adjustmentCache.size, pixels };
  }

  private static evictAdjustmentCacheIfNeeded(incomingPixels: number, preserveLayerId?: string): void {
    let totalPixels = 0;
    for (const [id, entry] of this.adjustmentCache.entries()) {
      if (id !== preserveLayerId) {
        totalPixels += entry.pixels;
      }
    }

    for (const [id, entry] of this.adjustmentCache.entries()) {
      if (id === preserveLayerId) continue;
      const countExcludingPreserved = this.adjustmentCache.has(preserveLayerId ?? '')
        ? this.adjustmentCache.size - 1
        : this.adjustmentCache.size;
      if (
        countExcludingPreserved < this.MAX_ADJUSTMENT_CACHE_ENTRIES &&
        totalPixels + incomingPixels <= this.MAX_ADJUSTMENT_CACHE_PIXELS
      ) {
        break;
      }
      this.releaseCanvas(entry.canvas);
      this.adjustmentCache.delete(id);
      totalPixels -= entry.pixels;
    }
  }

  private static storeAdjustmentCache(
    layerId: string,
    key: string,
    sourceCanvas: HTMLCanvasElement,
    docWidth: number,
    docHeight: number
  ): void {
    const pixels = docWidth * docHeight;
    if (pixels <= 0 || pixels > this.MAX_ADJUSTMENT_CACHE_PIXELS) return;

    this.evictAdjustmentCacheIfNeeded(pixels, layerId);

    const existing = this.adjustmentCache.get(layerId);
    let cacheCanvas = existing?.canvas;
    if (!cacheCanvas || cacheCanvas.width !== docWidth || cacheCanvas.height !== docHeight) {
      if (cacheCanvas) {
        this.releaseCanvas(cacheCanvas);
      }
      cacheCanvas = createCanvas(docWidth, docHeight);
    }

    const cacheCtx = cacheCanvas.getContext('2d');
    if (!cacheCtx) return;

    try {
      cacheCtx.clearRect(0, 0, docWidth, docHeight);
      cacheCtx.drawImage(sourceCanvas, 0, 0);
    } catch {
      return;
    }

    this.adjustmentCache.delete(layerId);
    this.adjustmentCache.set(layerId, { canvas: cacheCanvas, key, pixels });
  }

  /** Normalizes a floating-point dirty rect into integer document pixel bounds. */
  public static normalizeDirtyRect(
    dirtyRect: Rect | null | undefined,
    docWidth: number,
    docHeight: number
  ): Rect | null {
    if (!dirtyRect) return null;
    const x0 = Math.max(0, Math.floor(dirtyRect.x));
    const y0 = Math.max(0, Math.floor(dirtyRect.y));
    const x1 = Math.min(docWidth, Math.ceil(dirtyRect.x + dirtyRect.width));
    const y1 = Math.min(docHeight, Math.ceil(dirtyRect.y + dirtyRect.height));
    const width = Math.max(0, x1 - x0);
    const height = Math.max(0, y1 - y0);
    return { x: x0, y: y0, width, height };
  }

  private static layerSignature(
    layer: Layer,
    allLayers: Layer[],
    layersById: Map<string, Layer>
  ): string {
    layer.settlePixelWrites?.();
    const filterPart = layer.filters?.length
      ? layer.filters.map((f) => `${f.filter}:${f.enabled ? 1 : 0}:${JSON.stringify(f.params)}`).join(',')
      : '';
    const stylePart = layer.styles && Object.keys(layer.styles).length > 0 ? JSON.stringify(layer.styles) : '';
    const adjPart = layer.adjustment ? JSON.stringify(layer.adjustment) : '';
    let sig = `${layer.id}:${layer.contentVersion}:${layer.opacity}:${layer.fillOpacity}:${layer.blendMode}:${layer.x}:${layer.y}:${layer.width}x${layer.height}:${layer.maskEnabled ? 1 : 0}:${layer.clippingMask ? 1 : 0}:${layer.groupId ?? ''}:${layer.type}:${filterPart}:${stylePart}:${adjPart}`;

    if (layer.isGroup || layer.type === 'group') {
      const childSigs: string[] = [];
      for (const child of allLayers) {
        if (child.groupId === layer.id && child.visible && !this.isHiddenByParent(child, layersById)) {
          childSigs.push(this.layerSignature(child, allLayers, layersById));
        }
      }
      sig += `:[${childSigs.join(';')}]`;
    }
    return sig;
  }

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

  private static readonly MAX_STROKE_SIZE = 50;

  private static clampStrokeSize(rawSize: number): number {
    return Math.max(1, Math.min(this.MAX_STROKE_SIZE, Math.round(rawSize)));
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
    const size = this.clampStrokeSize(stroke.size);
    const color = stroke.color || '#ff0000';
    // The cached stroke depends on the layer's rendered pixels (including mask & smart filters).
    const renderCanvas = layer.getRenderCanvas();
    const key = `${layer.width}_${layer.height}_${size}_${color}_v${layer.contentVersion}_m${layer.maskEnabled ? 1 : 0}`;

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
      sctx.drawImage(renderCanvas, ox, oy);
    }
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = color;
    sctx.fillRect(0, 0, strokeCanvas.width, strokeCanvas.height);

    sctx.globalCompositeOperation = 'destination-out';
    sctx.drawImage(renderCanvas, size, size);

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
    const normDirty = this.normalizeDirtyRect(dirtyRect, docWidth, docHeight);
    if (normDirty && (normDirty.width <= 0 || normDirty.height <= 0)) {
      return;
    }

    targetCtx.save();
    if (clearFirst) {
      if (normDirty) {
        targetCtx.clearRect(normDirty.x, normDirty.y, normDirty.width, normDirty.height);
      } else {
        targetCtx.clearRect(0, 0, docWidth, docHeight);
      }
    }

    if (normDirty) {
      targetCtx.beginPath();
      targetCtx.rect(normDirty.x, normDirty.y, normDirty.width, normDirty.height);
      targetCtx.clip();
    }

    const layersById = new Map<string, Layer>();
    for (const l of layers) {
      layersById.set(l.id, l);
    }

    this.renderSequence(
      layers,
      layers,
      layersById,
      targetCtx,
      docWidth,
      docHeight,
      0,
      normDirty,
      clearFirst
    );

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
    dirtyRect?: Rect | null,
    useAdjustmentCache: boolean = false
  ): void {
    let baseLayer: Layer | null = null;
    let baseRenderCanvas: HTMLCanvasElement | null = null;
    const idsInList = new Set(list.map((layer) => layer.id));

    let startIndex = 0;
    let prefixKeys: Map<number, string> | null = null;

    // Top-level adjustment prefix cache: when stacked adjustment layers are unchanged
    // along with everything below them, blit the highest cached intermediate composite
    // and skip recomputing all layers and adjustments at or below that index.
    if (depth === 0 && useAdjustmentCache) {
      let lastAdjIdx = -1;
      for (let i = list.length - 1; i >= 0; i--) {
        const l = list[i];
        if (!l.visible || this.isHiddenByParent(l, layersById)) continue;
        if (l.groupId && idsInList.has(l.groupId)) continue;
        if (l.type === 'adjustment' && l.adjustment) {
          lastAdjIdx = i;
          break;
        }
      }

      if (lastAdjIdx >= 0) {
        prefixKeys = new Map<number, string>();
        let runningKey = `${docWidth}x${docHeight}`;
        let hitIndex = -1;
        let hitEntry: AdjustmentCacheEntry | null = null;
        let hitLayerId = '';

        for (let i = 0; i <= lastAdjIdx; i++) {
          const l = list[i];
          if (!l.visible || this.isHiddenByParent(l, layersById)) continue;
          if (l.groupId && idsInList.has(l.groupId)) continue;

          runningKey += '|' + this.layerSignature(l, allLayers, layersById);
          if (l.type === 'adjustment' && l.adjustment) {
            prefixKeys.set(i, runningKey);
            const cached = this.adjustmentCache.get(l.id);
            if (
              cached &&
              cached.key === runningKey &&
              cached.canvas.width === docWidth &&
              cached.canvas.height === docHeight
            ) {
              hitIndex = i;
              hitEntry = cached;
              hitLayerId = l.id;
            }
          }
        }

        if (hitIndex >= 0 && hitEntry) {
          // Promote hit entry to MRU
          this.adjustmentCache.delete(hitLayerId);
          this.adjustmentCache.set(hitLayerId, hitEntry);

          ctx.save();
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'source-over';
          if (dirtyRect) {
            ctx.drawImage(
              hitEntry.canvas,
              dirtyRect.x,
              dirtyRect.y,
              dirtyRect.width,
              dirtyRect.height,
              dirtyRect.x,
              dirtyRect.y,
              dirtyRect.width,
              dirtyRect.height
            );
          } else {
            ctx.drawImage(hitEntry.canvas, 0, 0);
          }
          ctx.restore();
          startIndex = hitIndex + 1;
        }
      }
    }

    for (let i = startIndex; i < list.length; i++) {
      const layer = list[i];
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
        const glowPad = layer.styles?.outerGlow?.enabled ? (layer.styles.outerGlow.blur ?? 12) * 2 : 0;
        const pad = strokePad + shadowPad + glowPad;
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
          const rx = dirtyRect ? dirtyRect.x : 0;
          const ry = dirtyRect ? dirtyRect.y : 0;
          const rw = dirtyRect ? dirtyRect.width : docWidth;
          const rh = dirtyRect ? dirtyRect.height : docHeight;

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

          for (let p = 0; p < d.length; p += 4) {
            let blendFactor = op;
            if (maskData) {
              const localX = (p / 4) % rw;
              const localY = Math.floor(p / 4 / rw);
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
              d[p] = Math.round(originalData[p] + (d[p] - originalData[p]) * blendFactor);
              d[p + 1] = Math.round(originalData[p + 1] + (d[p + 1] - originalData[p + 1]) * blendFactor);
              d[p + 2] = Math.round(originalData[p + 2] + (d[p + 2] - originalData[p + 2]) * blendFactor);
            }
          }

          ctx.putImageData(imgData, rx, ry);

          // Store full-document intermediate result in adjustment cache
          if (
            depth === 0 &&
            useAdjustmentCache &&
            !dirtyRect &&
            prefixKeys &&
            ctx.canvas &&
            ctx.canvas.width === docWidth &&
            ctx.canvas.height === docHeight
          ) {
            const pKey = prefixKeys.get(i);
            if (pKey) {
              this.storeAdjustmentCache(layer.id, pKey, ctx.canvas, docWidth, docHeight);
            }
          }
        } catch {
          // Fallback if cross-origin tainted
        }
        continue;
      }

      // 2. Standard or Masked Pixel Layer Rendering
      const renderCanvas = layer.getRenderCanvas();

      if (layer.clippingMask && baseLayer) {
        if (!baseRenderCanvas) {
          baseRenderCanvas = baseLayer.getRenderCanvas();
        }
        // Render into the shared clipping buffer instead of allocating a
        // document-sized canvas per clipped layer per frame.
        const clipCanvas = this.getClipBuffer(docWidth, docHeight);
        const clipCtx = clipCanvas.getContext('2d');
        if (clipCtx) {
          if (dirtyRect) {
            clipCtx.clearRect(dirtyRect.x, dirtyRect.y, dirtyRect.width, dirtyRect.height);
          } else {
            clipCtx.clearRect(0, 0, docWidth, docHeight);
          }
          this.renderSingleLayer(layer, renderCanvas, clipCtx, 1, 'source-over');

          // Clip to base layer's alpha contour
          clipCtx.save();
          clipCtx.globalCompositeOperation = 'destination-in';
          clipCtx.drawImage(baseRenderCanvas, baseLayer.x, baseLayer.y);
          clipCtx.restore();

          // Draw clipped result to target
          ctx.save();
          ctx.globalAlpha = layer.opacity;
          ctx.globalCompositeOperation = layer.blendMode;
          if (dirtyRect) {
            ctx.drawImage(
              clipCanvas,
              dirtyRect.x,
              dirtyRect.y,
              dirtyRect.width,
              dirtyRect.height,
              dirtyRect.x,
              dirtyRect.y,
              dirtyRect.width,
              dirtyRect.height
            );
          } else {
            ctx.drawImage(clipCanvas, 0, 0);
          }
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

    bufferCtx.save();
    if (dirtyRect) {
      bufferCtx.clearRect(dirtyRect.x, dirtyRect.y, dirtyRect.width, dirtyRect.height);
      bufferCtx.beginPath();
      bufferCtx.rect(dirtyRect.x, dirtyRect.y, dirtyRect.width, dirtyRect.height);
      bufferCtx.clip();
    } else {
      bufferCtx.clearRect(0, 0, docWidth, docHeight);
    }
    this.renderSequence(children, allLayers, layersById, bufferCtx, docWidth, docHeight, depth + 1, dirtyRect);

    const mask = group.getMaskAlphaMask();
    if (mask) {
      bufferCtx.save();
      bufferCtx.globalCompositeOperation = 'destination-in';
      bufferCtx.drawImage(mask, 0, 0);
      bufferCtx.restore();
    }
    bufferCtx.restore();

    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = group.blendMode;
    if (dirtyRect) {
      ctx.drawImage(
        buffer,
        dirtyRect.x,
        dirtyRect.y,
        dirtyRect.width,
        dirtyRect.height,
        dirtyRect.x,
        dirtyRect.y,
        dirtyRect.width,
        dirtyRect.height
      );
    } else {
      ctx.drawImage(buffer, 0, 0);
    }
    ctx.restore();
  }

  /**
   * Helper to render a single layer with its styles (shadow, stroke, overlays) onto a context.
   */
  private static renderSingleLayer(
    layer: Layer,
    renderCanvas: HTMLCanvasElement,
    ctx: CanvasRenderingContext2D,
    opacityOverride?: number,
    blendModeOverride?: GlobalCompositeOperation,
    offsetX = 0,
    offsetY = 0
  ): void {
    const layerOpacity = opacityOverride ?? layer.opacity;
    const layerBlend = blendModeOverride ?? layer.blendMode;
    const drawX = layer.x + offsetX;
    const drawY = layer.y + offsetY;

    ctx.save();
    ctx.globalAlpha = layerOpacity;
    ctx.globalCompositeOperation = layerBlend;

    // 1. Drop Shadow Layer Style
    if (layer.styles?.dropShadow?.enabled) {
      const ds = layer.styles.dropShadow;
      ctx.save();
      ctx.shadowColor = ds.color || 'rgba(0,0,0,0.5)';
      ctx.shadowBlur = Math.max(0, ds.blur ?? 8);
      ctx.shadowOffsetX = ds.offsetX ?? 4;
      ctx.shadowOffsetY = ds.offsetY ?? 4;
      ctx.globalAlpha = layerOpacity * Math.max(0, Math.min(1, ds.opacity ?? 0.75));
      ctx.drawImage(renderCanvas, drawX, drawY);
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
      ctx.globalAlpha = layerOpacity * Math.max(0, Math.min(1, og.opacity ?? 0.8));
      ctx.drawImage(renderCanvas, drawX, drawY);
      ctx.restore();
    }

    // 3. Base Layer Image (with fillOpacity and isolated Color/Gradient Overlay + Inner Shadow)
    const fill = layer.fillOpacity !== undefined ? layer.fillOpacity : 1.0;
    const hasIsolatedStyle = Boolean(
      layer.styles?.colorOverlay?.enabled ||
      layer.styles?.gradientOverlay?.enabled ||
      layer.styles?.innerShadow?.enabled
    );
    if (fill > 0) {
      if (hasIsolatedStyle && layer.width > 0 && layer.height > 0) {
        // Isolate `source-atop` effects on a layer-sized scratch canvas so they
        // only affect this layer's pixels and never tint lower layers.
        const isoCanvas = createCanvas(layer.width, layer.height);
        const isoCtx = isoCanvas.getContext('2d');
        if (isoCtx) {
          isoCtx.drawImage(renderCanvas, 0, 0);

          if (layer.styles?.colorOverlay?.enabled) {
            const co = layer.styles.colorOverlay;
            isoCtx.save();
            isoCtx.globalCompositeOperation = 'source-atop';
            isoCtx.fillStyle = co.color || '#ff0000';
            isoCtx.globalAlpha = Math.max(0, Math.min(1, co.opacity ?? 1.0));
            isoCtx.fillRect(0, 0, layer.width, layer.height);
            isoCtx.restore();
          }

          if (layer.styles?.gradientOverlay?.enabled) {
            const go = layer.styles.gradientOverlay;
            const colors = go.colors && go.colors.length >= 2 ? go.colors : ['#3b82f6', '#9333ea'];
            const angleRad = ((go.angle ?? 90) * Math.PI) / 180;
            const cx = layer.width / 2;
            const cy = layer.height / 2;
            const length = Math.hypot(layer.width, layer.height) / 2;
            const grad = isoCtx.createLinearGradient(
              cx - Math.cos(angleRad) * length,
              cy - Math.sin(angleRad) * length,
              cx + Math.cos(angleRad) * length,
              cy + Math.sin(angleRad) * length
            );
            for (let i = 0; i < colors.length; i++) {
              grad.addColorStop(i / (colors.length - 1), colors[i]);
            }
            isoCtx.save();
            isoCtx.globalCompositeOperation = 'source-atop';
            isoCtx.fillStyle = grad;
            isoCtx.globalAlpha = Math.max(0, Math.min(1, go.opacity ?? 1.0));
            isoCtx.fillRect(0, 0, layer.width, layer.height);
            isoCtx.restore();
          }

          if (layer.styles?.innerShadow?.enabled) {
            const is = layer.styles.innerShadow;
            const shadowCanvas = this.renderInnerShadow(layer, renderCanvas);
            if (shadowCanvas) {
              isoCtx.save();
              isoCtx.globalCompositeOperation = 'source-atop';
              isoCtx.globalAlpha = Math.max(0, Math.min(1, is.opacity ?? 0.75));
              isoCtx.drawImage(shadowCanvas, 0, 0);
              isoCtx.restore();
            }
          }

          ctx.save();
          ctx.globalAlpha = layerOpacity * fill;
          ctx.drawImage(isoCanvas, drawX, drawY);
          ctx.restore();
        }
        try {
          isoCanvas.width = 0;
          isoCanvas.height = 0;
        } catch {}
      } else {
        ctx.save();
        ctx.globalAlpha = layerOpacity * fill;
        ctx.drawImage(renderCanvas, drawX, drawY);
        ctx.restore();
      }
    }

    // 4. Stroke Layer Style
    if (layer.styles?.stroke?.enabled && (layer.styles.stroke.size ?? 0) > 0) {
      const strokeCanvas = this.renderStroke(layer);
      if (strokeCanvas) {
        const size = this.clampStrokeSize(layer.styles.stroke.size);
        ctx.save();
        ctx.globalAlpha =
          layerOpacity * Math.max(0, Math.min(1, layer.styles.stroke.opacity ?? 1.0));
        ctx.drawImage(strokeCanvas, drawX - size, drawY - size);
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
      const strokeSize = this.clampStrokeSize(top.styles.stroke.size);
      topPadLeft = Math.max(topPadLeft, strokeSize);
      topPadRight = Math.max(topPadRight, strokeSize);
      topPadTop = Math.max(topPadTop, strokeSize);
      topPadBottom = Math.max(topPadBottom, strokeSize);
    }

    if (top.styles?.outerGlow?.enabled) {
      const glowBlur = Math.max(1, top.styles.outerGlow.blur ?? 12);
      topPadLeft = Math.max(topPadLeft, glowBlur);
      topPadRight = Math.max(topPadRight, glowBlur);
      topPadTop = Math.max(topPadTop, glowBlur);
      topPadBottom = Math.max(topPadBottom, glowBlur);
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

    // 3. Draw bottom layer (preserving mask & smart filters) onto mergedCanvas
    const bottomRender = bottom.getRenderCanvas();
    mCtx.drawImage(bottomRender, bottom.x - minX, bottom.y - minY);

    // 4. Draw top layer with mask, smart filters, opacity, blend mode, and all styles
    const topRender = top.getRenderCanvas();
    this.renderSingleLayer(top, topRender, mCtx, top.opacity, top.blendMode, -minX, -minY);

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
    // Bottom's mask and smart filters are now baked into the merged pixels.
    bottom.removeMask();
    bottom.filters = [];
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
