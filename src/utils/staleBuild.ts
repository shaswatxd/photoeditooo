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

const WINDOW_NAME_MARKER = 'photoeditooo-stale-reload:';

function readReloadGuard(storage: Pick<Storage, 'getItem'> | null): number {
  try {
    const stored = Number(storage?.getItem(RELOAD_GUARD_KEY) ?? 0) || 0;
    if (stored > 0) return stored;
  } catch {
    // Storage unavailable (private mode, quota) — fall back to window.name below.
  }
  try {
    if (typeof window !== 'undefined' && typeof window.name === 'string') {
      const idx = window.name.indexOf(WINDOW_NAME_MARKER);
      if (idx !== -1) {
        const ts = Number(window.name.slice(idx + WINDOW_NAME_MARKER.length).split('|')[0]);
        if (Number.isFinite(ts) && ts > 0) return ts;
      }
    }
  } catch {
    // Ignore cross-origin or restricted window.name access.
  }
  return 0;
}

function writeReloadGuard(storage: Pick<Storage, 'setItem'> | null, now: number): void {
  try {
    if (storage) {
      storage.setItem(RELOAD_GUARD_KEY, String(now));
      return;
    }
  } catch {
    // Storage unavailable (private mode, quota) — persist across one reload via window.name.
  }
  try {
    if (typeof window !== 'undefined' && typeof window.name === 'string') {
      const cleaned = window.name
        .split('|')
        .filter((part) => !part.startsWith(WINDOW_NAME_MARKER))
        .filter(Boolean);
      cleaned.push(`${WINDOW_NAME_MARKER}${now}`);
      window.name = cleaned.join('|');
    }
  } catch {
    // Ignore restricted window.name access.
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

/** Errors of code that was only being loaded ahead; nobody is waiting for it. */
const quietErrors = new WeakSet<object>();
const LOAD_AHEAD_RETRY_MS = 3000;

/**
 * Loads code before it is needed. A failure is retried once and then left alone:
 * the page is not reloaded, and the code is asked for again when it is needed.
 */
export async function loadAhead(load: () => Promise<unknown>): Promise<void> {
  for (let attempt = 0; attempt < 2; attempt++) {
    if (attempt > 0) await new Promise((resolve) => setTimeout(resolve, LOAD_AHEAD_RETRY_MS));
    try {
      await load();
      return;
    } catch (error) {
      if (typeof error === 'object' && error !== null) quietErrors.add(error);
    }
  }
}

/** How long after `beforeunload` a failed load is put down to the page being left. */
const LEAVING_MS = 5000;

/** Listens for Vite's `vite:preloadError`, fired when a lazy chunk fails to load. */
export function installStaleBuildRecovery(hasUnsavedWork: () => boolean): void {
  // The event is never cancelled: a cancelled preload error makes the import
  // resolve to undefined, which React.lazy turns into a less clear error.
  //
  // Safari stops code that is still loading when the page is left, and reports it as
  // failed. A reload then would cancel the navigation. The time limit is there because
  // the user can also choose to stay.
  let leftAt = -Infinity;
  window.addEventListener('beforeunload', () => {
    leftAt = Date.now();
  });
  window.addEventListener('vite:preloadError', (event) => {
    // The event comes just before the import rejects with the same error, so
    // `loadAhead` has marked it by the time this runs.
    setTimeout(() => {
      if (quietErrors.has(event.payload)) return;
      if (Date.now() - leftAt < LEAVING_MS) return;
      handleStaleChunk({
        hasUnsavedWork,
        reload: () => window.location.reload(),
        storage: sessionStorageOrNull(),
        now: Date.now,
      });
    }, 0);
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
