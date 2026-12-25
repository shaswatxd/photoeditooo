import React, { useEffect, useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';
import { X, Plus, Home } from 'lucide-react';

/** Room left beside a tab scrolled into view, so its neighbours still peek out. */
const TAB_SCROLL_MARGIN = 24;

/** Scrolls the strip sideways, and only the strip, until `tab` is fully visible. */
export function scrollTabIntoView(strip: HTMLElement, tab: HTMLElement): void {
  const stripBox = strip.getBoundingClientRect();
  const tabBox = tab.getBoundingClientRect();
  let delta = 0;
  if (tabBox.left < stripBox.left) delta = tabBox.left - stripBox.left - TAB_SCROLL_MARGIN;
  else if (tabBox.right > stripBox.right) delta = tabBox.right - stripBox.right + TAB_SCROLL_MARGIN;
  if (delta === 0) return;
  const reduceMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const left = strip.scrollLeft + delta;
  if (typeof strip.scrollTo === 'function') {
    strip.scrollTo({ left, behavior: reduceMotion ? 'auto' : 'smooth' });
  } else {
    strip.scrollLeft = left;
  }
}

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

  const stripRef = useRef<HTMLElement>(null);
  const tabRefs = useRef(new Map<string, HTMLDivElement>());
  const activeTabId = isWelcomeScreen ? null : activeDoc.id;
  const tabCount = openTabs.length;

  // A tab opened or switched to off the edge of a crowded strip comes into view.
  useEffect(() => {
    const strip = stripRef.current;
    const tab = activeTabId ? tabRefs.current.get(activeTabId) : undefined;
    if (strip && tab) scrollTabIntoView(strip, tab);
  }, [activeTabId, tabCount]);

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
      ref={stripRef}
      role="tablist"
      aria-label="Open documents"
      className={`${
        // Phones: one open photo needs no tab, Home is in the top bar.
        tabCount < (isWelcomeScreen ? 1 : 2) ? 'max-md:hidden' : ''
      } h-9 sm:h-7 bg-pea-darkest border-b border-pea-border flex items-center px-1.5 select-none overflow-x-auto no-scrollbar text-xs space-x-1 shrink-0 touch-manipulation`}
      style={{ WebkitOverflowScrolling: 'touch' }}
    >
      {/* Home / Start Screen Tab Button */}
      <button
        type="button"
        onClick={() => setWelcomeScreen(true)}
        title="Start screen (Alt+H)"
        className={`flex items-center space-x-1.5 px-2.5 py-1.5 sm:py-1 rounded-t-xs text-ui-xs font-medium transition-colors cursor-pointer border-r border-l border-pea-border touch-manipulation min-h-[32px] sm:min-h-[24px] ${
          isWelcomeScreen
            ? 'bg-pea-darker border-t-2 border-t-pea-accent text-pea-bright shadow-2xs'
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
            ref={(el) => {
              if (el) tabRefs.current.set(tab.id, el);
              else tabRefs.current.delete(tab.id);
            }}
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
            className={`group flex shrink-0 items-center space-x-1.5 px-2.5 py-1.5 sm:py-1 border-r border-l border-pea-border font-medium rounded-t-xs cursor-pointer transition-colors min-h-[32px] sm:min-h-[24px] touch-manipulation ${
              isActive
                ? 'bg-pea-darker border-t-2 border-t-pea-accent text-pea-bright shadow-2xs'
                : 'bg-pea-darkest/70 text-pea-text hover:text-pea-bright hover:bg-pea-darker/50'
            }`}
          >
            <PhotoeditoooIcon size={12} className="shrink-0 opacity-80 group-hover:opacity-100" />
            <span className="truncate max-w-[120px] sm:max-w-[160px] text-ui-xs">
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
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onMouseDown={(e) => e.stopPropagation()}
              onClick={(e) => handleCloseTab(e, tab.id)}
              title="Close tab (Ctrl+W)"
              aria-label={`Close ${tab.name}`}
              className="text-pea-text/70 hover:text-white rounded-xs hover:bg-red-500/35 active:bg-red-500/50 cursor-pointer ml-1 shrink-0 touch-manipulation w-7 h-7 sm:w-5 sm:h-5 flex items-center justify-center transition-colors"
            >
              <X size={12} aria-hidden="true" />
            </button>
          </div>
        );
      })}

      {/* New Project Tab Button (+) */}
      <button
        type="button"
        onClick={() => openModal('new-doc')}
        title="Create new document (Ctrl+N)"
        aria-label="New document"
        className="w-8 h-8 sm:w-6 sm:h-6 flex items-center justify-center text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs cursor-pointer ml-1 touch-manipulation shrink-0 transition-colors"
      >
        <Plus size={13} />
      </button>
    </nav>
  );
};
