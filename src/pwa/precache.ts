/**
 * Build-time helpers for the service worker. `vite.config.ts` uses them to
 * write `sw.js` with the list of files to keep for offline use.
 */

/** Files bigger than this are cached the first time a tool needs them, not on install. */
export const PRECACHE_MAX_BYTES = 2_000_000;

/** Always kept for offline use: the app shell and its icons. */
export const SHELL_FILES = ['/', '/index.html', '/manifest.webmanifest', '/favicon.svg?v=3', '/apple-touch-icon.png'];

export interface BuiltFile {
  fileName: string;
  size: number;
}

/** Heavy workers cached on first use instead of blocking initial SW install. */
const LAZY_PRECACHE_EXCLUDE = /^assets\/(pdf\.worker\.min-|heicDecode\.worker-|psd\.worker-)/;
/** Legacy .woff and non-Latin font subsets are fetched on demand (Latin .woff2 covers the shell). */
const OPTIONAL_FONT_EXCLUDE = /^assets\/ibm-plex-sans-(?!latin-).*\.woff2?$|^assets\/ibm-plex-sans-latin-.*\.woff$/;

/** Built assets to fetch when the app is installed, smallest set that lets the editor open offline. */
export function precacheList(built: BuiltFile[], extraFiles: string[] = []): string[] {
  const assets = built
    .filter(
      (f) =>
        f.fileName.startsWith('assets/') &&
        !f.fileName.endsWith('.map') &&
        f.size <= PRECACHE_MAX_BYTES &&
        !LAZY_PRECACHE_EXCLUDE.test(f.fileName) &&
        !OPTIONAL_FONT_EXCLUDE.test(f.fileName)
    )
    .map((f) => `/${f.fileName}`);
  return [...new Set([...SHELL_FILES, ...assets, ...extraFiles])].sort();
}

/** Short, stable id for a build: changes whenever any built file name changes. */
export function buildId(fileNames: string[]): string {
  let hash = 2166136261;
  for (const name of [...fileNames].sort()) {
    for (let i = 0; i < name.length; i++) {
      hash ^= name.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    hash ^= 10;
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36);
}

/** Fills in the service worker template's placeholders. */
export function renderServiceWorker(template: string, id: string, precache: string[], allAssets: string[]): string {
  return template
    .replace("'__BUILD_ID__'", JSON.stringify(id))
    .replace('PRECACHE = __PRECACHE__', `PRECACHE = ${JSON.stringify(precache)}`)
    .replace('new Set(__ALL_ASSETS__)', `new Set(${JSON.stringify(allAssets)})`);
}
