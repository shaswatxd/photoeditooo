import { Layer } from './Layer';

export interface HistoryEntry {
  id: string;
  description: string;
  timestamp: number;
  layers: Layer[];
  activeLayerId: string;
  docWidth?: number;
  docHeight?: number;
  estimatedBytes?: number;
}

export interface HistoryManagerOptions {
  maxEntries?: number;
  maxMemoryBytes?: number;
  minEntries?: number;
}

export class HistoryManager {
  private entries: HistoryEntry[] = [];
  private currentIndex: number = -1;
  private readonly maxEntries: number;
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
    // Clone layers while preserving IDs to create an independent snapshot
    const clonedLayers = layers.map((l) => l.clone(l.name, l.id));

    // Calculate approximate memory bytes for this snapshot
    const estimatedBytes = clonedLayers.reduce(
      (sum, l) => sum + Math.max(1, l.width) * Math.max(1, l.height) * 4,
      0
    );

    // If we've undone steps, actively prune and free GPU canvases of future redo branch
    if (this.currentIndex < this.entries.length - 1) {
      const discarded = this.entries.slice(this.currentIndex + 1);
      for (const d of discarded) {
        this.destroyEntry(d);
        this.totalMemoryBytes -= d.estimatedBytes || 0;
      }
      this.entries = this.entries.slice(0, this.currentIndex + 1);
    }

    const entry: HistoryEntry = {
      id: 'hist_' + Math.random().toString(36).substring(2, 9),
      description,
      timestamp: Date.now(),
      layers: clonedLayers,
      activeLayerId,
      docWidth,
      docHeight,
      estimatedBytes,
    };

    this.entries.push(entry);
    this.totalMemoryBytes += estimatedBytes;

    // Adaptive eviction: prune oldest entries when exceeding maxEntries OR maxMemoryBytes (keeping at least minEntries)
    while (
      (this.entries.length > this.maxEntries ||
        (this.totalMemoryBytes > this.maxMemoryBytes && this.entries.length > this.minEntries)) &&
      this.entries.length > 1
    ) {
      const oldest = this.entries.shift();
      if (oldest) {
        this.totalMemoryBytes -= oldest.estimatedBytes || 0;
        this.destroyEntry(oldest);
      }
    }

    this.currentIndex = this.entries.length - 1;
  }

  private destroyEntry(entry: HistoryEntry): void {
    for (const l of entry.layers) {
      try {
        l.canvas.width = 0;
        l.canvas.height = 0;
      } catch {
        // Ignore mock/headless error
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

  public clear(): void {
    for (const entry of this.entries) {
      this.destroyEntry(entry);
    }
    this.entries = [];
    this.totalMemoryBytes = 0;
    this.currentIndex = -1;
  }

  private cloneEntry(entry: HistoryEntry): HistoryEntry {
    return {
      ...entry,
      layers: entry.layers.map((l) => l.clone(l.name, l.id)),
    };
  }
}
