import React, { useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { AlertTriangle, X } from 'lucide-react';

export const ConfirmDiscardModal: React.FC = () => {
  const { discardConfirmation, cancelDiscardConfirmation } = useEditorStore();

  useEffect(() => {
    if (!discardConfirmation?.isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        cancelDiscardConfirmation();
      } else if (e.key === 'Enter') {
        e.preventDefault();
        discardConfirmation.onConfirm();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [discardConfirmation, cancelDiscardConfirmation]);

  if (!discardConfirmation?.isOpen) return null;

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 select-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="discard-modal-title"
        className="w-full max-w-md bg-pea-panel border border-pea-border rounded-xs shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2 text-amber-400 font-medium text-xs">
            <AlertTriangle size={15} />
            <span id="discard-modal-title" className="text-pea-bright font-semibold">
              {discardConfirmation.title || 'Unsaved Changes'}
            </span>
          </div>
          <button
            onClick={cancelDiscardConfirmation}
            aria-label="Close dialog"
            className="text-pea-text hover:text-white p-0.5 rounded-xs transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 text-xs text-pea-text/90 leading-relaxed space-y-2">
          <p>
            {discardConfirmation.message ||
              'You have unsaved changes in this project. Discarding will permanently lose your recent edits.'}
          </p>
          {(discardConfirmation.tone ?? 'danger') === 'danger' && (
            <p className="text-[11px] text-pea-text/60">
              Export your project (PSD / Project file / PNG) before closing if you want to keep your work.
            </p>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end space-x-2 px-4 py-2.5 bg-pea-darker border-t border-pea-border">
          <button
            type="button"
            onClick={cancelDiscardConfirmation}
            className="px-3 py-1.5 rounded-xs bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white text-xs transition-colors cursor-pointer font-medium"
          >
            {discardConfirmation.cancelLabel || 'Keep Editing'}
          </button>
          <button
            type="button"
            onClick={discardConfirmation.onConfirm}
            className={`px-3 py-1.5 rounded-xs text-white text-xs transition-colors cursor-pointer font-medium shadow-xs ${
              (discardConfirmation.tone ?? 'danger') === 'danger'
                ? 'bg-red-600 hover:bg-red-700'
                : 'bg-amber-600 hover:bg-amber-700'
            }`}
          >
            {discardConfirmation.confirmLabel || 'Discard Changes'}
          </button>
        </div>
      </div>
    </div>
  );
};
