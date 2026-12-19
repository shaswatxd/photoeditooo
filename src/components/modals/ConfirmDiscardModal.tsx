import React, { useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { AlertTriangle } from 'lucide-react';
import { Button, Modal } from '../ui';

export const ConfirmDiscardModal: React.FC = () => {
  const { discardConfirmation, cancelDiscardConfirmation } = useEditorStore();
  const isOpen = Boolean(discardConfirmation?.isOpen);

  useEffect(() => {
    if (!discardConfirmation?.isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        const target = e.target as HTMLElement | null;
        if (target?.closest('button, a, [role="button"]')) return;
        e.preventDefault();
        discardConfirmation.onConfirm();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [discardConfirmation]);

  const tone = discardConfirmation?.tone ?? 'danger';

  return (
    <Modal
      open={isOpen}
      stacked
      onClose={cancelDiscardConfirmation}
      titleId="discard-modal-title"
      title={
        <span className="inline-flex items-center gap-2">
          <AlertTriangle size={15} className="text-amber-400" aria-hidden="true" />
          <span>{discardConfirmation?.title || 'Unsaved changes'}</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={cancelDiscardConfirmation}>
            {discardConfirmation?.cancelLabel || 'Keep editing'}
          </Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={() => discardConfirmation?.onConfirm()}
          >
            {discardConfirmation?.confirmLabel || 'Discard changes'}
          </Button>
        </>
      }
    >
      <div className="text-ui-sm text-pea-text leading-relaxed space-y-2">
        <p>
          {discardConfirmation?.message ||
            'This document has unsaved changes. Discarding removes recent edits.'}
        </p>
        {tone === 'danger' && (
          <p className="text-ui-xs text-pea-muted">
            Export your document (PSD, project file, or PNG) before closing if you want to keep your work.
          </p>
        )}
      </div>
    </Modal>
  );
};
