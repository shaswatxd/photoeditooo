import { BlendMode, LayerStyles, LayerType, LayerColorLabel, AdjustmentData, TextData, TextWarpStyle, ShapeData, SmartFilter, Rect, VectorMaskData } from '../types/editor';
import { layoutCurvedText, layoutWarpedText } from '../utils/textLayout';
import { createCanvas, clampDimensions, CanvasBudgetError, getCanvasLimits } from '../utils/canvasHelper';
import { applyFilterToPixels, type FilterId } from './workers/filterJob';
import { lineEndpoints, lineLayerBox, linePadding, shapeHasFill, traceShapePath } from './shapeGeometry';

const WRITE_EPOCH = Symbol('photoeditooo.writeEpoch');
type TrackedContext = CanvasRenderingContext2D & { [WRITE_EPOCH]?: number };

/** Context methods that change pixels. */
const PIXEL_WRITING_METHODS = [
  'putImageData',
  'drawImage',
  'fillRect',
  'clearRect',
  'fill',
  'stroke',
  'fillText',
  'strokeText',
  'reset',
] as const;

/**
 * Counts pixel writes on a 2D context (idempotent). Many edits change a layer
 * in place with `putImageData`/`drawImage` and never call
 * `invalidateRenderCache()`; history then shared the *previous* step's pixels
 * for the new step, so redo restored the old image. Counting writes lets
 * `settlePixelWrites()` catch every such edit without touching each call site.
 */
export function trackContextWrites<T extends CanvasRenderingContext2D | null>(ctx: T): T {
  if (!ctx) return ctx;
  const tracked = ctx as TrackedContext;
  if (tracked[WRITE_EPOCH] !== undefined) return ctx;
  tracked[WRITE_EPOCH] = 0;
  const methods = ctx as unknown as Record<string, unknown>;
  for (const name of PIXEL_WRITING_METHODS) {
    const original = methods[name];
    if (typeof original !== 'function') continue;
    Object.defineProperty(ctx, name, {
      configurable: true,
      writable: true,
      value: (...args: unknown[]) => {
        tracked[WRITE_EPOCH] = (tracked[WRITE_EPOCH] ?? 0) + 1;
        return (original as (...a: unknown[]) => unknown).apply(ctx, args);
      },
    });
  }
  return ctx;
}

function writeEpoch(ctx: CanvasRenderingContext2D | null): number {
  return ctx ? ((ctx as TrackedContext)[WRITE_EPOCH] ?? 0) : 0;
}

export interface LayerOptions {
  id?: string;
  name: string;
  width: number;
  height: number;
  type?: LayerType;
  visible?: boolean;
  locked?: boolean;
  lockTransparent?: boolean;
  lockPixels?: boolean;
  lockPosition?: boolean;
  opacity?: number;
  blendMode?: BlendMode;
  x?: number;
  y?: number;
  styles?: LayerStyles;
  fillOpacity?: number;
  isGroup?: boolean;
  groupId?: string | null;
  expanded?: boolean;
  clippingMask?: boolean;
  colorLabel?: LayerColorLabel;
  maskEnabled?: boolean;
  adjustment?: AdjustmentData;
  textData?: TextData;
  shapeData?: ShapeData;
  /** Non-destructive filter stack, applied when the layer is composited. */
  filters?: SmartFilter[];
  vectorMask?: VectorMaskData | null;
  /**
   * History snapshots reuse the pixel buffers of an identical earlier snapshot
   * instead of copying them. Only set by `cloneForHistory`.
   */
  sharedPixelsFrom?: Layer;
}

/**
 * Rectangle a painting tool touched during one history step, in layer-local
 * pixels. `target` records whether the layer canvas or its mask was painted.
 */
export interface DirtyRegion {
  x: number;
  y: number;
  width: number;
  height: number;
  target: 'layer' | 'mask';
}

/**
 * Copies adjustment parameters without destroying typed arrays.
 *
 * `JSON.parse(JSON.stringify(...))` turns a curve LUT (`Uint8Array`) into a
 * `{"0":…}` object, which silently turned an exported curve into the identity
 * curve. Plain objects and arrays are still copied deeply; byte tables are
 * copied as bytes.
 */
export function cloneAdjustmentData(adjustment?: AdjustmentData): AdjustmentData | undefined {
  if (!adjustment) return undefined;

  const params: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(adjustment.params || {})) {
    if (value instanceof Uint8Array) {
      params[key] = new Uint8Array(value);
    } else if (value instanceof Uint8ClampedArray) {
      params[key] = new Uint8ClampedArray(value);
    } else if (Array.isArray(value)) {
      params[key] = value.map((entry) =>
        entry && typeof entry === 'object' ? { ...(entry as Record<string, unknown>) } : entry
      );
    } else if (value && typeof value === 'object') {
      params[key] = { ...(value as Record<string, unknown>) };
    } else {
      params[key] = value;
    }
  }

  return { type: adjustment.type, params };
}

export class Layer {
  public readonly id: string;
  public name: string;
  public width: number;
  public height: number;
  public type: LayerType;
  public visible: boolean;
  public locked: boolean;
  public lockTransparent: boolean;
  public lockPixels: boolean;
  public lockPosition: boolean;
  public opacity: number;
  public fillOpacity: number;
  public blendMode: BlendMode;
  public x: number;
  public y: number;
  public styles: LayerStyles;
  public isGroup: boolean;
  public groupId: string | null;
  public expanded: boolean;
  public clippingMask: boolean;
  public colorLabel: LayerColorLabel;
  public maskEnabled: boolean;
  public maskCanvas: HTMLCanvasElement | null = null;
  private _maskCtx: CanvasRenderingContext2D | null = null;
  public get maskCtx(): CanvasRenderingContext2D | null {
    return this._maskCtx;
  }
  public set maskCtx(value: CanvasRenderingContext2D | null) {
    this._maskCtx = trackContextWrites(value);
  }
  public editingTarget: 'layer' | 'mask' = 'layer';
  public adjustment?: AdjustmentData;
  public textData?: TextData;
  public shapeData?: ShapeData;
  /** Non-destructive filter stack, applied in order before the layer mask. */
  public filters: SmartFilter[] = [];
  /** Original full-resolution pixel source for non-destructive Smart Object transforms. */
  public smartSourceCanvas: HTMLCanvasElement | null = null;
  public canvas: HTMLCanvasElement;
  private _ctx!: CanvasRenderingContext2D;
  /** Every context assigned here is write-tracked, whoever assigns it. */
  public get ctx(): CanvasRenderingContext2D {
    return this._ctx;
  }
  public set ctx(value: CanvasRenderingContext2D) {
    this._ctx = trackContextWrites(value);
  }
  /** Write counts (and the contexts they belong to) that `contentVersion` already reflects. */
  private settledCtx: CanvasRenderingContext2D | null = null;
  private settledEpoch = 0;
  private settledMaskCtx: CanvasRenderingContext2D | null = null;
  private settledMaskEpoch = 0;

  /**
   * Bumped whenever pixel or mask content changes. Cached render buffers are
   * keyed on this value so a stale mask can never be reused after an edit.
   */
  public contentVersion = 0;
  /** Vector mask, rendered into maskCanvas by core/vectorMask.ts. */
  public vectorMask: VectorMaskData | null = null;
  private maskAlphaCanvas: HTMLCanvasElement | null = null;
  private maskAlphaVersion = -1;
  /** Reused composite buffer for masked layers (never handed to callers to keep). */
  private renderTarget: HTMLCanvasElement | null = null;
  /** Cached result of the smart-filter stack, keyed on contentVersion + stack. */
  private filteredCanvas: HTMLCanvasElement | null = null;
  private filteredKey = '';
  /**
   * The canvas that `contentVersion` describes. When a code path swaps the
   * canvas without invalidating the cache the two diverge, and history refuses
   * to share pixels instead of trusting a stale version.
   */
  private contentCanvas: HTMLCanvasElement | null = null;

  /**
   * Documents above this size skip the alpha-mask cache to bound memory. The
   * threshold sits above 4096x4096 so the common large-document case is still
   * cached instead of re-running a full luminance pass every animation frame.
   */
  private static readonly MASK_CACHE_MAX_PIXELS = 64_000_000;

  constructor(options: LayerOptions) {
    this.id = options.id || 'layer_' + Math.random().toString(36).substring(2, 9);
    this.name = options.name;
    const clamped = clampDimensions(options.width, options.height);
    this.width = clamped.width;
    this.height = clamped.height;
    this.type = options.type || (options.isGroup ? 'group' : options.adjustment ? 'adjustment' : options.textData ? 'text' : 'raster');
    this.visible = options.visible ?? true;
    this.locked = options.locked ?? false;
    this.lockTransparent = options.lockTransparent ?? false;
    this.lockPixels = options.lockPixels ?? false;
    this.lockPosition = options.lockPosition ?? false;
    this.opacity = Math.max(0, Math.min(1, options.opacity ?? 1.0));
    this.fillOpacity = Math.max(0, Math.min(1, options.fillOpacity ?? 1.0));
    this.blendMode = options.blendMode ?? 'source-over';
    this.x = options.x ?? 0;
    this.y = options.y ?? 0;
    this.styles = options.styles ? JSON.parse(JSON.stringify(options.styles)) : {};
    this.isGroup = options.isGroup ?? (this.type === 'group');
    this.groupId = options.groupId ?? null;
    this.expanded = options.expanded ?? true;
    this.clippingMask = options.clippingMask ?? false;
    this.colorLabel = options.colorLabel ?? 'none';
    this.maskEnabled = options.maskEnabled ?? true;
    this.adjustment = cloneAdjustmentData(options.adjustment);
    this.textData = options.textData ? JSON.parse(JSON.stringify(options.textData)) : undefined;
    this.shapeData = options.shapeData ? { ...options.shapeData } : undefined;
    this.filters = options.filters ? options.filters.map((filter) => ({ ...filter })) : [];
    this.vectorMask = copyVectorMask(options.vectorMask);

    const shared = options.sharedPixelsFrom;
    if (
      shared &&
      shared.canvas &&
      shared.canvas.width === this.width &&
      shared.canvas.height === this.height
    ) {
      // Adopt the identical pixel buffers. History snapshots are read-only, so
      // sharing them keeps undo depth without duplicating every layer.
      this.canvas = shared.canvas;
      const sharedCtx = this.canvas.getContext('2d');
      if (!sharedCtx) {
        throw new CanvasBudgetError(this.width, this.height, getCanvasLimits().totalBudgetBytes, 'layer');
      }
      this.ctx = sharedCtx;
      if (shared.maskCanvas) {
        this.maskCanvas = shared.maskCanvas;
        this.maskCtx = shared.maskCanvas.getContext('2d');
      }
      this.maskEnabled = shared.maskEnabled;
      this.contentVersion = shared.contentVersion;
      this.contentCanvas = shared.canvas;
      this.smartSourceCanvas = shared.smartSourceCanvas;
      this.markWritesSettled();
      return;
    }

    this.canvas = createCanvas(this.width, this.height);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new CanvasBudgetError(this.width, this.height, getCanvasLimits().totalBudgetBytes, 'layer');
    }
    this.ctx = ctx;
    this.contentCanvas = this.canvas;

    if (this.type === 'text' && this.textData) {
      this.renderTextLayer();
    } else if (this.type === 'shape' && this.shapeData) {
      this.renderShapeLayer();
    }
    this.markWritesSettled();
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
  }

  public setOpacity(opacity: number): void {
    this.opacity = Math.max(0, Math.min(1, opacity));
  }

  public setFillOpacity(fill: number): void {
    this.fillOpacity = Math.max(0, Math.min(1, fill));
  }

  public setBlendMode(blendMode: BlendMode): void {
    this.blendMode = blendMode;
  }

  public setLocked(locked: boolean): void {
    this.locked = locked;
  }

  public setLockTransparent(lock: boolean): void {
    this.lockTransparent = lock;
  }

  public setLockPixels(lock: boolean): void {
    this.lockPixels = lock;
  }

  public setLockPosition(lock: boolean): void {
    this.lockPosition = lock;
  }

  public setPosition(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }

  public setClippingMask(clip: boolean): void {
    this.clippingMask = clip;
  }

  public setColorLabel(label: LayerColorLabel): void {
    this.colorLabel = label;
  }

  public setEditingTarget(target: 'layer' | 'mask'): void {
    this.editingTarget = target;
  }

  /** Invalidates cached compositing buffers after any pixel or mask edit. */
  public invalidateRenderCache(fromSettle = false): void {
    this.contentVersion++;
    this.contentCanvas = this.canvas;
    this.maskAlphaCanvas = null;
    this.maskAlphaVersion = -1;
    if (!fromSettle) {
      this.viewportDirtyRegion = null;
      this.viewportDirtyFull = true;
    }
    this.markWritesSettled();
  }

  /**
   * Like `invalidateRenderCache`, for an edit whose area is reported with
   * `markStamp` / `markSegment` / `markPixelsDirty`: the viewport then repaints
   * only that area. Painting tools call this for every dab; the full version
   * made each brush frame re-composite every layer of the document.
   */
  public invalidateRegionEdit(): void {
    this.invalidateRenderCache(true);
  }

  /** Records that `contentVersion` describes everything written so far. */
  private markWritesSettled(): void {
    this.settledCtx = this._ctx;
    this.settledEpoch = writeEpoch(this._ctx);
    this.settledMaskCtx = this._maskCtx;
    this.settledMaskEpoch = writeEpoch(this._maskCtx);
  }

  /**
   * Bumps `contentVersion` if pixels or mask were written since it was last
   * bumped. Called before anything that trusts the version (history sharing,
   * autosave encoding). Returns true when the version changed.
   */
  public settlePixelWrites(): boolean {
    if (
      this.settledCtx === this._ctx &&
      this.settledEpoch === writeEpoch(this._ctx) &&
      this.settledMaskCtx === this._maskCtx &&
      this.settledMaskEpoch === writeEpoch(this._maskCtx)
    ) {
      return false;
    }
    this.invalidateRenderCache(true);
    return true;
  }

  /**
   * Pixel region a tool has touched since the last history push, in layer-local
   * pixels. Painting tools expand it through `markPixelsDirty` so the history
   * manager can store one rectangle instead of copying the whole layer.
   *
   * `null` means "nothing tracked": the history manager then falls back to a
   * full pixel copy, which is what keeps an untracked tool correct.
   */
  public dirtyRegion: DirtyRegion | null = null;

  /** Expands the tracked region to cover a dab centred on layer-local `(x, y)`. */
  public markStamp(x: number, y: number, radius: number, target: 'layer' | 'mask' = 'layer'): void {
    const r = Math.max(0.5, radius);
    this.markPixelsDirty(x - r, y - r, r * 2, r * 2, target);
  }

  /** Expands the tracked region to cover a brush segment of the given width. */
  public markSegment(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    width: number,
    target: 'layer' | 'mask' = 'layer'
  ): void {
    const half = Math.max(0.5, width / 2);
    const minX = Math.min(x0, x1) - half;
    const minY = Math.min(y0, y1) - half;
    this.markPixelsDirty(
      minX,
      minY,
      Math.abs(x1 - x0) + half * 2,
      Math.abs(y1 - y0) + half * 2,
      target
    );
  }

  /**
   * Pixel region touched since the last viewport repaint frame, in layer-local
   * pixels. Separate from `dirtyRegion` (which spans a whole stroke for undo).
   */
  public viewportDirtyRegion: Rect | null = null;
  private viewportDirtyFull = false;

  /**
   * Returns and clears the per-frame dirty region. Returns `null` when a full
   * repaint is required (e.g. non-brush mutation or untracked pixel write).
   */
  public consumeViewportDirtyRegion(): Rect | null {
    const region = this.viewportDirtyFull ? null : this.viewportDirtyRegion;
    this.viewportDirtyRegion = null;
    this.viewportDirtyFull = false;
    return region;
  }

  public clearViewportDirtyRegion(): void {
    this.viewportDirtyRegion = null;
    this.viewportDirtyFull = false;
  }

  /** Adds a rectangle (layer-local, unclamped) to the tracked region. */
  public markPixelsDirty(
    x: number,
    y: number,
    width: number,
    height: number,
    target: 'layer' | 'mask' = 'layer'
  ): void {
    if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(width) || !Number.isFinite(height)) {
      return;
    }

    const x0 = Math.max(0, Math.floor(Math.min(x, x + width)));
    const y0 = Math.max(0, Math.floor(Math.min(y, y + height)));
    const x1 = Math.min(this.width, Math.ceil(Math.max(x, x + width)));
    const y1 = Math.min(this.height, Math.ceil(Math.max(y, y + height)));
    if (x1 <= x0 || y1 <= y0) return;

    if (!this.viewportDirtyFull) {
      const vp = this.viewportDirtyRegion;
      if (!vp) {
        this.viewportDirtyRegion = { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
      } else {
        const vx0 = Math.min(vp.x, x0);
        const vy0 = Math.min(vp.y, y0);
        const vx1 = Math.max(vp.x + vp.width, x1);
        const vy1 = Math.max(vp.y + vp.height, y1);
        vp.x = vx0;
        vp.y = vy0;
        vp.width = vx1 - vx0;
        vp.height = vy1 - vy0;
      }
    }

    const current = this.dirtyRegion;
    if (!current || current.target !== target) {
      // Two different targets in one push cannot be expressed as one rectangle;
      // widen to the whole layer so the fallback path stays correct.
      if (current && current.target !== target) {
        this.dirtyRegion = { x: 0, y: 0, width: this.width, height: this.height, target: 'layer' };
        this.dirtyRegionSpansTargets = true;
        return;
      }
      this.dirtyRegion = { x: x0, y: y0, width: x1 - x0, height: y1 - y0, target };
      return;
    }

    const nx0 = Math.min(current.x, x0);
    const ny0 = Math.min(current.y, y0);
    const nx1 = Math.max(current.x + current.width, x1);
    const ny1 = Math.max(current.y + current.height, y1);
    current.x = nx0;
    current.y = ny0;
    current.width = nx1 - nx0;
    current.height = ny1 - ny0;
  }

  /** True when a stroke touched both the layer and its mask in one history step. */
  public dirtyRegionSpansTargets = false;

  public clearDirtyRegion(): void {
    this.dirtyRegion = null;
    this.dirtyRegionSpansTargets = false;
  }

  public addMask(fillWhite: boolean = true): void {
    this.maskCanvas = createCanvas(this.width, this.height);
    const mctx = this.maskCanvas.getContext('2d');
    if (!mctx) return;
    this.maskCtx = mctx;
    this.maskEnabled = true;
    this.editingTarget = 'mask';
    mctx.fillStyle = fillWhite ? '#ffffff' : '#000000';
    mctx.fillRect(0, 0, this.width, this.height);
    this.invalidateRenderCache();
  }

  public removeMask(): void {
    this.maskCanvas = null;
    this.maskCtx = null;
    this.maskEnabled = false;
    this.editingTarget = 'layer';
    this.invalidateRenderCache();
  }

  public setMaskEnabled(enabled: boolean): void {
    this.maskEnabled = enabled;
    this.invalidateRenderCache();
  }

  public invertMask(): void {
    if (!this.maskCanvas || !this.maskCtx) return;
    const imgData = this.maskCtx.getImageData(0, 0, this.width, this.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      d[i] = 255 - d[i];
      d[i + 1] = 255 - d[i + 1];
      d[i + 2] = 255 - d[i + 2];
    }
    this.maskCtx.putImageData(imgData, 0, 0);
    this.invalidateRenderCache();
  }

  /**
   * Applies the enabled smart filters to a copy of the layer pixels, cached on
   * `contentVersion` + the stack definition. Returns the raw canvas when the
   * stack is empty, so the unfiltered path costs nothing.
   */
  public getFilteredCanvas(): HTMLCanvasElement {
    const active = this.filters.filter((filter) => filter.enabled);
    if (active.length === 0) return this.canvas;

    const key = `${this.contentVersion}|${active
      .map((filter) => `${filter.filter}:${JSON.stringify(filter.params)}`)
      .join(';')}`;
    if (
      this.filteredCanvas &&
      this.filteredKey === key &&
      this.filteredCanvas.width === this.width &&
      this.filteredCanvas.height === this.height
    ) {
      return this.filteredCanvas;
    }

    const canvas = createCanvas(this.width, this.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return this.canvas;

    ctx.drawImage(this.canvas, 0, 0);

    try {
      const imageData = ctx.getImageData(0, 0, this.width, this.height);
      for (const filter of active) {
        applyFilterToPixels(
          imageData.data,
          this.width,
          this.height,
          filter.filter as FilterId,
          filter.params
        );
      }
      ctx.putImageData(imageData, 0, 0);
    } catch {
      // Tainted or headless canvas: show the unfiltered pixels rather than nothing.
      return this.canvas;
    }

    this.filteredCanvas = canvas;
    this.filteredKey = key;
    return canvas;
  }

  /** Replaces the smart-filter stack and invalidates cached composites. */
  public setFilters(filters: SmartFilter[]): void {
    this.filters = filters.map((filter) => ({ ...filter, params: { ...filter.params } }));
    // A stack change does not touch the layer's own pixels, so contentVersion is
    // deliberately left alone: history can keep sharing the pixel buffer.
    this.filteredCanvas = null;
    this.filteredKey = '';
  }

  public addFilter(filter: SmartFilter): void {
    this.setFilters([...this.filters, filter]);
  }

  /** Replaces one filter's parameters, keeping its id, name and enabled state. */
  public updateFilterParams(filterId: string, params: Record<string, number | undefined>): void {
    this.setFilters(
      this.filters.map((filter) =>
        filter.id === filterId ? { ...filter, params: { ...filter.params, ...params } } : filter
      )
    );
  }

  public setFilterEnabled(filterId: string, enabled: boolean): void {
    this.setFilters(
      this.filters.map((filter) => (filter.id === filterId ? { ...filter, enabled } : filter))
    );
  }

  public clearFilters(): void {
    this.setFilters([]);
  }

  /** The cached alpha mask used for masking, exposed for group compositing. */
  public getMaskAlphaMask(): HTMLCanvasElement | null {
    if (!this.maskCanvas || !this.maskEnabled) return null;
    return this.getMaskAlphaCanvas();
  }

  /**
   * Renders the layer's pixel content with its smart filters and mask applied.
   * If neither exists, returns layer.canvas directly.
   *
   * The mask is converted once into an alpha-only canvas (cached until the next
   * edit) and applied with `destination-in`, which avoids two full-resolution
   * ImageData round-trips on every composite.
   */
  public getRenderCanvas(): HTMLCanvasElement {
    const source = this.getFilteredCanvas();

    if (!this.maskCanvas || !this.maskEnabled) {
      return source;
    }

    const alphaMask = this.getMaskAlphaCanvas();
    if (!alphaMask) {
      return this.canvas;
    }

    if (
      !this.renderTarget ||
      this.renderTarget.width !== this.width ||
      this.renderTarget.height !== this.height
    ) {
      this.renderTarget = createCanvas(this.width, this.height);
    }

    const outCtx = this.renderTarget.getContext('2d');
    if (!outCtx) return source;

    // The buffer is reused across composites: clear it and re-apply the mask
    // instead of allocating a new full-resolution canvas every animation frame.
    outCtx.clearRect(0, 0, this.width, this.height);
    outCtx.save();
    outCtx.globalCompositeOperation = 'source-over';
    outCtx.drawImage(source, 0, 0);
    outCtx.globalCompositeOperation = 'destination-in';
    outCtx.drawImage(alphaMask, 0, 0);
    outCtx.restore();
    return this.renderTarget;
  }

  /**
   * Builds (and caches) a canvas whose alpha channel is the mask luminance.
   * Mask painting is black/white/grey on an opaque canvas, so luminance is the
   * only usable channel for clipping.
   */
  private getMaskAlphaCanvas(): HTMLCanvasElement | null {
    if (!this.maskCanvas || !this.maskCtx) return null;
    if (
      this.maskAlphaCanvas &&
      this.maskAlphaVersion === this.contentVersion &&
      this.maskAlphaCanvas.width === this.width &&
      this.maskAlphaCanvas.height === this.height
    ) {
      return this.maskAlphaCanvas;
    }

    if (this.width * this.height > Layer.MASK_CACHE_MAX_PIXELS) {
      return this.buildMaskAlphaCanvas();
    }

    const built = this.buildMaskAlphaCanvas();
    if (built) {
      this.maskAlphaCanvas = built;
      this.maskAlphaVersion = this.contentVersion;
    }
    return built;
  }

  private buildMaskAlphaCanvas(): HTMLCanvasElement | null {
    if (!this.maskCtx) return null;
    const alphaCanvas = createCanvas(this.width, this.height);
    const alphaCtx = alphaCanvas.getContext('2d');
    if (!alphaCtx) return null;

    try {
      const maskData = this.maskCtx.getImageData(0, 0, this.width, this.height);
      const out = alphaCtx.createImageData(this.width, this.height);
      const src = maskData.data;
      const dst = out.data;

      for (let i = 0; i < src.length; i += 4) {
        const luminance = src[i] * 0.299 + src[i + 1] * 0.587 + src[i + 2] * 0.114;
        dst[i] = 0;
        dst[i + 1] = 0;
        dst[i + 2] = 0;
        dst[i + 3] = Math.round(luminance * (src[i + 3] / 255));
      }

      alphaCtx.putImageData(out, 0, 0);
      return alphaCanvas;
    } catch {
      return null;
    }
  }

  public resize(newWidth: number, newHeight: number): void {
    const clamped = clampDimensions(newWidth, newHeight);
    if (clamped.width === this.width && clamped.height === this.height) return;

    const oldCanvas = this.canvas;
    const newCanvas = createCanvas(clamped.width, clamped.height);
    const newCtx = newCanvas.getContext('2d');

    if (newCtx) {
      newCtx.drawImage(oldCanvas, 0, 0);
      this.canvas = newCanvas;
      this.ctx = newCtx;
      this.width = clamped.width;
      this.height = clamped.height;
      this.invalidateRenderCache();
    }

    if (this.maskCanvas) {
      const oldMask = this.maskCanvas;
      const newMask = createCanvas(clamped.width, clamped.height);
      const newMCtx = newMask.getContext('2d');
      if (newMCtx) {
        newMCtx.fillStyle = '#ffffff';
        newMCtx.fillRect(0, 0, clamped.width, clamped.height);
        newMCtx.drawImage(oldMask, 0, 0);
        this.maskCanvas = newMask;
        this.maskCtx = newMCtx;
      }
    }
  }

  /**
   * Resamples (scales) the layer content to new dimensions using bilinear or nearest-neighbor filtering.
   */
  public resample(newWidth: number, newHeight: number, quality: 'bilinear' | 'nearest' = 'bilinear'): void {
    const clamped = clampDimensions(newWidth, newHeight);
    if (clamped.width === this.width && clamped.height === this.height) return;

    const oldW = this.width;
    const oldH = this.height;
    const oldCanvas = this.canvas;
    const newCanvas = createCanvas(clamped.width, clamped.height);
    const newCtx = newCanvas.getContext('2d');

    if (newCtx) {
      newCtx.imageSmoothingEnabled = quality !== 'nearest';
      newCtx.imageSmoothingQuality = 'high';
      newCtx.drawImage(oldCanvas, 0, 0, oldW, oldH, 0, 0, clamped.width, clamped.height);
      this.canvas = newCanvas;
      this.ctx = newCtx;
      this.width = clamped.width;
      this.height = clamped.height;
      this.invalidateRenderCache();
    }

    if (this.maskCanvas) {
      const oldMask = this.maskCanvas;
      const newMask = createCanvas(clamped.width, clamped.height);
      const newMCtx = newMask.getContext('2d');
      if (newMCtx) {
        newMCtx.imageSmoothingEnabled = quality !== 'nearest';
        newMCtx.imageSmoothingQuality = 'high';
        newMCtx.drawImage(oldMask, 0, 0, oldW, oldH, 0, 0, clamped.width, clamped.height);
        this.maskCanvas = newMask;
        this.maskCtx = newMCtx;
      }
    }

    if (this.type === 'text' && this.textData) {
      const scaleY = clamped.height / (oldH || 1);
      this.textData.fontSize = Math.max(6, Math.round(this.textData.fontSize * scaleY));
      this.renderTextLayer();
    }
  }

  public clear(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
    this.invalidateRenderCache();
  }

  /**
   * Updates a vector shape definition and re-renders it at full resolution.
   */
  public setShapeData(patch: Partial<ShapeData>): void {
    if (!this.shapeData) return;
    const previous = this.shapeData;
    this.shapeData = { ...previous, ...patch };
    this.type = 'shape';
    if (
      this.shapeData.kind === 'line' &&
      previous.kind === 'line' &&
      linePadding(this.shapeData.strokeWidth) !== linePadding(previous.strokeWidth)
    ) {
      // Keep the line's end points where they are and grow or shrink the box
      // around them, so a thicker stroke never gets its caps clipped.
      const ends = lineEndpoints(previous, this.width, this.height);
      const box = lineLayerBox(
        this.x + ends.x1,
        this.y + ends.y1,
        this.x + ends.x2,
        this.y + ends.y2,
        this.shapeData.strokeWidth
      );
      this.x = box.x;
      this.y = box.y;
      this.resize(box.width, box.height);
    }
    this.renderShapeLayer();
  }

  /**
   * Re-draws a vector shape layer from its geometry. Because the definition is
   * kept as data, editing fill/stroke/radius stays crisp at any size instead of
   * degrading raster pixels.
   */
  public renderShapeLayer(): void {
    if (this.type !== 'shape' || !this.shapeData) return;
    const ctx = this.ctx;
    const { kind, fill, stroke, strokeWidth } = this.shapeData;

    ctx.clearRect(0, 0, this.width, this.height);

    ctx.save();
    ctx.beginPath();
    if (!traceShapePath(ctx, this.shapeData, this.width, this.height)) {
      ctx.restore();
      this.invalidateRenderCache();
      return;
    }

    if (shapeHasFill(kind) && fill && fill !== 'transparent') {
      ctx.fillStyle = fill;
      ctx.fill();
    }
    if (strokeWidth > 0 && stroke && stroke !== 'transparent') {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = strokeWidth;
      if (kind === 'line') ctx.lineCap = 'round';
      if (kind === 'line' || kind === 'custom') ctx.lineJoin = 'round';
      ctx.stroke();
    }

    ctx.restore();
    this.invalidateRenderCache();
  }

  /**
   * Renders typography onto the layer's canvas dynamically while preserving vector editable attributes.
   */
  public renderTextLayer(): void {
    if (this.type !== 'text' || !this.textData) return;
    this.clear();
    const td = this.textData;
    const ctx = this.ctx;
    ctx.save();

    const fontStyle = `${td.italic ? 'italic ' : ''}${td.bold ? 'bold ' : ''}${td.fontSize}px ${
      td.fontFamily || 'Arial, sans-serif'
    }`;
    ctx.font = fontStyle;
    ctx.fillStyle = td.color || '#ffffff';
    ctx.textAlign = td.align || 'left';
    ctx.textBaseline = 'top';

    const hasShadow = Boolean(
      td.shadowColor &&
        ((td.shadowBlur ?? 0) > 0 || (td.shadowOffsetX ?? 0) !== 0 || (td.shadowOffsetY ?? 0) !== 0)
    );
    const hasStroke = Boolean((td.strokeWidth ?? 0) > 0);

    if (hasShadow) {
      ctx.shadowColor = td.shadowColor!;
      ctx.shadowBlur = td.shadowBlur || 0;
      ctx.shadowOffsetX = td.shadowOffsetX || 0;
      ctx.shadowOffsetY = td.shadowOffsetY || 0;
    }

    const lines = (td.text || '').split('\n');
    const lh = td.lineHeight || td.fontSize * 1.25;

    const warpStyle = td.warpStyle;
    const bend = td.warpBend ?? td.curve ?? 0;
    if (warpStyle && warpStyle !== 'none' && lines.length > 0) {
      this.renderWarpedText(
        ctx,
        lines.join(' '),
        warpStyle,
        bend,
        td.warpDistortH ?? 0,
        td.warpDistortV ?? 0
      );
      ctx.restore();
      this.invalidateRenderCache();
      return;
    }

    const curve = Math.max(-100, Math.min(100, td.curve ?? 0));
    if (curve !== 0 && lines.length > 0) {
      this.renderCurvedText(ctx, lines.join(' '), curve);
      ctx.restore();
      this.invalidateRenderCache();
      return;
    }

    let startX = 0;
    if (td.align === 'center') {
      startX = this.width / 2;
    } else if (td.align === 'right') {
      startX = this.width;
    }

    if (hasStroke && typeof ctx.strokeText === 'function') {
      ctx.strokeStyle = td.strokeColor || '#000000';
      ctx.lineWidth = td.strokeWidth!;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.miterLimit = 2;
      for (let i = 0; i < lines.length; i++) {
        ctx.strokeText(lines[i], startX, i * lh);
      }
    }

    if (hasStroke && hasShadow) {
      ctx.shadowColor = 'transparent';
    }

    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], startX, i * lh);
    }

    ctx.restore();
    this.invalidateRenderCache();
  }

  /** Lays out glyphs using the vector warp engine (arc, arch, bulge, wave, flag, circle, fisheye). */
  private renderWarpedText(
    ctx: CanvasRenderingContext2D,
    text: string,
    style: TextWarpStyle,
    bend: number,
    hDistort: number,
    vDistort: number
  ): void {
    const td = this.textData;
    if (!td) return;

    const chars = Array.from(text);
    if (chars.length === 0) return;

    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const glyphs = layoutWarpedText(
      chars,
      widths,
      style,
      bend,
      hDistort,
      vDistort,
      this.width / 2,
      this.height / 2,
      td.fontSize
    );
    if (glyphs.length === 0) return;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    const hasStroke = Boolean((td.strokeWidth ?? 0) > 0);
    const hasShadow = Boolean(
      td.shadowColor &&
        ((td.shadowBlur ?? 0) > 0 || (td.shadowOffsetX ?? 0) !== 0 || (td.shadowOffsetY ?? 0) !== 0)
    );

    if (hasStroke && typeof ctx.strokeText === 'function') {
      ctx.strokeStyle = td.strokeColor || '#000000';
      ctx.lineWidth = td.strokeWidth!;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.miterLimit = 2;
      for (const glyph of glyphs) {
        ctx.save();
        ctx.translate(glyph.x, glyph.y);
        ctx.rotate(glyph.rotation);
        if (glyph.scaleX !== 1 || glyph.scaleY !== 1) {
          ctx.scale(glyph.scaleX, glyph.scaleY);
        }
        ctx.strokeText(glyph.char, -glyph.width / 2, 0);
        ctx.restore();
      }
    }

    if (hasStroke && hasShadow) {
      ctx.shadowColor = 'transparent';
    }

    for (const glyph of glyphs) {
      ctx.save();
      ctx.translate(glyph.x, glyph.y);
      ctx.rotate(glyph.rotation);
      if (glyph.scaleX !== 1 || glyph.scaleY !== 1) {
        ctx.scale(glyph.scaleX, glyph.scaleY);
      }
      ctx.fillText(glyph.char, -glyph.width / 2, 0);
      ctx.restore();
    }
  }

  /** Lays out glyphs along a circular arc (curved text). */
  private renderCurvedText(ctx: CanvasRenderingContext2D, text: string, curve: number): void {
    const td = this.textData;
    if (!td) return;

    const chars = Array.from(text);
    if (chars.length === 0) return;

    const widths = chars.map((ch) => ctx.measureText(ch).width);
    const glyphs = layoutCurvedText(chars, widths, curve, this.width / 2, this.height / 2);
    if (glyphs.length === 0) return;

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    const hasStroke = Boolean((td.strokeWidth ?? 0) > 0);
    const hasShadow = Boolean(
      td.shadowColor &&
        ((td.shadowBlur ?? 0) > 0 || (td.shadowOffsetX ?? 0) !== 0 || (td.shadowOffsetY ?? 0) !== 0)
    );

    if (hasStroke && typeof ctx.strokeText === 'function') {
      ctx.strokeStyle = td.strokeColor || '#000000';
      ctx.lineWidth = td.strokeWidth!;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.miterLimit = 2;
      for (const glyph of glyphs) {
        ctx.save();
        ctx.translate(glyph.x, glyph.y);
        ctx.rotate(glyph.rotation);
        ctx.strokeText(glyph.char, -glyph.width / 2, 0);
        ctx.restore();
      }
    }

    if (hasStroke && hasShadow) {
      ctx.shadowColor = 'transparent';
    }

    for (const glyph of glyphs) {
      ctx.save();
      ctx.translate(glyph.x, glyph.y);
      ctx.rotate(glyph.rotation);
      ctx.fillText(glyph.char, -glyph.width / 2, 0);
      ctx.restore();
    }
  }

  /**
   * Updates text properties and re-renders the text layer buffer.
   */
  public setTextData(updates: Partial<TextData>): void {
    if (!this.textData) {
      this.textData = {
        text: 'Text',
        fontSize: 32,
        fontFamily: 'Arial, sans-serif',
        color: '#ffffff',
      };
    }
    this.textData = { ...this.textData, ...updates };
    this.type = 'text';
    this.renderTextLayer();
  }

  /**
   * Converts the layer into a non-destructive Smart Object, snapshotting its
   * current pixels as the immutable full-resolution transform source.
   */
  public convertToSmartObject(): void {
    if (this.type === 'group' || this.type === 'adjustment') return;
    if (!this.smartSourceCanvas) {
      const src = createCanvas(this.width, this.height);
      const sCtx = src.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(this.canvas, 0, 0);
      }
      this.smartSourceCanvas = src;
    }
    this.type = 'smart-object';
    this.textData = undefined;
    this.shapeData = undefined;
  }

  /**
   * Restores a Smart Object's live canvas back to its immutable full-resolution
   * source dimensions (centered on its current position).
   */
  public resetSmartObjectSize(): boolean {
    if (this.type !== 'smart-object' || !this.smartSourceCanvas) return false;
    const srcW = this.smartSourceCanvas.width;
    const srcH = this.smartSourceCanvas.height;
    if (srcW <= 0 || srcH <= 0) return false;

    const cx = this.x + this.width / 2;
    const cy = this.y + this.height / 2;
    const next = createCanvas(srcW, srcH);
    const nCtx = next.getContext('2d');
    if (!nCtx) return false;
    nCtx.drawImage(this.smartSourceCanvas, 0, 0);

    this.canvas = next;
    this.ctx = nCtx;
    this.width = srcW;
    this.height = srcH;
    this.x = Math.round(cx - srcW / 2);
    this.y = Math.round(cy - srcH / 2);
    this.invalidateRenderCache();
    return true;
  }

  /**
   * Replaces a Smart Object's source image while keeping masks, styles, blend
   * mode, opacity, smart filters, and current display position/size.
   */
  public replaceSmartObjectContents(source: HTMLCanvasElement | HTMLImageElement): boolean {
    if (this.type !== 'smart-object') return false;
    const srcW = 'naturalWidth' in source ? source.naturalWidth || source.width : source.width;
    const srcH = 'naturalHeight' in source ? source.naturalHeight || source.height : source.height;
    if (srcW <= 0 || srcH <= 0) return false;

    const clamped = clampDimensions(srcW, srcH);
    const nextSource = createCanvas(clamped.width, clamped.height);
    const sCtx = nextSource.getContext('2d');
    if (!sCtx) return false;
    sCtx.drawImage(source, 0, 0, clamped.width, clamped.height);

    const nextLive = createCanvas(this.width, this.height);
    const lCtx = nextLive.getContext('2d');
    if (!lCtx) return false;
    lCtx.imageSmoothingEnabled = true;
    lCtx.imageSmoothingQuality = 'high';
    lCtx.drawImage(nextSource, 0, 0, this.width, this.height);

    if (this.smartSourceCanvas) {
      try {
        this.smartSourceCanvas.width = 0;
        this.smartSourceCanvas.height = 0;
      } catch {
        // Mock canvas in tests
      }
    }
    this.smartSourceCanvas = nextSource;
    this.canvas = nextLive;
    this.ctx = lCtx;
    this.invalidateRenderCache();
    return true;
  }

  /**
   * Rasterizes text, shape, or smart object layer into ordinary pixels.
   */
  public rasterize(): void {
    this.type = 'raster';
    this.textData = undefined;
    this.shapeData = undefined;
    if (this.smartSourceCanvas) {
      try {
        this.smartSourceCanvas.width = 0;
        this.smartSourceCanvas.height = 0;
      } catch {
        // Mock canvas in tests
      }
      this.smartSourceCanvas = null;
    }
  }

  /** Every user-visible property (not pixels), for "did anything change?" checks. */
  public propertySignature(): string {
    // Only enabled effects change what is drawn; the Layer Styles dialog writes
    // every effect (disabled ones included) even when nothing was touched.
    const effectiveStyles = Object.fromEntries(
      Object.entries(this.styles ?? {}).filter(([, style]) => (style as { enabled?: boolean } | undefined)?.enabled)
    );
    return JSON.stringify({ ...this.optionsForCopy(this.id, this.name), styles: effectiveStyles });
  }

  /**
   * True when this live layer's pixels and mask are exactly what `snapshot`
   * holds, judged by version (call `settlePixelWrites()` first).
   */
  public hasSamePixelsAs(snapshot: Layer): boolean {
    return this.canSharePixelsWith(snapshot) && !this.dirtyRegion;
  }

  private optionsForCopy(id: string | undefined, name: string): LayerOptions {
    return {
      id: id || undefined,
      name,
      width: this.width,
      height: this.height,
      type: this.type,
      visible: this.visible,
      locked: this.locked,
      lockTransparent: this.lockTransparent,
      lockPixels: this.lockPixels,
      lockPosition: this.lockPosition,
      opacity: this.opacity,
      fillOpacity: this.fillOpacity,
      blendMode: this.blendMode,
      x: this.x,
      y: this.y,
      styles: this.styles,
      isGroup: this.isGroup,
      groupId: this.groupId,
      expanded: this.expanded,
      clippingMask: this.clippingMask,
      colorLabel: this.colorLabel,
      vectorMask: copyVectorMask(this.vectorMask),
      maskEnabled: this.maskEnabled,
      adjustment: cloneAdjustmentData(this.adjustment),
      textData: this.textData ? JSON.parse(JSON.stringify(this.textData)) : undefined,
      shapeData: this.shapeData ? { ...this.shapeData } : undefined,
      filters: this.filters.map((filter) => ({ ...filter, params: { ...filter.params } })),
    };
  }

  public clone(newName?: string, id?: string): Layer {
    const clone = new Layer(this.optionsForCopy(id, newName || `${this.name} copy`));

    clone.ctx.clearRect(0, 0, clone.width, clone.height);
    clone.ctx.drawImage(this.canvas, 0, 0);
    clone.contentVersion = this.contentVersion;

    if (this.smartSourceCanvas && this.smartSourceCanvas.width > 0 && this.smartSourceCanvas.height > 0) {
      const srcCopy = createCanvas(this.smartSourceCanvas.width, this.smartSourceCanvas.height);
      const sCtx = srcCopy.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(this.smartSourceCanvas, 0, 0);
      }
      clone.smartSourceCanvas = srcCopy;
    }

    if (this.maskCanvas && this.maskCtx) {
      clone.addMask(true);
      if (clone.maskCtx) {
        clone.maskCtx.clearRect(0, 0, clone.width, clone.height);
        clone.maskCtx.drawImage(this.maskCanvas, 0, 0);
        clone.maskEnabled = this.maskEnabled;
        clone.editingTarget = this.editingTarget;
        clone.contentVersion = this.contentVersion;
      }
    }

    // The copied pixels are exactly what the copied version describes.
    clone.markWritesSettled();
    return clone;
  }

  /**
   * Builds the history snapshot for this layer. When `sharedFrom` is an earlier
   * snapshot of the same layer at the same contentVersion, its pixel buffers are
   * adopted instead of copied — a property-only edit therefore costs no pixels,
   * and a one-layer paint costs one layer instead of the whole document.
   */
  public cloneForHistory(sharedFrom?: Layer | null, forceShare = false): Layer {
    if (sharedFrom && (forceShare ? this.canShareGeometryWith(sharedFrom) : this.canSharePixelsWith(sharedFrom))) {
      return new Layer({
        ...this.optionsForCopy(this.id, this.name),
        sharedPixelsFrom: sharedFrom,
      });
    }
    return this.clone(this.name, this.id);
  }

  /**
   * Geometry/mask compatibility only. Used when a snapshot deliberately keeps
   * the previous entry's pixels and describes the change as a rect patch.
   */
  public canShareGeometryWith(other: Layer): boolean {
    return (
      other !== this &&
      !!other.canvas &&
      other.width === this.width &&
      other.height === this.height &&
      other.canvas.width === this.width &&
      other.canvas.height === this.height &&
      !!other.maskCanvas === !!this.maskCanvas
    );
  }

  private canSharePixelsWith(other: Layer): boolean {
    return (
      other !== this &&
      !!other.canvas &&
      other.width === this.width &&
      other.height === this.height &&
      other.canvas.width === this.width &&
      other.canvas.height === this.height &&
      other.contentVersion === this.contentVersion &&
      // Both sides must still be describing their own current canvas.
      this.contentCanvas === this.canvas &&
      other.contentCanvas === other.canvas &&
      !!other.maskCanvas === !!this.maskCanvas &&
      other.maskEnabled === this.maskEnabled
    );
  }

  /** Drops cached composite buffers (canvas memory) without touching live pixels. */
  public releaseRenderCaches(): void {
    if (this.maskAlphaCanvas) {
      try {
        this.maskAlphaCanvas.width = 0;
        this.maskAlphaCanvas.height = 0;
      } catch {
        // Mock canvas in tests
      }
    }
    this.maskAlphaCanvas = null;
    this.maskAlphaVersion = -1;
    this.renderTarget = null;
    this.filteredCanvas = null;
    this.filteredKey = '';
  }

  /**
   * Releases the GPU/canvas memory held by layers that are about to be dropped.
   * Setting the size to zero is the only reliable way to make WebKit free a
   * canvas, so this is used when history snapshots or documents are discarded.
   */
  public static releaseCanvases(layers: readonly Layer[]): void {
    for (const layer of layers) {
      layer.releaseRenderCaches();
      try {
        if (layer.canvas && layer.canvas.width > 0) {
          layer.canvas.width = 0;
          layer.canvas.height = 0;
        }
      } catch {
        // Mock canvas in tests
      }
      try {
        if (layer.maskCanvas && layer.maskCanvas.width > 0) {
          layer.maskCanvas.width = 0;
          layer.maskCanvas.height = 0;
        }
      } catch {
        // Mock canvas in tests
      }
      try {
        if (layer.smartSourceCanvas && layer.smartSourceCanvas.width > 0) {
          layer.smartSourceCanvas.width = 0;
          layer.smartSourceCanvas.height = 0;
        }
      } catch {
        // Mock canvas in tests
      }
      layer.smartSourceCanvas = null;
    }
  }
}

function copyVectorMask(v: VectorMaskData | null | undefined): VectorMaskData | null {
  if (!v) return null;
  return {
    pathId: v.pathId,
    feather: v.feather,
    invert: v.invert,
    anchors: v.anchors.map((a) => ({
      x: a.x,
      y: a.y,
      cp1: a.cp1 ? { ...a.cp1 } : undefined,
      cp2: a.cp2 ? { ...a.cp2 } : undefined,
    })),
  };
}
