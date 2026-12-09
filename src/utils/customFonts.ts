/**
 * User-uploaded fonts. The file stays on this device: it is registered with the
 * FontFace API and kept in IndexedDB so it survives a reload.
 */

export const MAX_FONT_BYTES = 5 * 1024 * 1024;
export const MAX_EMBEDDED_FONTS = 10;
const FONT_EXTENSION = /\.(ttf|otf|woff2?)$/i;
const DB_NAME = 'photoeditooo-fonts';
const STORE = 'fonts';
const BASE64_REGEX = /^[A-Za-z0-9+/]*={0,2}$/;

export interface EmbeddedFont {
  family: string;
  dataBase64: string;
}

const families = new Set<string>();
const fontBuffers = new Map<string, ArrayBuffer>();
const listeners = new Set<() => void>();
let snapshot: readonly string[] = [];
let restored: Promise<void> | null = null;

export const getCustomFonts = (): readonly string[] => snapshot;

export const isCustomFont = (family: string): boolean => families.has(family);

export const getCustomFontBuffer = (family: string): ArrayBuffer | undefined =>
  fontBuffers.get(family);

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
  if (typeof FontFace !== 'undefined' && typeof document !== 'undefined' && document.fonts) {
    const face = new FontFace(family, data);
    await face.load(); // rejects when the bytes are not a font
    document.fonts.add(face);
  }
  fontBuffers.set(family, data.slice(0));
  families.add(family);
  snapshot = [...families].sort();
  listeners.forEach((listener) => listener());
}

function normalizePrimaryFamily(fontFamily: string): string {
  const first = fontFamily.split(',')[0]?.trim() ?? '';
  return first.replace(/^["']|["']$/g, '').trim();
}

export function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToArrayBuffer(base64: string): ArrayBuffer | null {
  if (typeof base64 !== 'string' || base64.length === 0) return null;
  const cleaned = base64.trim();
  if (cleaned.length % 4 !== 0 || !BASE64_REGEX.test(cleaned)) return null;
  // Rough pre-check before decoding so huge payloads are rejected early
  const approxBytes = Math.floor((cleaned.length * 3) / 4);
  if (approxBytes > MAX_FONT_BYTES + 4) return null;
  try {
    const binary = atob(cleaned);
    if (binary.length === 0 || binary.length > MAX_FONT_BYTES) return null;
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      out[i] = binary.charCodeAt(i);
    }
    return out.buffer;
  } catch {
    return null;
  }
}

/** Registers raw font bytes in memory (and via FontFace when in a browser). */
export async function registerCustomFontBytes(family: string, data: ArrayBuffer): Promise<boolean> {
  const cleanFamily = fontFamilyFromFileName(family);
  if (!cleanFamily || data.byteLength === 0 || data.byteLength > MAX_FONT_BYTES) {
    return false;
  }
  try {
    await register(cleanFamily, data);
    return true;
  } catch {
    return false;
  }
}

/** Exports base64 payloads for any uploaded custom fonts referenced by `usedFamilies`. */
export function exportEmbeddedFonts(usedFamilies: Iterable<string>): EmbeddedFont[] {
  const seen = new Set<string>();
  const out: EmbeddedFont[] = [];

  for (const raw of usedFamilies) {
    if (out.length >= MAX_EMBEDDED_FONTS) break;
    const primary = normalizePrimaryFamily(raw);
    if (!primary || seen.has(primary)) continue;
    const buf = fontBuffers.get(primary);
    if (!buf || buf.byteLength === 0 || buf.byteLength > MAX_FONT_BYTES) continue;
    seen.add(primary);
    out.push({
      family: primary,
      dataBase64: arrayBufferToBase64(buf),
    });
  }

  return out;
}

/** Restores embedded fonts from a project file and registers them for rendering. */
export async function importEmbeddedFonts(fonts: unknown): Promise<string[]> {
  if (!Array.isArray(fonts)) return [];
  const loaded: string[] = [];

  for (const entry of fonts.slice(0, MAX_EMBEDDED_FONTS)) {
    if (!entry || typeof entry !== 'object') continue;
    const raw = entry as Partial<EmbeddedFont>;
    if (
      typeof raw.family !== 'string' ||
      raw.family.trim().length === 0 ||
      typeof raw.dataBase64 !== 'string'
    ) {
      continue;
    }
    const buf = base64ToArrayBuffer(raw.dataBase64);
    if (!buf) continue;
    const ok = await registerCustomFontBytes(raw.family, buf);
    if (ok) {
      loaded.push(fontFamilyFromFileName(raw.family));
    }
  }

  return loaded;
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
