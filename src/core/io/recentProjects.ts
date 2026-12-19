/**
 * Recently edited projects, kept in this browser so the Start screen can reopen them.
 *
 * Each entry holds the project file (the same JSON as a saved .photoeditooo file) and a
 * small preview image. Nothing leaves the device. Its own IndexedDB database keeps it
 * separate from the autosave slot, so the two cannot block each other's upgrades.
 */

export interface RecentSummary {
  id: string;
  name: string;
  width: number;
  height: number;
  savedAt: number;
  /** Small preview as a data URL, or '' when none could be made. */
  thumbnail: string;
}

export interface RecentEntry extends RecentSummary {
  projectJson: string;
}

export interface RecentStorage {
  get(id: string): Promise<RecentEntry | undefined>;
  getAll(): Promise<RecentEntry[]>;
  put(entry: RecentEntry): Promise<void>;
  remove(id: string): Promise<void>;
  clear(): Promise<void>;
}

export const MAX_RECENT = 6;
/** Projects above this size are not added to the list. */
export const MAX_RECENT_BYTES = 40 * 1024 * 1024;

/** In-memory storage, used in tests and when IndexedDB is unavailable. */
export class MemoryRecentStorage implements RecentStorage {
  private items = new Map<string, RecentEntry>();
  async get(id: string) {
    return this.items.get(id);
  }
  async getAll() {
    return [...this.items.values()];
  }
  async put(entry: RecentEntry) {
    this.items.set(entry.id, entry);
  }
  async remove(id: string) {
    this.items.delete(id);
  }
  async clear() {
    this.items.clear();
  }
}

const DB_NAME = 'photoeditooo-recent';
const STORE = 'projects';

class IndexedDbRecentStorage implements RecentStorage {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private db(): Promise<IDBDatabase> {
    if (!this.dbPromise) {
      this.dbPromise = new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => {
          if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE, { keyPath: 'id' });
        };
        req.onsuccess = () => {
          const db = req.result;
          db.onversionchange = () => {
            db.close();
            this.dbPromise = null;
          };
          db.onclose = () => {
            this.dbPromise = null;
          };
          resolve(db);
        };
        req.onerror = () => {
          this.dbPromise = null;
          reject(req.error);
        };
      });
    }
    return this.dbPromise;
  }

  private async run<T>(mode: IDBTransactionMode, act: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    const db = await this.db();
    return new Promise((resolve, reject) => {
      const req = act(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  get(id: string) {
    return this.run<RecentEntry | undefined>('readonly', (s) => s.get(id) as IDBRequest<RecentEntry | undefined>);
  }
  getAll() {
    return this.run<RecentEntry[]>('readonly', (s) => s.getAll() as IDBRequest<RecentEntry[]>);
  }
  async put(entry: RecentEntry) {
    await this.run('readwrite', (s) => s.put(entry));
  }
  async remove(id: string) {
    await this.run('readwrite', (s) => s.delete(id));
  }
  async clear() {
    await this.run('readwrite', (s) => s.clear());
  }
}

export const RECENT_CHANGED_EVENT = 'photoeditooo:recent-changed';

export class RecentProjects {
  constructor(private storage: RecentStorage) {}

  private changed() {
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(new Event(RECENT_CHANGED_EVENT));
    }
  }

  /** Newest first, without the project data. */
  async list(): Promise<RecentSummary[]> {
    const all = await this.storage.getAll();
    return all
      .sort((a, b) => b.savedAt - a.savedAt)
      .slice(0, MAX_RECENT)
      .map(({ projectJson: _json, ...summary }) => summary);
  }

  async load(id: string): Promise<RecentEntry | null> {
    const entry = await this.storage.get(id);
    return entry ?? null;
  }

  /**
   * Adds or updates an entry and keeps only the newest MAX_RECENT. Very large projects
   * are skipped (the autosave slot still covers them), so the list cannot fill the
   * browser's storage. Returns whether it was kept.
   */
  async record(entry: RecentEntry): Promise<boolean> {
    if (entry.projectJson.length > MAX_RECENT_BYTES) return false;
    await this.storage.put(entry);
    const all = (await this.storage.getAll()).sort((a, b) => b.savedAt - a.savedAt);
    for (const old of all.slice(MAX_RECENT)) await this.storage.remove(old.id);
    this.changed();
    return true;
  }

  async remove(id: string): Promise<void> {
    await this.storage.remove(id);
    this.changed();
  }

  async clear(): Promise<void> {
    await this.storage.clear();
    this.changed();
  }
}

export const recentProjects = new RecentProjects(
  typeof indexedDB !== 'undefined' && indexedDB !== null ? new IndexedDbRecentStorage() : new MemoryRecentStorage()
);
