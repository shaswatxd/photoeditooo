/**
 * Minimal structured logger for real runtime warnings and errors.
 * Keeps production console output intentional and easy to filter.
 */
export function getErrorMessage(err: unknown, fallback = 'Unknown error'): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'string' && err.trim()) return err;
  return fallback;
}

export const logger = {
  warn(scope: string, message: string, detail?: unknown): void {
    if (detail !== undefined) {
      console.warn(`[photoeditooo:${scope}] ${message}`, detail);
    } else {
      console.warn(`[photoeditooo:${scope}] ${message}`);
    }
  },
  error(scope: string, message: string, detail?: unknown): void {
    if (detail !== undefined) {
      console.error(`[photoeditooo:${scope}] ${message}`, detail);
    } else {
      console.error(`[photoeditooo:${scope}] ${message}`);
    }
  },
};
