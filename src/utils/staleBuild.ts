/**
 * Recovery for "stale build" failures: a tab opened before a deploy asks for a
 * lazy chunk whose hashed file no longer exists, so the dynamic import fails.
 *
 * With no open work the page silently reloads onto the new build. With an open
 * document nothing is reloaded behind the user's back: the error reaches the
 * ErrorBoundary, which offers to autosave and then reload.
 */

const RELOAD_GUARD_KEY = 'photoeditooo:stale-build-reload-at';
/** A second failure this soon after an automatic reload means the build itself is broken. */
const RELOAD_GUARD_MS = 30_000;

const CHUNK_ERROR_PATTERNS = [
  /failed to fetch dynamically imported module/i, // Chromium
  /error loading dynamically imported module/i, // Firefox
  /importing a module script failed/i, // Safari
  /unable to preload css/i, // Vite CSS preload
  /loading (css )?chunk \S+ failed/i,
];

export function isChunkLoadError(error: unknown): boolean {
  if (!error) return false;
  const message = error instanceof Error ? error.message : String(error);
  return CHUNK_ERROR_PATTERNS.some((pattern) => pattern.test(message));
}

let unloadPromptSuppressed = false;

/** True once the user chose to reload after their work was autosaved. */
export function isUnloadPromptSuppressed(): boolean {
  return unloadPromptSuppressed;
}

function readReloadGuard(storage: Pick<Storage, 'getItem'> | null): number {
  try {
    return Number(storage?.getItem(RELOAD_GUARD_KEY) ?? 0) || 0;
  } catch {
    return 0;
  }
}

function writeReloadGuard(storage: Pick<Storage, 'setItem'> | null, now: number): void {
  try {
    storage?.setItem(RELOAD_GUARD_KEY, String(now));
  } catch {
    // Storage can be unavailable (private mode, quota); the guard is best-effort.
  }
}

export interface StaleBuildEnv {
  hasUnsavedWork: () => boolean;
  reload: () => void;
  storage: Pick<Storage, 'getItem' | 'setItem'> | null;
  now: () => number;
}

/** Decides what to do with a failed chunk load. Returns true when a reload was started. */
export function handleStaleChunk(env: StaleBuildEnv): boolean {
  if (env.hasUnsavedWork()) return false;
  const now = env.now();
  if (now - readReloadGuard(env.storage) < RELOAD_GUARD_MS) return false;
  writeReloadGuard(env.storage, now);
  env.reload();
  return true;
}

function sessionStorageOrNull(): Storage | null {
  try {
    return window.sessionStorage;
  } catch {
    return null;
  }
}

/** Listens for Vite's `vite:preloadError`, fired when a lazy chunk fails to load. */
export function installStaleBuildRecovery(hasUnsavedWork: () => boolean): void {
  // The event is never cancelled: a cancelled preload error makes the import
  // resolve to undefined, which React.lazy turns into a less clear error.
  window.addEventListener('vite:preloadError', () => {
    handleStaleChunk({
      hasUnsavedWork,
      reload: () => window.location.reload(),
      storage: sessionStorageOrNull(),
      now: Date.now,
    });
  });
}

/**
 * Autosaves the open document, then reloads onto the current build. If the
 * autosave fails the browser's own "unsaved changes" prompt stays in place.
 */
export async function saveAndReload(save: () => Promise<boolean>): Promise<void> {
  let saved: boolean;
  try {
    saved = await save();
  } catch {
    saved = false;
  }
  unloadPromptSuppressed = saved;
  window.location.reload();
}
