import { createAutosaveManager } from './AutosaveManager';

/**
 * Process-wide autosave instance. Uses IndexedDB when available so a browser
 * crash or accidental tab close can still be recovered on next launch.
 */
export const autosave = createAutosaveManager({
  onError: (err) => {
    // Autosave must never interrupt editing: log and keep working.
    console.warn('[autosave]', err.message);
  },
});
