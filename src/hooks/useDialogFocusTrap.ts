import { useEffect, type RefObject } from 'react';

const FOCUSABLE_SELECTOR = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

/** Returns visible, keyboard-focusable descendants of `container` in DOM order. */
export function getFocusableElements(container: HTMLElement): HTMLElement[] {
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return candidates.filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-hidden') === 'true') return false;
    if (el.offsetParent === null && getComputedStyle(el).position !== 'fixed') {
      // Allow JSDOM/headless environments where offsetParent is always null
      if (typeof window !== 'undefined' && window.innerWidth > 0 && el.getClientRects().length === 0) {
        return false;
      }
    }
    return true;
  });
}

/** Handles Tab / Shift+Tab focus cycling inside `dialog`. Returns true if handled. */
export function trapTabKeyInContainer(event: KeyboardEvent, container: HTMLElement): boolean {
  if (event.key !== 'Tab') return false;
  const focusables = getFocusableElements(container);
  if (focusables.length === 0) {
    event.preventDefault();
    container.focus();
    return true;
  }

  const first = focusables[0];
  const last = focusables[focusables.length - 1];
  const active = document.activeElement as HTMLElement | null;

  if (event.shiftKey) {
    if (!active || active === first || !container.contains(active)) {
      event.preventDefault();
      last.focus();
      return true;
    }
  } else {
    if (!active || active === last || !container.contains(active)) {
      event.preventDefault();
      first.focus();
      return true;
    }
  }
  return false;
}

/** Traps keyboard focus inside a specific dialog ref while `active` is true, restoring focus on close. */
export function useDialogFocusTrap(ref: RefObject<HTMLElement | null>, active: boolean): void {
  useEffect(() => {
    if (!active) return;
    const container = ref.current;
    if (!container) return;

    const previouslyFocused = document.activeElement as HTMLElement | null;
    if (!container.hasAttribute('tabindex')) {
      container.setAttribute('tabindex', '-1');
    }
    if (!container.contains(document.activeElement)) {
      const focusables = getFocusableElements(container);
      (focusables[0] ?? container).focus();
    }

    const onKeyDown = (event: KeyboardEvent) => {
      trapTabKeyInContainer(event, container);
    };
    document.addEventListener('keydown', onKeyDown, true);

    return () => {
      document.removeEventListener('keydown', onKeyDown, true);
      if (previouslyFocused && previouslyFocused.isConnected && typeof previouslyFocused.focus === 'function') {
        previouslyFocused.focus();
      }
    };
  }, [ref, active]);
}

/**
 * Application-level focus trap observer: automatically enforces aria-modal,
 * initial focus, Tab/Shift+Tab trapping, and focus restoration for whichever
 * `[role="dialog"]` is currently topmost in the DOM.
 */
export function useActiveDialogFocusTrap(): void {
  useEffect(() => {
    if (typeof document === 'undefined' || typeof MutationObserver === 'undefined') return;

    let currentDialog: HTMLElement | null = null;
    const returnFocusStack = new WeakMap<HTMLElement, HTMLElement | null>();

    const syncTopDialog = () => {
      const dialogs = Array.from(document.querySelectorAll<HTMLElement>('[role="dialog"]'));
      const top = dialogs.length > 0 ? dialogs[dialogs.length - 1] : null;

      if (top === currentDialog) return;

      if (currentDialog && !currentDialog.isConnected) {
        const opener = returnFocusStack.get(currentDialog);
        returnFocusStack.delete(currentDialog);
        if (!top && opener && opener.isConnected && typeof opener.focus === 'function') {
          opener.focus();
        }
      }

      currentDialog = top;
      if (top) {
        if (!top.hasAttribute('aria-modal')) {
          top.setAttribute('aria-modal', 'true');
        }
        if (!top.hasAttribute('tabindex')) {
          top.setAttribute('tabindex', '-1');
        }
        if (!returnFocusStack.has(top)) {
          returnFocusStack.set(top, document.activeElement as HTMLElement | null);
        }
        if (!top.contains(document.activeElement)) {
          const focusables = getFocusableElements(top);
          (focusables[0] ?? top).focus();
        }
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (!currentDialog || !currentDialog.isConnected) {
        syncTopDialog();
      }
      if (currentDialog && currentDialog.isConnected) {
        trapTabKeyInContainer(event, currentDialog);
      }
    };

    const observer = new MutationObserver(() => syncTopDialog());
    observer.observe(document.body, { childList: true, subtree: true });
    document.addEventListener('keydown', onKeyDown, true);
    syncTopDialog();

    return () => {
      observer.disconnect();
      document.removeEventListener('keydown', onKeyDown, true);
    };
  }, []);
}
