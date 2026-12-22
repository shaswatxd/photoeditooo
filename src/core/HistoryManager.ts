import { Layer, DirtyRegion } from './Layer';
import { SelectionSnapshot } from './SelectionMask';
import type { Guide } from '../types/editor';

/** Rect delta of one layer between two consecutive history entries. */
export interface PixelPatch {
  x: number;
  y: number;
  width: number;
  height: number;
  target: 'layer' | 'mask';
  /** Pixels of the rectangle before the edit (state i-1). */
  before: ImageData;
  /** Pixels of the rectangle after the edit (state i). */
  after: ImageData;
}

/** Pre-edit pixels a caller can hand over so a stroke can be stored as a rect. */
export interface PixelPatchSource {
  canvas: HTMLCanvasElement;
  target: 'layer' | 'mask';
}

export interface PushStateOptions {
  /**
   * Pre-edit pixels keyed by layer id. A painting tool that tracked its
   * footprint provides these, and the layer is then stored as one rect.
   */
  beforePixels?: Map<string, PixelPatchSource>;
  /** Snapshot of the active selection mask at this history step. */
  selection?: SelectionSnapshot;
  /** Guides as they stand after this step. */
  guides?: readonly Guide[];
  /**
   * Guides as they stood just before this step. A step that changes the canvas
   * size moves or scales the guides, so the step before it records where they
   * were and undo can put them back.
   */
  guidesBefore?: readonly Guide[];
  /**
   * Skip the push when undo could not tell the new step from the current one
   * (e.g. OK in an untouched dialog). Off by default: callers that build
   * stacks deliberately keep the plain "always record" behaviour.
   */
  skipIfUnchanged?: boolean;
}

export interface HistoryEntry {
  id: string;
  description: string;
  timestamp: number;
  layers: Layer[];
  activeLayerId: string;
  docWidth?: number;
  docHeight?: number;
  selection?: SelectionSnapshot;
  /** Guides at this step. Restored only when undo or redo changes the canvas size. */
  guides?: Guide[];
  /**
   * Per-layer rect deltas against the previous entry. A patch entry keeps the
   * previous entry's pixel buffers and describes only what changed, so a brush
   * stroke costs its bounding box instead of a whole layer copy.
   */
  patches?: Map<string, PixelPatch>;
  /**
   * Bytes of new pixel storage this entry introduced. Layers whose pixels are
   * shared with an earlier snapshot cost 0, which is what keeps a long undo
   * stack affordable.
   */
  estimatedBytes?: number;
}

export interface HistoryManagerOptions {
  maxEntries?: number;
  maxMemoryBytes?: number;
  /** Retained for API compatibility; memory pressure can always trim to 2 entries. */
  minEntries?: number;
}

type PatchSide = 'before' | 'after';

function clampRect(rect: DirtyRegion, width: number, height: number): DirtyRegion | null {
  const x = Math.max(0, Math.floor(rect.x));
  const y = Math.max(0, Math.floor(rect.y));
  const x1 = Math.min(width, Math.ceil(rect.x + rect.width));
  const y1 = Math.min(height, Math.ceil(rect.y + rect.height));
  if (x1 <= x || y1 <= y) return null;
  return { x, y, width: x1 - x, height: y1 - y, target: rect.target };
}

function readRect(source: HTMLCanvasElement | null | undefined, rect: DirtyRegion): ImageData | null {
  if (!source) return null;
  const ctx = source.getContext('2d');
  if (!ctx || typeof ctx.getImageData !== 'function') return null;
  try {
    return ctx.getImageData(rect.x, rect.y, rect.width, rect.height);
  } catch {
    return null;
  }
}

/**
 * Undo/redo stack with copy-on-write pixel storage.
 *
 * Every entry describes the whole document structurally, but pixel buffers are
 * only copied for layers whose `contentVersion` changed since the previous
 * snapshot. A visibility toggle therefore costs one small object, and painting
 * one layer costs one layer's pixels instead of the entire document.
 *
 * Painting on top of that records a *rect patch*: the tool's footprint plus the
 * pixels before and after the stroke. That keeps a long brush session at a few
 * hundred kilobytes per step instead of one full layer per step. Restoring an
 * entry replays the patches that sit between it and the nearest entry that
 * still owns real pixels for that layer, so the stored state is exact.
 */
function sameSelection(a: SelectionSnapshot, b: SelectionSnapshot | undefined): boolean {
  if (!b) return !a.active;
  if (a.active !== b.active) return false;
  if (!a.active) return true;
  if (a.type !== b.type) return false;
  if (JSON.stringify(a.rect) !== JSON.stringify(b.rect)) return false;
  if (JSON.stringify(a.points) !== JSON.stringify(b.points)) return false;
  const ma = a.maskData;
  const mb = b.maskData;
  if (!ma || !mb) return ma === mb;
  if (ma.length !== mb.length) return false;
  for (let i = 0; i < ma.length; i++) if (ma[i] !== mb[i]) return false;
  return true;
}

/** Pixel comparison is a fallback; above this size a layer simply counts as changed. */
const MAX_COMPARE_PIXELS = 12_000_000;

function canvasesMatch(a: HTMLCanvasElement | null, b: HTMLCanvasElement | null): boolean {
  if (!a || !b) return a === b;
  if (a === b) return true;
  if (a.width !== b.width || a.height !== b.height) return false;
  const ca = a.getContext('2d');
  const cb = b.getContext('2d');
  if (!ca || !cb) return false;
  const da = ca.getImageData(0, 0, a.width, a.height).data;
  const db = cb.getImageData(0, 0, b.width, b.height).data;
  if (da.length !== db.length) return false;
  // ±1 per channel: browsers read antialiased edges back slightly differently
  // over time (CPU vs GPU canvas) and premultiplied alpha rounds on write.
  for (let i = 0; i < da.length; i++) if (Math.abs(da[i] - db[i]) > 1) return false;
  return true;
}

/**
 * Dialogs with live preview write the original pixels back when nothing was
 * changed, which bumps the version without changing content. Comparing the
 * actual pixels tells those apart from a real edit.
 */
function samePixelContent(live: Layer, snapshot: Layer): boolean {
  if (live.width !== snapshot.width || live.height !== snapshot.height) return false;
  if (live.width * live.height > MAX_COMPARE_PIXELS) return false;
  if (!!live.maskCanvas !== !!snapshot.maskCanvas || live.maskEnabled !== snapshot.maskEnabled) return false;
  return canvasesMatch(live.canvas, snapshot.canvas) && canvasesMatch(live.maskCanvas, snapshot.maskCanvas);
}

export class HistoryManager {
  private entries: HistoryEntry[] = [];
  private currentIndex: number = -1;
  private maxEntries: number;
  private readonly maxMemoryBytes: number;
  private readonly minEntries: number;
  private totalMemoryBytes: number = 0;

  constructor(optionsOrMaxEntries: number | HistoryManagerOptions = 25) {
    if (typeof optionsOrMaxEntries === 'number') {
      this.maxEntries = optionsOrMaxEntries;
      this.maxMemoryBytes = 192 * 1024 * 1024; // 192 MB default budget
      this.minEntries = 3;
    } else {
      this.maxEntries = optionsOrMaxEntries.maxEntries ?? 25;
      this.maxMemoryBytes = optionsOrMaxEntries.maxMemoryBytes ?? 192 * 1024 * 1024;
      this.minEntries = optionsOrMaxEntries.minEntries ?? 3;
    }
  }

  public pushState(
    description: string,
    layers: Layer[],
    activeLayerId: string,
    docWidth?: number,
    docHeight?: number,
    options?: PushStateOptions
  ): boolean {
    // In-place edits that never bumped contentVersion would otherwise be
    // mistaken for unchanged layers, and the new step would share the previous
    // step's pixels (redo then restores the old image).
    for (const layer of layers) layer.settlePixelWrites();

    // A step that undo could not tell apart from the current one is noise:
    // pressing OK in an untouched dialog used to add one. Checked before the
    // redo branch is dropped, so a no-op never costs the user their redo.
    const current = this.entries[this.currentIndex];
    if (options?.skipIfUnchanged && current && this.isSameState(current, layers, activeLayerId, docWidth, docHeight, options)) {
      return false;
    }

    // Dropping the redo branch first frees its canvases before we allocate.
    if (this.currentIndex < this.entries.length - 1) {
      const discarded = this.entries.splice(this.currentIndex + 1);
      for (const entry of discarded) {
        this.releaseEntry(entry);
      }
    }

    const previous = this.entries[this.entries.length - 1] ?? null;
    if (previous && options?.guidesBefore) previous.guides = copyGuides(options.guidesBefore);
    const previousById = new Map<string, Layer>();
    if (previous) {
      for (const layer of previous.layers) previousById.set(layer.id, layer);
    }

    let newBytes = 0;
    const patches = new Map<string, PixelPatch>();

    const snapshotLayers = layers.map((layer) => {
      const previousLayer = previousById.get(layer.id) ?? null;
      const dirty = layer.dirtyRegion;
      const beforeSource = options?.beforePixels?.get(layer.id) ?? null;

      // A tool tracked its footprint and the caller handed us the pre-edit
      // pixels: store the rectangle instead of the whole layer.
      if (
        dirty &&
        beforeSource &&
        !layer.dirtyRegionSpansTargets &&
        beforeSource.target === dirty.target &&
        previousLayer &&
        layer.canShareGeometryWith(previousLayer)
      ) {
        const rect = clampRect(dirty, layer.width, layer.height);
        if (rect) {
          const beforeData = readRect(beforeSource.canvas, rect);
          const afterData = readRect(
            rect.target === 'mask' ? layer.maskCanvas : layer.canvas,
            rect
          );
          if (beforeData && afterData) {
            const snapshot = layer.cloneForHistory(previousLayer, true);
            // The canvas is intentionally stale: the patch carries the change,
            // so the snapshot keeps the base version. That also makes the next
            // push see a version mismatch and copy in full instead of sharing
            // pixels it no longer owns.
            patches.set(layer.id, { ...rect, before: beforeData, after: afterData });
            newBytes += rect.width * rect.height * 4 * 2;
            return snapshot;
          }
        }
      }

      const snapshot = layer.cloneForHistory(previousLayer);
      if (snapshot.canvas !== (previousLayer?.canvas ?? null)) {
        newBytes += Math.max(1, snapshot.width) * Math.max(1, snapshot.height) * 4;
        if (snapshot.maskCanvas) {
          newBytes += Math.max(1, snapshot.width) * Math.max(1, snapshot.height) * 4;
        }
      }
      return snapshot;
    });

    // The tracked regions describe this step only; a later push starts clean.
    for (const layer of layers) layer.clearDirtyRegion();

    const entry: HistoryEntry = {
      id: 'hist_' + Math.random().toString(36).substring(2, 9),
      description,
      timestamp: Date.now(),
      layers: snapshotLayers,
      activeLayerId,
      docWidth,
      docHeight,
      selection:
        options?.selection ??
        previous?.selection ?? {
          type: null,
          rect: null,
          points: [],
          active: false,
          maskData: null,
          docWidth,
          docHeight,
        },
      guides: options?.guides ? copyGuides(options.guides) : previous?.guides,
      patches: patches.size > 0 ? patches : undefined,
      estimatedBytes: newBytes,
    };

    this.entries.push(entry);
    this.currentIndex = this.entries.length - 1;
    this.enforceLimits();
    return true;
  }

  /**
   * Whether restoring `entry` would reproduce exactly the given state: same
   * layers (order, properties, pixels), active layer, size and selection.
   * Anything uncertain, such as a patched snapshot, counts as a change.
   */
  private isSameState(
    entry: HistoryEntry,
    layers: Layer[],
    activeLayerId: string,
    docWidth: number | undefined,
    docHeight: number | undefined,
    options: PushStateOptions | undefined
  ): boolean {
    if (options?.beforePixels?.size) return false;
    if (entry.activeLayerId !== activeLayerId) return false;
    if ((docWidth ?? entry.docWidth) !== entry.docWidth) return false;
    if ((docHeight ?? entry.docHeight) !== entry.docHeight) return false;
    if (entry.layers.length !== layers.length) return false;
    for (let i = 0; i < layers.length; i++) {
      const live = layers[i];
      const snapshot = entry.layers[i];
      if (snapshot.id !== live.id) return false;
      if (entry.patches?.has(live.id)) return false;
      if (!live.hasSamePixelsAs(snapshot) && !samePixelContent(live, snapshot)) return false;
      if (live.propertySignature() !== snapshot.propertySignature()) return false;
    }
    if (options?.selection && !sameSelection(options.selection, entry.selection)) return false;
    return true;
  }

  /**
   * Evicts oldest entries when the stack is too deep or the pixel budget is
   * exceeded. Memory pressure can trim down to two entries (one undo step);
   * if even that is over budget the manager reports it via `isOverBudget()`
   * instead of silently growing.
   */
  private enforceLimits(): void {
    while (this.entries.length > 1 && this.entries.length > this.maxEntries) {
      this.dropOldest();
    }

    this.totalMemoryBytes = this.computeRetainedBytes();
    const floor = Math.min(2, Math.max(1, this.minEntries));
    while (this.entries.length > floor && this.totalMemoryBytes > this.maxMemoryBytes) {
      this.dropOldest();
      this.totalMemoryBytes = this.computeRetainedBytes();
    }
  }

  private dropOldest(): void {
    if (this.entries.length === 0) return;

    // The oldest entry can be the pixel base of the next one. Bake that base
    // into the survivor before the buffers are released, so its patches still
    // resolve to real pixels.
    if (this.entries.length > 1 && this.entries[1].patches?.size) {
      const promoted = this.materialize(1);
      this.entries[1] = {
        ...this.entries[1],
        layers: promoted.layers,
        patches: undefined,
        estimatedBytes: promoted.layers.reduce(
          (sum, layer) => sum + Math.max(1, layer.width) * Math.max(1, layer.height) * 4,
          0
        ),
      };
    }

    const removed = this.entries.shift();
    if (!removed) return;
    if (this.currentIndex > 0) this.currentIndex--;
    this.releaseEntry(removed);
  }

  /** True when even the trimmed stack cannot fit the configured budget. */
  public isOverBudget(): boolean {
    return this.totalMemoryBytes > this.maxMemoryBytes;
  }

  /**
   * Sums every distinct pixel buffer still referenced by the stack, plus the
   * rect patches. Shared buffers are counted once, so the number matches real
   * retained memory rather than the sum of per-entry estimates.
   */
  private computeRetainedBytes(): number {
    const seen = new Set<HTMLCanvasElement>();
    let total = 0;
    for (const entry of this.entries) {
      for (const layer of entry.layers) {
        if (layer.canvas && !seen.has(layer.canvas)) {
          seen.add(layer.canvas);
          total += Math.max(1, layer.width) * Math.max(1, layer.height) * 4;
        }
        if (layer.maskCanvas && !seen.has(layer.maskCanvas)) {
          seen.add(layer.maskCanvas);
          total += Math.max(1, layer.width) * Math.max(1, layer.height) * 4;
        }
      }
      if (entry.patches) {
        for (const patch of entry.patches.values()) {
          total += patch.width * patch.height * 4 * 2;
        }
      }
    }
    return total;
  }

  /**
   * Frees the pixel buffers of an entry that is no longer reachable. Buffers
   * still shared with a surviving entry are kept alive.
   */
  private releaseEntry(entry: HistoryEntry): void {
    const keep = new Set<HTMLCanvasElement>();
    for (const other of this.entries) {
      for (const layer of other.layers) {
        if (layer.canvas) keep.add(layer.canvas);
        if (layer.maskCanvas) keep.add(layer.maskCanvas);
      }
    }

    for (const layer of entry.layers) {
      layer.releaseRenderCaches();
      if (layer.canvas && !keep.has(layer.canvas)) {
        try {
          layer.canvas.width = 0;
          layer.canvas.height = 0;
        } catch {
          // Mock canvas in tests
        }
      }
      if (layer.maskCanvas && !keep.has(layer.maskCanvas)) {
        try {
          layer.maskCanvas.width = 0;
          layer.maskCanvas.height = 0;
        } catch {
          // Mock canvas in tests
        }
      }
    }

    entry.patches?.clear();
  }

  /**
   * Records which layer is active at the current step. Picking a layer is not a
   * history step of its own, so without this an undo would bring back the layer
   * that was active when the step was first recorded (for a freshly opened
   * document, the top layer) instead of the one the user was working on.
   * Ignored when the layer is not part of this step.
   */
  public rememberActiveLayer(layerId: string): void {
    const entry = this.entries[this.currentIndex];
    if (!entry || entry.activeLayerId === layerId) return;
    if (!entry.layers.some((layer) => layer.id === layerId)) return;
    entry.activeLayerId = layerId;
  }

  public canUndo(): boolean {
    return this.currentIndex > 0;
  }

  public canRedo(): boolean {
    return this.currentIndex < this.entries.length - 1;
  }

  public undo(): HistoryEntry | null {
    if (!this.canUndo()) return null;
    this.currentIndex--;
    return this.materialize(this.currentIndex);
  }

  public redo(): HistoryEntry | null {
    if (!this.canRedo()) return null;
    this.currentIndex++;
    return this.materialize(this.currentIndex);
  }

  public jumpTo(index: number): HistoryEntry | null {
    if (index < 0 || index >= this.entries.length) return null;
    this.currentIndex = index;
    return this.materialize(this.currentIndex);
  }

  /**
   * A layer's exact pixels as they were at the history step `entryId`, or null
   * when the step is gone or the layer did not exist then. Used by the History brush.
   */
  public layerAtEntry(entryId: string, layerId: string): Layer | null {
    const index = this.entries.findIndex((e) => e.id === entryId);
    if (index < 0) return null;
    const snapshot = this.entries[index].layers.find((l) => l.id === layerId);
    return snapshot ? this.materializeLayer(snapshot, index) : null;
  }

  public getEntries(): HistoryEntry[] {
    return [...this.entries];
  }

  public getCurrentIndex(): number {
    return this.currentIndex;
  }

  public getTotalMemoryBytes(): number {
    return this.totalMemoryBytes;
  }

  public getMaxMemoryBytes(): number {
    return this.maxMemoryBytes;
  }

  public getMaxEntries(): number {
    return this.maxEntries;
  }

  /**
   * Changes the undo depth at runtime (Settings → History steps). Oldest
   * entries beyond the new limit are released immediately.
   */
  public setMaxEntries(maxEntries: number): void {
    const target = Math.max(1, Math.min(500, Math.floor(maxEntries) || 1));
    this.maxEntries = target;

    while (this.entries.length > this.maxEntries && this.entries.length > 1) {
      this.dropOldest();
    }

    if (this.currentIndex >= this.entries.length) {
      this.currentIndex = this.entries.length - 1;
    }

    this.totalMemoryBytes = this.computeRetainedBytes();
  }

  public clear(): void {
    const entries = this.entries;
    this.entries = [];
    this.totalMemoryBytes = 0;
    this.currentIndex = -1;
    for (const entry of entries) {
      this.releaseEntry(entry);
    }
  }

  /**
   * Builds the concrete layers for one entry: the stored structure, with the
   * pixel buffers resolved. Entries without a patch for a layer already carry
   * their pixels, so they are copied as before; a patched layer starts from the
   * nearest entry that still owns pixels and replays every patch on top.
   */
  private materialize(index: number): HistoryEntry {
    const entry = this.entries[index];
    return {
      ...entry,
      layers: entry.layers.map((snapshot) => this.materializeLayer(snapshot, index)),
    };
  }

  private materializeLayer(snapshot: Layer, index: number): Layer {
    let baseIndex = index;
    while (baseIndex > 0 && this.entries[baseIndex].patches?.has(snapshot.id)) {
      baseIndex--;
    }

    if (baseIndex === index) {
      return snapshot.clone(snapshot.name, snapshot.id);
    }

    const baseLayer = this.entries[baseIndex].layers.find((layer) => layer.id === snapshot.id);
    const materialized = snapshot.clone(snapshot.name, snapshot.id);

    if (baseLayer) {
      if (baseLayer.canvas && materialized.canvas) {
        materialized.ctx.clearRect(0, 0, materialized.width, materialized.height);
        materialized.ctx.drawImage(baseLayer.canvas, 0, 0);
      }
      if (baseLayer.maskCanvas && materialized.maskCanvas && materialized.maskCtx) {
        materialized.maskCtx.clearRect(0, 0, materialized.width, materialized.height);
        materialized.maskCtx.drawImage(baseLayer.maskCanvas, 0, 0);
      }
    }

    for (let i = baseIndex + 1; i <= index; i++) {
      const patch = this.entries[i].patches?.get(snapshot.id);
      if (patch) HistoryManager.applyPatch(materialized, patch, 'after');
    }

    return materialized;
  }

  /** Writes one side of a rect patch into a layer (or its mask). */
  public static applyPatch(layer: Layer, patch: PixelPatch, side: PatchSide): void {
    const ctx = patch.target === 'mask' ? layer.maskCtx : layer.ctx;
    if (!ctx) return;
    ctx.putImageData(patch[side], patch.x, patch.y);
  }
}

function copyGuides(guides: readonly Guide[]): Guide[] {
  return guides.map((g) => ({ ...g }));
}
