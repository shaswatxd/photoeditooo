import React, { useEffect, useState } from 'react';

/**
 * Shown while a window's code downloads. A download that hangs used to leave
 * this covering the whole app with no way out; now Esc, a click outside or
 * Cancel closes it, and after a few seconds it says what is going on.
 */
export const ModalLoading: React.FC<{ onCancel: () => void }> = ({ onCancel }) => {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 8000);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
    };
  }, [onCancel]);

  return (
    <div
      className="fixed inset-0 z-150 flex items-center justify-center bg-black/45 pointer-events-auto"
      onClick={onCancel}
      role="presentation"
    >
      <div
        role="status"
        aria-live="polite"
        onClick={(e) => e.stopPropagation()}
        className="px-4 py-2.5 rounded-lg bg-pea-panel border border-pea-border shadow-modal text-ui-xs text-pea-bright flex items-center gap-3"
      >
        <span className="w-3.5 h-3.5 rounded-full border-2 border-pea-accent border-t-transparent animate-spin shrink-0" />
        <span>{slow ? 'Still loading. Check your connection.' : 'Opening…'}</span>
        <button
          type="button"
          onClick={onCancel}
          className="ml-1 px-2 py-0.5 rounded-xs border border-pea-border text-pea-text hover:text-pea-bright hover:bg-pea-hover cursor-pointer"
        >
          Cancel
        </button>
      </div>
    </div>
  );
};
