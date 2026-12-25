import { Layer } from '../Layer';
import { ProjectSerializer, type ProjectSelections } from './ProjectSerializer';

export interface AutosaveSnapshot {
  version: 1;
  savedAt: number;
  name: string;
  projectJson: string;
}

export interface AutosaveStorage {
  write(snapshot: AutosaveSnapshot): Promise<void>;
  read(): Promise<AutosaveSnapshot | null>;
  clear(): Promise<void>;
}

export interface AutosaveProjectSource extends ProjectSelections {
  /** Identifies the document across saves (used by the recent files list). */
  documentId?: string;
  /** Makes a small preview image as a data URL, when asked. */
  makeThumbnail?: () => string;
  name: string;
  width: number;
  height: number;
  layers: Layer[];
  activeLayerId?: string;
}

/** In-memory storage, used in tests and when IndexedDB is unavailable. */
export class MemoryAutosaveStorage implements AutosaveStorage {
  private snapshot: AutosaveSnapshot | null = null;

  public async write(snapshot: AutosaveSnapshot): Promise<void> {
    this.snapshot = snapshot;
  }

  public async read(): Promise<AutosaveSnapshot | null> {
    return this.snapshot;
  }

  public async clear(): Promise<void> {
    this.snapshot = null;
  }
}

const DB_NAME = 'photoeditooo';
const DB_VERSION = 1;
const STORE_NAME = 'autosave';
const SLOT_KEY = 'current';

export function isIndexedDbAvailable(): boolean {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

/** IndexedDB backed single-slot autosave storage (survives tab crashes). */
export class IndexedDbAutosaveStorage implements AutosaveStorage {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private open(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      request.onsuccess = () => {
        const db = request.result;
        db.onversionchange = () => {
          db.close();
          this.dbPromise = null;
        };
        db.onclose = () => {
          this.dbPromise = null;
        };
        resolve(db);
      };
      request.onerror = () => {
        this.dbPromise = null;
        reject(request.error ?? new Error('Failed to open autosave database'));
      };
      request.onblocked = () => {
        this.dbPromise = null;
        reject(new Error('Autosave database upgrade was blocked by another tab'));
      };
    });

    return this.dbPromise;
  }

  private async withStore<T>(
    mode: IDBTransactionMode,
    action: (store: IDBObjectStore) => IDBRequest<T>
  ): Promise<T> {
    const db = await this.open();
    return new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode);
      let result: T;
      let hasResult = false;
      const request = action(tx.objectStore(STORE_NAME));
      request.onsuccess = () => {
        result = request.result;
        hasResult = true;
      };
      request.onerror = () => reject(request.error ?? new Error('Autosave storage request failed'));
      tx.oncomplete = () => resolve(hasResult ? result : (undefined as T));
      tx.onerror = () => reject(tx.error ?? new Error('Autosave storage transaction failed'));
      tx.onabort = () => reject(tx.error ?? new Error('Autosave storage transaction aborted'));
    });
  }

  public async write(snapshot: AutosaveSnapshot): Promise<void> {
    await this.withStore('readwrite', (store) => store.put(snapshot, SLOT_KEY));
  }

  public async read(): Promise<AutosaveSnapshot | null> {
    const value = await this.withStore<AutosaveSnapshot | undefined>('readonly', (store) =>
      store.get(SLOT_KEY)
    );
    return value ?? null;
  }

  public async clear(): Promise<void> {
    await this.withStore('readwrite', (store) => store.delete(SLOT_KEY));
  }
}

export interface AutosaveOptions {
  /** How often the manager checks for unsaved work. */
  intervalMs?: number;
  /** Refuse to persist snapshots larger than this (bytes) to protect quota. */
  maxBytes?: number;
  /** Refuse to encode documents above this many layer pixels. */
  maxPixels?: number;
  onError?: (error: Error) => void;
  onSaved?: (savedAt: number) => void;
  /** Called after each snapshot is written, with the source it was made from. */
  onSnapshot?: (snapshot: AutosaveSnapshot, source: AutosaveProjectSource) => void;
  now?: () => number;
}

/**
 * Periodically serializes the live document into local storage so a browser
 * crash or accidental tab close does not destroy unsaved work. Stays entirely
 * on the user's machine: nothing is uploaded anywhere.
 */
export class AutosaveManager {
  private storage: AutosaveStorage;
  private options: Required<Pick<AutosaveOptions, 'intervalMs' | 'maxBytes'>> & AutosaveOptions;
  private timer: ReturnType<typeof setInterval> | null = null;
  private dirty = false;
  private dirtyVersion = 0;
  private saving = false;
  private getProject: (() => AutosaveProjectSource | null) | null = null;
  private lastSavedAt: number | null = null;
  private lastError: Error | null = null;
  private intervalMs: number;

  constructor(storage: AutosaveStorage, options: AutosaveOptions = {}) {
    this.storage = storage;
    this.options = {
      intervalMs: options.intervalMs ?? 20_000,
      maxBytes: options.maxBytes ?? 128 * 1024 * 1024,
      ...options,
    };
    this.intervalMs = this.options.intervalMs;
  }

  /** Changes the polling interval, restarting the timer when running. */
  public setIntervalMs(intervalMs: number): void {
    const next = Math.max(1000, Math.floor(intervalMs) || this.intervalMs);
    if (next === this.intervalMs) return;
    this.intervalMs = next;
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
      this.schedule();
    }
  }

  public getIntervalMs(): number {
    return this.intervalMs;
  }

  private schedule(): void {
    if (this.timer !== null) return;
    this.timer = setInterval(() => {
      void this.saveIfDirty();
    }, this.intervalMs);
  }

  public start(getProject: () => AutosaveProjectSource | null): void {
    this.getProject = getProject;
    this.dirty = true;
    this.schedule();
  }

  public stop(): void {
    if (this.timer !== null) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** Marks the document as changed so the next tick persists it. */
  public markDirty(): void {
    this.dirty = true;
    this.dirtyVersion++;
  }

  public isDirty(): boolean {
    return this.dirty;
  }

  public getLastSavedAt(): number | null {
    return this.lastSavedAt;
  }

  /** The most recent autosave failure, so the UI can keep showing it. */
  public getLastError(): Error | null {
    return this.lastError;
  }

  public async saveIfDirty(): Promise<boolean> {
    if (!this.dirty || this.saving) return false;
    return this.saveNow();
  }

  public async saveNow(): Promise<boolean> {
    const source = this.getProject?.();
    if (!source || source.layers.length === 0 || this.saving) return false;

    this.saving = true;
    const startVersion = this.dirtyVersion;
    try {
      // Encodes incrementally (only changed layers), asynchronously, and refuses
      // oversized documents before any PNG work starts.
      const projectJson = await ProjectSerializer.serializeAsync(
        {
          name: source.name,
          width: source.width,
          height: source.height,
          layers: source.layers,
          activeLayerId: source.activeLayerId,
          selection: source.selection,
          savedSelections: source.savedSelections,
        },
        { maxPixels: this.options.maxPixels }
      );

      if (projectJson.length > this.options.maxBytes) {
        const error = new Error(
          `Document is too large to autosave (${Math.round(projectJson.length / (1024 * 1024))} MB). Export a project file to keep your work.`
        );
        this.lastError = error;
        this.options.onError?.(error);
        if (this.dirtyVersion === startVersion) this.dirty = false;
        return false;
      }

      const savedAt = (this.options.now ?? Date.now)();
      const snapshot: AutosaveSnapshot = { version: 1, savedAt, name: source.name, projectJson };
      await this.storage.write(snapshot);
      this.options.onSnapshot?.(snapshot, source);

      this.lastSavedAt = savedAt;
      this.lastError = null;
      // Only clear dirty if no new edits arrived while encoding/writing.
      if (this.dirtyVersion === startVersion) this.dirty = false;
      this.options.onSaved?.(savedAt);
      return true;
    } catch (err: unknown) {
      const error = err instanceof Error ? err : new Error(String(err));
      this.lastError = error;
      // Too-large documents will not shrink on their own: stop retrying every
      // tick, but keep the toast/reason visible instead of silently giving up.
      if (error.name === 'ProjectSizeError' && this.dirtyVersion === startVersion) {
        this.dirty = false;
      }
      this.options.onError?.(error);
      return false;
    } finally {
      this.saving = false;
    }
  }

  /** Saves what is open now, after any save that is already running. For just before leaving the page. */
  public async saveBeforeLeaving(): Promise<boolean> {
    for (let waited = 0; this.saving && waited < 5000; waited += 50) await new Promise((r) => setTimeout(r, 50));
    return this.saveNow();
  }

  public async readSnapshot(): Promise<AutosaveSnapshot | null> {
    try {
      const snapshot = await this.storage.read();
      if (!snapshot || typeof snapshot.projectJson !== 'string') return null;
      return snapshot;
    } catch (err: unknown) {
      this.options.onError?.(err instanceof Error ? err : new Error(String(err)));
      return null;
    }
  }

  public async clear(): Promise<void> {
    try {
      await this.storage.clear();
      this.lastSavedAt = null;
      this.dirty = false;
    } catch (err: unknown) {
      this.options.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  }
}

/** Chooses IndexedDB when available, memory otherwise (tests, private modes). */
export function createAutosaveManager(options: AutosaveOptions = {}): AutosaveManager {
  const storage = isIndexedDbAvailable()
    ? new IndexedDbAutosaveStorage()
    : new MemoryAutosaveStorage();
  return new AutosaveManager(storage, options);
}
