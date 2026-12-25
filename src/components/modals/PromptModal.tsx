import React, { useState, useEffect, useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { MessageSquare } from 'lucide-react';
import { Button, Field, Modal } from '../ui';

export const PromptModal: React.FC = () => {
  const { promptModal, closePromptModal } = useEditorStore();
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  const isOpen = Boolean(promptModal?.isOpen);

  useEffect(() => {
    if (promptModal?.isOpen) {
      setValue(promptModal.defaultValue || '');
      setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [promptModal]);

  const handleConfirm = () => {
    const trimmed = value.trim();
    if (trimmed && promptModal) {
      promptModal.onConfirm(trimmed);
    }
    closePromptModal();
  };

  return (
    <Modal stacked
      open={isOpen}
      onClose={closePromptModal}
      titleId="prompt-modal-title"
      maxWidthClass="max-w-sm"
      title={
        <span className="inline-flex items-center gap-2">
          <MessageSquare size={14} className="text-pea-accent" aria-hidden="true" />
          <span>{promptModal?.title ?? ''}</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={closePromptModal}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleConfirm} disabled={!value.trim()}>
            {promptModal?.confirmText || 'OK'}
          </Button>
        </>
      }
    >
      <Field label={promptModal?.label || 'Value'} htmlFor="prompt-modal-input">
        <input
          id="prompt-modal-input"
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleConfirm();
            }
          }}
          placeholder={promptModal?.placeholder || ''}
          className="w-full px-2.5 py-1.5 bg-pea-darkest border border-pea-border focus:border-pea-accent rounded-xs text-ui-sm text-pea-bright placeholder:text-pea-muted font-mono"
        />
      </Field>
    </Modal>
  );
};
