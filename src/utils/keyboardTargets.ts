/**
 * Shared checks for window-level key handlers, so editor shortcuts stay out of
 * the way while someone types in a field or works in a dialog.
 */

const TYPING_TAGS = new Set(['INPUT', 'TEXTAREA', 'SELECT']);

/**
 * True when the key went to a text field, a dropdown or editable text. A
 * dropdown counts because typing a letter there picks an option (M for
 * Multiply in the blend list) and must not switch tools too.
 */
export function isTypingTarget(target: EventTarget | null): boolean {
  const el = target as { tagName?: unknown; isContentEditable?: unknown } | null;
  if (!el || typeof el.tagName !== 'string') return false;
  if (el.isContentEditable === true) return true;
  return TYPING_TAGS.has(el.tagName.toUpperCase());
}

/**
 * True while a dialog owns the keyboard: one tracked by the store, or any modal
 * in the page (session recovery and discard confirmation live outside the store).
 */
export function isDialogOpen(modalOpen: string | null | undefined): boolean {
  if (modalOpen) return true;
  return typeof document !== 'undefined' && !!document.querySelector('[role="dialog"][aria-modal="true"]');
}
