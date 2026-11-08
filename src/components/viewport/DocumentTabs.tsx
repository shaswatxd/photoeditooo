import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';
import { X, Plus, Home } from 'lucide-react';

export const DocumentTabs: React.FC = () => {
  const {
    document: activeDoc,
    documents,
    hasDocument,
    isWelcomeScreen,
    setWelcomeScreen,
    switchDocument,
    closeDocumentTab,
    openModal,
    isDirty,
  } = useEditorStore();

  // If documents array is present, render all open tabs; fallback to single active document
  const openTabs =
    documents && documents.length > 0
      ? documents
      : hasDocument
      ? [
          {
            id: activeDoc.id,
            name: activeDoc.name,
            isDirty,
          },
        ]
      : [];

  const handleTabClick = (id: string) => {
    switchDocument(id);
  };

  const handleCloseTab = (e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    closeDocumentTab(id);
  };

  const handleAuxClick = (e: React.MouseEvent, id: string) => {
    // Middle-click to close tab (standard browser/editor UX)
    if (e.button === 1) {
      e.preventDefault();
      e.stopPropagation();
      closeDocumentTab(id);
    }
  };

  return (
    <nav
      aria-label="Open documents"
      className="h-9 sm:h-7 bg-pea-darkest border-b border-pea-border flex items-center px-1.5 select-none overflow-x-auto scrollbar-none text-xs space-x-1 shrink-0 touch-manipulation"
      style={{ WebkitOverflowScrolling: 'touch' }}
    >
      {/* Home / Start Screen Tab Button */}
      <button
        onClick={() => setWelcomeScreen(true)}
        title="Start / Welcome Screen (Alt+H)"
        className={`flex items-center space-x-1.5 px-2.5 py-1.5 sm:py-1 rounded-t-xs text-[11px] font-medium transition-colors cursor-pointer border-r border-l border-pea-border touch-manipulation min-h-[32px] sm:min-h-[24px] ${
          isWelcomeScreen
            ? 'bg-pea-darker border-t-2 border-t-pea-accent text-pea-bright shadow-xs'
            : 'text-pea-text hover:text-pea-bright hover:bg-pea-darker/60'
        }`}
      >
        <Home size={12} className="shrink-0" />
        <span>Start</span>
      </button>

      {/* Multi-Document Open Tabs */}
      {openTabs.map((tab) => {
        const isActive = !isWelcomeScreen && tab.id === activeDoc.id;
        const tabIsDirty = tab.id === activeDoc.id ? isDirty : !!tab.isDirty;

        return (
          <div
            key={tab.id}
            role="tab"
            aria-selected={isActive}
            tabIndex={0}
            onClick={() => handleTabClick(tab.id)}
            onAuxClick={(e) => handleAuxClick(e, tab.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                handleTabClick(tab.id);
              }
            }}
            title={`${tab.name}${tabIsDirty ? ' (unsaved changes)' : ''} - Middle-click to close`}
            className={`group flex items-center space-x-1.5 px-2.5 py-1.5 sm:py-1 border-r border-l border-pea-border font-medium rounded-t-xs cursor-pointer transition-colors min-h-[32px] sm:min-h-[24px] touch-manipulation ${
              isActive
                ? 'bg-pea-darker border-t-2 border-t-pea-accent text-pea-bright shadow-xs'
                : 'bg-pea-darkest/70 text-pea-text hover:text-pea-bright hover:bg-pea-darker/50'
            }`}
          >
            <PhotoeditoooIcon size={12} className="shrink-0 opacity-80 group-hover:opacity-100" />
            <span className="truncate max-w-[120px] sm:max-w-[160px] text-[11px]">
              {tab.name}
            </span>

            {/* Dirty Unsaved Dot */}
            {tabIsDirty && (
              <span
                className="w-1.5 h-1.5 rounded-full bg-amber-400 shrink-0"
                title="Unsaved changes"
              />
            )}

            {/* Close Tab Button (X) */}
            <button
              onClick={(e) => handleCloseTab(e, tab.id)}
              title="Close Tab (Ctrl+W)"
              aria-label={`Close ${tab.name}`}
              className="text-pea-text/70 hover:text-white p-1 sm:p-0.5 rounded-xs hover:bg-red-500/30 cursor-pointer ml-1 touch-manipulation min-w-[20px] min-h-[20px] sm:min-w-[16px] sm:min-h-[16px] flex items-center justify-center transition-colors"
            >
              <X size={11} />
            </button>
          </div>
        );
      })}

      {/* New Project Tab Button (+) */}
      <button
        onClick={() => openModal('new-doc')}
        title="Create New Document (Ctrl+N)"
        aria-label="New Document"
        className="w-8 h-8 sm:w-6 sm:h-6 flex items-center justify-center text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs cursor-pointer ml-1 touch-manipulation shrink-0 transition-colors"
      >
        <Plus size={13} />
      </button>
    </nav>
  );
};
