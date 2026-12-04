/**
 * User-uploaded fonts. The file stays on this device: it is registered with the
 * FontFace API and kept in IndexedDB so it survives a reload.
 */

export const MAX_FONT_BYTES = 5 * 1024 * 1024;
const FONT_EXTENSION = /\.(ttf|otf|woff2?)$/i;
const DB_NAME = 'photoeditooo-fonts';
const STORE = 'fonts';

const families = new Set<string>();
const listeners = new Set<() => void>();
let snapshot: readonly string[] = [];
let restored: Promise<void> | null = null;

export const getCustomFonts = (): readonly string[] => snapshot;

export const isCustomFont = (family: string): boolean => families.has(family);

export function subscribeCustomFonts(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Derives a CSS-safe family name from a font file name. */
export function fontFamilyFromFileName(fileName: string): string {
  const base = fileName
    .replace(FONT_EXTENSION, '')
    .replace(/[^\p{L}\p{N} _-]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 60);
  return base || 'Custom Font';
}

async function register(family: string, data: ArrayBuffer): Promise<void> {
  const face = new FontFace(family, data);
  await face.load(); // rejects when the bytes are not a font
  document.fonts.add(face);
  families.add(family);
  snapshot = [...families].sort();
  listeners.forEach((listener) => listener());
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function persist(family: string, data: ArrayBuffer): Promise<void> {
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readwrite');
    tx.objectStore(STORE).put(data, family);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

/**
 * Registers an uploaded font file. `saved` is false when the font works now but
 * could not be stored for the next visit.
 */
export async function addCustomFont(file: File): Promise<{ family: string; saved: boolean }> {
  if (!FONT_EXTENSION.test(file.name)) {
    throw new Error('Choose a .ttf, .otf, .woff or .woff2 file');
  }
  if (file.size > MAX_FONT_BYTES) {
    throw new Error('Font file is larger than 5 MB');
  }

  const family = fontFamilyFromFileName(file.name);
  const data = await file.arrayBuffer();
  try {
    await register(family, data);
  } catch {
    throw new Error('This file is not a readable font');
  }

  try {
    await persist(family, data);
    return { family, saved: true };
  } catch {
    return { family, saved: false };
  }
}

/** Re-registers stored fonts. Safe to call repeatedly; runs once. */
export function restoreCustomFonts(): Promise<void> {
  if (restored) return restored;
  if (typeof indexedDB === 'undefined' || typeof FontFace === 'undefined') {
    return Promise.resolve();
  }

  restored = (async () => {
    const db = await openDb();
    const entries = await new Promise<Array<[string, ArrayBuffer]>>((resolve, reject) => {
      const found: Array<[string, ArrayBuffer]> = [];
      const request = db.transaction(STORE, 'readonly').objectStore(STORE).openCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return resolve(found);
        found.push([String(cursor.key), cursor.value as ArrayBuffer]);
        cursor.continue();
      };
      request.onerror = () => reject(request.error);
    });
    db.close();
    // One unreadable entry must not stop the others from loading.
    await Promise.allSettled(entries.map(([family, data]) => register(family, data)));
  })().catch(() => undefined);

  return restored;
}
