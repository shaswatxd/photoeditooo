import { useEffect } from 'react';

const PHONE = '(max-width: 767px)';
const SHELL = '.fixed.inset-0';
const DIALOG = '[role="dialog"][aria-modal="true"]';
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)';
/** How far, or how fast (px per ms), a sheet must be pulled down to close. */
const CLOSE_DISTANCE = 90;
const CLOSE_SPEED = 0.5;

const matches = (query: string) => typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' || matches('(prefers-reduced-motion: reduce)');

/** True when a pull of this distance and speed should close the sheet. */
export function shouldCloseSheet(distance: number, speed: number): boolean {
  return distance > CLOSE_DISTANCE || (distance > 24 && speed > CLOSE_SPEED);
}

/**
 * Plays a closing animation for a dialog React has just removed. The removed
 * element itself is shown for a moment, so canvases in it keep their picture.
 */
function playExit(shell: HTMLElement): void {
  const dialog = shell.querySelector<HTMLElement>(DIALOG);
  // Nothing to add when it already faded itself out, or another dialog took its place.
  if (!dialog || shell.classList.contains('animate-backdrop-exit') || document.querySelector(DIALOG)) return;

  // It is only a picture now: not a dialog, not focusable, not clickable.
  dialog.removeAttribute('role');
  dialog.removeAttribute('aria-modal');
  shell.querySelectorAll('[id]').forEach((el) => el.removeAttribute('id'));
  shell.setAttribute('aria-hidden', 'true');
  shell.inert = true;
  shell.dataset.dialogExit = '';
  document.body.appendChild(shell);

  const timing: KeyframeAnimationOptions = { duration: matches(PHONE) ? 220 : 150, easing: EASE, fill: 'forwards' };
  const from = dialog.style.transform || 'none';
  dialog.animate(
    matches(PHONE)
      ? [{ transform: from }, { transform: 'translateY(100%)' }]
      : [{ transform: from, opacity: 1 }, { transform: 'translateY(8px) scale(0.975)', opacity: 0 }],
    timing
  );
  // Backdrop only: fading the whole shell on a phone would fade the sheet while it slides.
  if (matches(PHONE)) shell.animate([{}, { backgroundColor: 'transparent', backdropFilter: 'none' }], timing);
  else shell.animate([{ opacity: 1 }, { opacity: 0 }], timing);
  window.setTimeout(() => shell.remove(), timing.duration as number);
}

/** Closing animation for every dialog, and pull-down-to-close for the sheets on phones. */
export function useDialogMotion(): void {
  useEffect(() => {
    if (typeof MutationObserver === 'undefined') return;

    const observer = new MutationObserver((records) => {
      for (const record of records) {
        record.removedNodes.forEach((node) => {
          if (!(node instanceof HTMLElement) || node.isConnected || 'dialogExit' in node.dataset) return;
          if (node.matches(SHELL) && !reducedMotion()) playExit(node);
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });

    let drag: { dialog: HTMLElement; id: number; y: number; time: number } | null = null;

    const release = (dialog: HTMLElement) => {
      const from = dialog.style.transform;
      dialog.style.transform = '';
      if (from && !reducedMotion()) dialog.animate([{ transform: from }, { transform: 'none' }], { duration: 260, easing: EASE });
    };

    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || !e.isPrimary || !matches(PHONE) || !(e.target instanceof Element)) return;
      const dialog = e.target.closest<HTMLElement>(DIALOG);
      const header = dialog?.firstElementChild;
      if (!dialog || dialog.matches(SHELL) || !header?.contains(e.target)) return;
      if (e.target.closest('button, input, select, a')) return;
      drag = { dialog, id: e.pointerId, y: e.clientY, time: e.timeStamp };
    };
    const onMove = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      drag.dialog.style.transform = `translateY(${Math.max(0, e.clientY - drag.y)}px)`;
    };
    const onEnd = (e: PointerEvent) => {
      if (!drag || e.pointerId !== drag.id) return;
      const { dialog, y, time } = drag;
      drag = null;
      const distance = e.clientY - y;
      const close = dialog.firstElementChild?.querySelector<HTMLButtonElement>('button[aria-label^="Close"]:not(:disabled)');
      if (e.type === 'pointerup' && close && shouldCloseSheet(distance, distance / Math.max(1, e.timeStamp - time))) {
        close.click();
        // Still there when closing was refused, for example while a filter runs.
        window.setTimeout(() => dialog.isConnected && dialog.getAttribute('role') === 'dialog' && release(dialog), 120);
        return;
      }
      release(dialog);
    };

    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onEnd);
    window.addEventListener('pointercancel', onEnd);
    return () => {
      observer.disconnect();
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
    };
  }, []);
}
