import type { FocusEvent, MouseEvent, PointerEvent } from 'react';

/** The field a press has just started on, if it did not have the focus yet. */
let entering: HTMLInputElement | null = null;

/**
 * Props that select everything in a field when it is entered, so typing replaces it.
 *
 * Safari drops that selection once the click that entered the field is over, and puts
 * the cursor where the click was: 45 typed into 100 became 10450. The selection is made
 * again after that. A click in a field that already has the focus only moves the cursor.
 */
export const selectOnFocus = {
  onPointerDown: (e: PointerEvent<HTMLInputElement>) => {
    entering = document.activeElement === e.currentTarget ? null : e.currentTarget;
  },
  onFocus: (e: FocusEvent<HTMLInputElement>) => e.currentTarget.select(),
  onClick: (e: MouseEvent<HTMLInputElement>) => {
    const field = e.currentTarget;
    if (entering === field) {
      const { value } = field;
      window.setTimeout(() => {
        // Leave alone what was typed in the meantime, or a part picked by dragging.
        if (document.activeElement === field && field.value === value && !window.getSelection()?.toString()) field.select();
      });
    }
    entering = null;
  },
};
