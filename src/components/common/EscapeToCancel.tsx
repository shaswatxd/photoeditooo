import { useEffect, useRef } from 'react';

/**
 * Escape cancels the top-most mounted dialog. Render `<EscapeToCancel>` inside
 * a dialog's JSX (it renders nothing), so it works even where the dialog's
 * cancel handler is defined after an early `return null`.
 *
 * Only the most recently mounted handler runs, and it runs after every other
 * listener: a nested picker that handles Escape itself (and calls
 * `preventDefault`) closes without taking its parent dialog with it.
 */

const stack: Array<{ current: () => void }> = [];

function onKeyDown(event: KeyboardEvent): void {
  if (event.key !== 'Escape' || stack.length === 0) return;
  const top = stack[stack.length - 1];
  setTimeout(() => {
    if (event.defaultPrevented) return;
    // The dialog may have closed through another listener meanwhile.
    if (stack[stack.length - 1] === top) top.current();
  }, 0);
}

export function EscapeToCancel({ onEscape }: { onEscape: () => void }): null {
  const handler = useRef(onEscape);

  useEffect(() => {
    handler.current = onEscape;
  });

  useEffect(() => {
    const entry = handler;
    stack.push(entry);
    if (stack.length === 1) window.addEventListener('keydown', onKeyDown);
    return () => {
      const index = stack.lastIndexOf(entry);
      if (index !== -1) stack.splice(index, 1);
      if (stack.length === 0) window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return null;
}
