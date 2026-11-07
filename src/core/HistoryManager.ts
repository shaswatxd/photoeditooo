import { Layer } from './Layer';

export interface HistoryEntry {
  id: string;
  description: string;
  timestamp: number;
  layers: Layer[];
  activeLayerId: string;
  docWidth?: number;
  docHeight?: number;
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

/**
 * Undo/redo stack with copy-on-write pixel storage.
 *
 * Every entry describes the whole document structurally, but pixel buffers are
 * only copied for layers whose `contentVersion` changed since the previous
 * snapshot. A visibility toggle therefore costs one small object, and painting
 * one layer costs one layer's pixels instead of the entire document.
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
    docHeight?: number
  ): void {
    // Dropping the redo branch first frees its canvases before we allocate.
    if (this.currentIndex < this.entries.length - 1) {
      const discarded = this.entries.splice(this.currentIndex + 1);
      for (const entry of discarded) {
        this.releaseEntry(entry);
      }
    }

    const previous = this.entries[this.entries.length - 1] ?? null;
    const previousById = new Map<string, Layer>();
    if (previous) {
      for (const layer of previous.layers) previousById.set(layer.id, layer);
    }

    let newBytes = 0;
    const snapshotLayers = layers.map((layer) => {
      const snapshot = layer.cloneForHistory(previousById.get(layer.id) ?? null);
      if (snapshot.canvas !== (previousById.get(layer.id)?.canvas ?? null)) {
        newBytes += Math.max(1, snapshot.width) * Math.max(1, snapshot.height) * 4;
        if (snapshot.maskCanvas) {
          newBytes += Math.max(1, snapshot.width) * Math.max(1, snapshot.height) * 4;
        }
      }
      return snapshot;
    });

    const entry: HistoryEntry = {
      id: 'hist_' + Math.random().toString(36).substring(2, 9),
      description,
      timestamp: Date.now(),
      layers: snapshotLayers,
      activeLayerId,
      docWidth,
      docHeight,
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
   * Sums every distinct pixel buffer still referenced by the stack. Shared
   * buffers are counted once, so the number matches real retained memory rather
   * than the sum of per-entry estimates.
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
    return this.cloneEntry(this.entries[this.currentIndex]);
  }

  public redo(): HistoryEntry | null {
    if (!this.canRedo()) return null;
    this.currentIndex++;
    return this.cloneEntry(this.entries[this.currentIndex]);
  }

  public jumpTo(index: number): HistoryEntry | null {
    if (index < 0 || index >= this.entries.length) return null;
    this.currentIndex = index;
    return this.cloneEntry(this.entries[this.currentIndex]);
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

  private cloneEntry(entry: HistoryEntry): HistoryEntry {
    return {
      ...entry,
      layers: entry.layers.map((l) => l.clone(l.name, l.id)),
    };
  }
}
