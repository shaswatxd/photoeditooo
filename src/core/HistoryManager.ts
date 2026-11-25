import { Layer, DirtyRegion } from './Layer';
import { SelectionSnapshot } from './SelectionMask';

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
  ): void {
    // Dropping the redo branch first frees its canvases before we allocate.
    if (this.currentIndex < this.entries.length - 1) {
      const discarded = this.entries.splice(this.currentIndex + 1);
      for (const entry of discarded) {
        this.releaseEntry(entry);
      }
    }

    // In-place edits that never bumped contentVersion would otherwise be
    // mistaken for unchanged layers, and the new step would share the previous
    // step's pixels (redo then restores the old image).
    for (const layer of layers) layer.settlePixelWrites();

    const previous = this.entries[this.entries.length - 1] ?? null;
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
      patches: patches.size > 0 ? patches : undefined,
      estimatedBytes: newBytes,
    };

    this.entries.push(entry);
    this.currentIndex = this.entries.length - 1;
    this.enforceLimits();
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
