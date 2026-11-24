import { createAutosaveManager } from './AutosaveManager';
import { logger } from '../../utils/logger';

/** Fired when autosave fails, so the UI can warn instead of logging silently. */
export const AUTOSAVE_ERROR_EVENT = 'photoeditooo:autosave-error';

export interface AutosaveErrorDetail {
  message: string;
}

/**
 * Process-wide autosave instance. Uses IndexedDB when available so a browser
 * crash or accidental tab close can still be recovered on next launch.
 */
export const autosave = createAutosaveManager({
  onError: (err) => {
    // Autosave must never interrupt editing, but a silent failure means the user
    // believes their work is protected when it is not — so it is surfaced.
    logger.warn('autosave', err.message);
    if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
      window.dispatchEvent(
        new CustomEvent<AutosaveErrorDetail>(AUTOSAVE_ERROR_EVENT, {
          detail: { message: err.message },
        })
      );
    }
  },
});
