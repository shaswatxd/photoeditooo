import { Layer } from './Layer';

export interface HistoryEntry {
  id: string;
  description: string;
  timestamp: number;
  layers: Layer[];
  activeLayerId: string;
  docWidth?: number;
  docHeight?: number;
}

export class HistoryManager {
  private entries: HistoryEntry[] = [];
  private currentIndex: number = -1;
  private readonly maxEntries: number;

  constructor(maxEntries: number = 25) {
    this.maxEntries = maxEntries;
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

    // If we've undone steps, actively prune and free GPU canvases of future redo branch
    if (this.currentIndex < this.entries.length - 1) {
      const discarded = this.entries.slice(this.currentIndex + 1);
      for (const d of discarded) {
        this.destroyEntry(d);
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
    };

    this.entries.push(entry);

    // Limit maximum history stack size and free oldest canvas memory
    while (this.entries.length > this.maxEntries) {
      const oldest = this.entries.shift();
      if (oldest) {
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

  public clear(): void {
    for (const entry of this.entries) {
      this.destroyEntry(entry);
    }
    this.entries = [];
    this.currentIndex = -1;
  }

  private cloneEntry(entry: HistoryEntry): HistoryEntry {
    return {
      ...entry,
      layers: entry.layers.map((l) => l.clone(l.name, l.id)),
    };
  }
}
