import type { ProAdjustmentParams } from '../core/workers/filterJob';
import { parsePixelEdit } from '../core/filters/pixelEdit';
import { useActionsStore, type EditorAction } from './useActionsStore';

/**
 * A look the user saved: light and color settings under a name. It is stored as a custom
 * action with one step, so it syncs with the account and plays from the Actions panel too.
 */
export interface MyLook {
  id: string;
  name: string;
  adjustments: Partial<ProAdjustmentParams>;
}

const PREFIX = 'look-';
const WAITING_KEY = 'photoeditooo-look-waiting';
/** A look kept for someone who never finished signing in is dropped after this long. */
const WAITING_MS = 60 * 60 * 1000;

export function myLooks(actions: readonly EditorAction[]): MyLook[] {
  return actions.flatMap(({ id, name, steps }) => {
    const step = steps[0];
    return id.startsWith(PREFIX) && step?.type === 'edit-pixels' && step.edit.kind === 'adjustments'
      ? [{ id, name, adjustments: step.edit.adjustments }]
      : [];
  });
}

/** False when the list of saved looks and actions is full. */
export function saveMyLook(name: string, adjustments: Partial<ProAdjustmentParams>): boolean {
  const clean = name.trim().slice(0, 48) || 'My look';
  return useActionsStore.getState().addAction({
    id: `${PREFIX}${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: clean,
    steps: [{ type: 'edit-pixels', edit: { kind: 'adjustments', adjustments: { ...adjustments } }, label: clean }],
    builtIn: false,
  });
}

/** Keeps a look while its owner signs in, which can leave this page or finish in another tab. */
export function keepLookForSignIn(name: string, adjustments: Partial<ProAdjustmentParams>): void {
  try {
    localStorage.setItem(WAITING_KEY, JSON.stringify({ name, adjustments, at: Date.now() }));
  } catch {
    // Storage is blocked: the look has to be saved again after signing in.
  }
}

export function dropWaitingLook(): void {
  try {
    localStorage.removeItem(WAITING_KEY);
  } catch {
    // Nothing was stored.
  }
}

/** Saves the look that was waiting for a sign-in. Returns its name, or null when there was none. */
export function saveWaitingLook(now = Date.now()): string | null {
  try {
    const raw = JSON.parse(localStorage.getItem(WAITING_KEY) ?? 'null') as Record<string, unknown> | null;
    dropWaitingLook();
    const edit = parsePixelEdit({ kind: 'adjustments', adjustments: raw?.adjustments });
    if (!raw || typeof raw.name !== 'string' || typeof raw.at !== 'number' || now - raw.at > WAITING_MS) return null;
    return edit?.kind === 'adjustments' && saveMyLook(raw.name, edit.adjustments) ? raw.name : null;
  } catch {
    return null;
  }
}
