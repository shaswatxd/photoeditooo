import type { ActionStep } from './useActionsStore';

type RecorderFn = (step: ActionStep) => void;

let recorder: RecorderFn | null = null;

/** Registered once by `useActionsStore` so `useEditorStore` has zero circular imports. */
export function setActionRecorder(fn: RecorderFn | null): void {
  recorder = fn;
}

export function emitRecordedAction(step: ActionStep): void {
  if (recorder) recorder(step);
}
