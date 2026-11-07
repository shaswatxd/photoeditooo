import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';
import { X, Plus, Home } from 'lucide-react';

export const DocumentTabs: React.FC = () => {
  const {
    document: doc,
    hasDocument,
    isWelcomeScreen,
    setWelcomeScreen,
    closeDocument,
    openModal,
    isDirty,
    requestDiscardConfirmation,
  } = useEditorStore();

  const handleClose = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isDirty) {
      requestDiscardConfirmation(
        () => closeDocument(),
        `Document "${doc.name}" has unsaved changes. Discarding will permanently lose your recent edits.`,
        'Close Document'
      );
    } else {
      closeDocument();
    }
  };

  return (
    <div className="h-9 sm:h-6 bg-pea-darkest border-b border-pea-border flex items-center px-2 select-none overflow-x-auto text-xs space-x-1 shrink-0">
      {/* Home / Start Screen Tab Button */}
      <button
        onClick={() => setWelcomeScreen(true)}
        title="Start / Welcome Screen (Alt+H)"
        className={`flex items-center space-x-1.5 px-2.5 py-1.5 sm:py-0.5 rounded-t-xs text-[11px] font-medium transition-colors cursor-pointer border-r border-l border-pea-border touch-manipulation ${
          isWelcomeScreen
            ? 'bg-pea-darker border-t-2 border-t-pea-accent text-pea-bright'
            : 'text-pea-text hover:text-pea-bright hover:bg-pea-darker/60'
        }`}
      >
        <Home size={11} />
        <span>Start</span>
      </button>

      {/* Active Document Tab (Photopea multi-mode) */}
      {hasDocument && (
        <div
          onClick={() => setWelcomeScreen(false)}
          className={`flex items-center space-x-1.5 px-2.5 py-1.5 sm:py-0.5 border-r border-l border-pea-border font-medium rounded-t-xs cursor-pointer transition-colors ${
            !isWelcomeScreen
              ? 'bg-pea-darker border-t-2 border-t-pea-accent text-pea-bright'
              : 'bg-pea-darkest/70 text-pea-text hover:text-pea-bright'
          }`}
        >
          <PhotoeditoooIcon size={12} />
          <span className="truncate max-w-[160px] text-[11px]">{doc.name}</span>
          <button
            onClick={handleClose}
            title="Close Document (Ctrl+W)"
            className="text-pea-text hover:text-white p-1.5 sm:p-0.5 rounded-xs hover:bg-red-500/30 cursor-pointer ml-1 touch-manipulation"
          >
            <X size={11} />
          </button>
        </div>
      )}

      {/* New Project Tab Button (+) */}
      <button
        onClick={() => openModal('new-doc')}
        title="Create New Project"
        className="w-8 h-8 sm:w-5 sm:h-5 flex items-center justify-center text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs cursor-pointer ml-1"
      >
        <Plus size={12} />
      </button>
    </div>
  );
};
