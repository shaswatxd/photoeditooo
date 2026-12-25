import type { EditorStore } from './editorStoreTypes';

/** What the user was doing when the sign-in window opened. */
export type SignInReason = 'general' | 'look' | 'cloud' | 'ai' | 'save';

/** What to start again when signing in replaced the page. */
export type Resume =
  | { kind: 'command'; name: string; args: unknown[] }
  | { kind: 'tool'; name: EditorStore['activeTool'] }
  | { kind: 'dialog'; name: NonNullable<EditorStore['modalOpen']> };

/** Asks for an account; resolves true once there is one, false when the user declines. */
type Asker = (reason: SignInReason, resume?: Resume) => Promise<boolean>;

let ask: Asker | null = null;

/** Set by the sign-in window's store. Kept apart, so the editor store does not depend on sign-in code. */
export function setAccountAsker(asker: Asker): void {
  ask = asker;
}

/** True right away for signed-in users, and where the site has no accounts. */
export const requireAccount: Asker = (reason, resume) => ask?.(reason, resume) ?? Promise.resolve(true);

/**
 * Wraps a command so it runs once there is an account. When the user declines, the command
 * never answers: its callers would otherwise report a failure, such as "No subject found".
 */
export function withAccount<A extends unknown[], R>(
  name: string,
  command: (...args: A) => Promise<R>
): (...args: A) => Promise<R> {
  return async (...args) => {
    if (!(await requireAccount('ai', { kind: 'command', name, args }))) return new Promise<R>(() => undefined);
    return command(...args);
  };
}

/** Plain pictures at their own size are free to save; layered, print and vector files need an account. */
export function savingNeedsAccount(format: string, scale = 1): boolean {
  return ['psd', 'tiff', 'pdf', 'svg'].includes(format) || scale > 1;
}
