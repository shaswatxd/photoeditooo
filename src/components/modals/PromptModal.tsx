import React, { useState, useEffect, useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { MessageSquare, X } from 'lucide-react';

export const PromptModal: React.FC = () => {
  const { promptModal, closePromptModal } = useEditorStore();
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (promptModal?.isOpen) {
      setValue(promptModal.defaultValue || '');
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [promptModal]);

  if (!promptModal?.isOpen) return null;

  const handleConfirm = () => {
    const trimmed = value.trim();
    if (trimmed) {
      promptModal.onConfirm(trimmed);
    }
    closePromptModal();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handleConfirm();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      closePromptModal();
    }
  };

  return (
    <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 select-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="prompt-modal-title"
        className="w-full max-w-sm bg-pea-panel border border-pea-border rounded-xs shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2 text-blue-400 font-medium text-xs">
            <MessageSquare size={14} />
            <span id="prompt-modal-title" className="text-pea-bright font-semibold">
              {promptModal.title}
            </span>
          </div>
          <button
            onClick={closePromptModal}
            aria-label="Close dialog"
            className="text-pea-text hover:text-white p-0.5 rounded-xs transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-3">
          {promptModal.label && (
            <label className="block text-xs text-pea-text/90 font-medium">
              {promptModal.label}
            </label>
          )}
          <input
            ref={inputRef}
            type="text"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={promptModal.placeholder || ''}
            className="w-full px-2.5 py-1.5 bg-pea-darkest border border-pea-border focus:border-blue-500 rounded-xs text-xs text-pea-bright placeholder:text-pea-text/40 outline-hidden font-mono"
          />
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end space-x-2 px-3.5 py-2.5 bg-pea-darker border-t border-pea-border">
          <button
            type="button"
            onClick={closePromptModal}
            className="px-3 py-1.5 rounded-xs bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white text-xs transition-colors cursor-pointer font-medium"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            className="px-3.5 py-1.5 rounded-xs bg-blue-600 hover:bg-blue-500 text-white text-xs transition-colors cursor-pointer font-medium shadow-xs"
          >
            {promptModal.confirmText || 'OK'}
          </button>
        </div>
      </div>
    </div>
  );
};
