import React, { useEffect, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { LayersPanel } from './LayersPanel';
import { ChannelsPanel } from './ChannelsPanel';
import { PathsPanel } from './PathsPanel';
import { HistoryPanel } from './HistoryPanel';
import { ColorPanel } from './ColorPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { HistogramPanel } from './HistogramPanel';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';
import { Layers, X, Eye, Spline, ChevronUp, ChevronDown } from 'lucide-react';

type SecondaryTab = 'history' | 'color' | 'properties' | 'histogram';

const COLLAPSE_KEY = 'photoeditooo:secondary-panels-collapsed';

function readCollapsed(): boolean {
  try {
    return window.localStorage.getItem(COLLAPSE_KEY) === '1';
  } catch {
    return false;
  }
}

export const RightSidebar: React.FC = () => {
  const { rightSidebarTab, setRightSidebarTab, isSidebarOpen, setSidebarOpen } = useEditorStore();
  const [secondaryTab, setSecondaryTabState] = useState<SecondaryTab>('history');
  // Layers is the most-used panel; collapsing the upper group hands it the full height.
  const [secondaryCollapsed, setSecondaryCollapsedState] = useState<boolean>(readCollapsed);

  const setSecondaryCollapsed = (collapsed: boolean) => {
    setSecondaryCollapsedState(collapsed);
    try {
      window.localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      // Storage unavailable: the choice simply lasts for this session.
    }
  };

  /** Choosing a tab is a request to see it, so it also expands a collapsed group. */
  const setSecondaryTab = (tab: SecondaryTab) => {
    setSecondaryTabState(tab);
    if (secondaryCollapsed) setSecondaryCollapsed(false);
  };
  const activeLayerId = useEditorStore((state) => state.activeLayerId);
  const activeLayerType = useEditorStore(
    (state) => state.layers.find((layer) => layer.id === state.activeLayerId)?.type
  );

  // Selecting a vector shape opens its editable properties automatically.
  // A collapsed group stays collapsed: that was the user's explicit choice.
  useEffect(() => {
    if (activeLayerType === 'shape') {
      setSecondaryTabState('properties');
    }
  }, [activeLayerId, activeLayerType]);

  const sidebarContent = (
    <div className="flex flex-col h-full bg-pea-panel select-none">
      {/* Mobile Drawer Header with Close Button */}
      <div className="flex items-center justify-between px-3 py-2 bg-pea-darkest border-b border-pea-border md:hidden">
        <div className="flex items-center space-x-2">
          <PhotoeditoooIcon size={14} />
          <span className="font-semibold text-pea-bright text-xs">Workstation Panels</span>
        </div>
        <button
          onClick={() => setSidebarOpen(false)}
          className="p-1 text-pea-text hover:text-pea-bright cursor-pointer"
        >
          <X size={15} />
        </button>
      </div>

      {/* Top Half: History, Color, Properties */}
      <div
        className={`flex flex-col min-h-0 border-b border-pea-border shrink-0 ${secondaryCollapsed ? '' : 'h-56'}`}
      >
        {/* Tabs header */}
        <div className="flex min-w-0 overflow-hidden bg-pea-darker border-b border-pea-border text-ui-xs">
          <button
            onClick={() => setSecondaryTab('history')}
            className={`flex-auto min-w-0 py-2.5 sm:py-1.5 px-1.5 flex items-center justify-center border-r border-pea-border font-medium whitespace-nowrap transition-colors ${
              !secondaryCollapsed && secondaryTab === 'history'
                ? 'bg-pea-panel text-pea-bright border-b-2 border-b-pea-accent'
                : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            <span>History</span>
          </button>
          <button
            onClick={() => setSecondaryTab('color')}
            className={`flex-auto min-w-0 py-2.5 sm:py-1.5 px-1.5 flex items-center justify-center border-r border-pea-border font-medium whitespace-nowrap transition-colors ${
              !secondaryCollapsed && secondaryTab === 'color'
                ? 'bg-pea-panel text-pea-bright border-b-2 border-b-pea-accent'
                : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            <span>Color</span>
          </button>
          <button
            onClick={() => setSecondaryTab('properties')}
            className={`flex-auto min-w-0 py-2.5 sm:py-1.5 px-1.5 flex items-center justify-center border-r border-pea-border font-medium whitespace-nowrap transition-colors ${
              !secondaryCollapsed && secondaryTab === 'properties'
                ? 'bg-pea-panel text-pea-bright border-b-2 border-b-pea-accent'
                : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            <span>Info</span>
          </button>
          <button
            onClick={() => setSecondaryTab('histogram')}
            className={`flex-auto min-w-0 py-2.5 sm:py-1.5 px-1.5 flex items-center justify-center font-medium whitespace-nowrap transition-colors ${
              !secondaryCollapsed && secondaryTab === 'histogram'
                ? 'bg-pea-panel text-pea-bright border-b-2 border-b-pea-accent'
                : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            <span>Histogram</span>
          </button>
          <button
            type="button"
            onClick={() => setSecondaryCollapsed(!secondaryCollapsed)}
            aria-expanded={!secondaryCollapsed}
            aria-controls="secondary-panel-content"
            aria-label={secondaryCollapsed ? 'Expand panel group' : 'Collapse panel group to give Layers more room'}
            title={secondaryCollapsed ? 'Expand' : 'Collapse'}
            className="px-1.5 flex items-center justify-center border-l border-pea-border text-pea-text hover:text-pea-bright hover:bg-pea-hover cursor-pointer transition-colors"
          >
            {secondaryCollapsed ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
          </button>
        </div>

        {/* Tab content */}
        <div id="secondary-panel-content" className={`flex-1 overflow-hidden ${secondaryCollapsed ? 'hidden' : ''}`}>
          {secondaryTab === 'history' ? (
            <HistoryPanel />
          ) : secondaryTab === 'color' ? (
            <ColorPanel />
          ) : secondaryTab === 'properties' ? (
            <PropertiesPanel />
          ) : (
            <HistogramPanel />
          )}
        </div>
      </div>

      {/* Bottom Half: Layers | Channels | Paths */}
      <div className="flex-1 flex flex-col min-h-0">
        {/* Tabs header */}
        <div role="tablist" aria-label="Primary workspace panels" className="flex bg-pea-darker border-b border-pea-border text-xs">
          <button
            type="button"
            role="tab"
            aria-selected={rightSidebarTab === 'layers'}
            onClick={() => setRightSidebarTab('layers')}
            className={`flex-1 py-2.5 sm:py-1.5 flex items-center justify-center space-x-1.5 border-r border-pea-border font-medium transition-colors ${
              rightSidebarTab === 'layers'
                ? 'bg-pea-panel text-pea-bright border-b-2 border-b-pea-accent'
                : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            <Layers size={13} />
            <span>Layers</span>
          </button>
          <button
            onClick={() => setRightSidebarTab('channels')}
            className={`flex-1 py-2.5 sm:py-1.5 flex items-center justify-center space-x-1.5 border-r border-pea-border font-medium transition-colors ${
              rightSidebarTab === 'channels'
                ? 'bg-pea-panel text-pea-bright border-b-2 border-b-pea-accent'
                : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            <Eye size={13} />
            <span>Channels</span>
          </button>
          <button
            onClick={() => setRightSidebarTab('paths')}
            className={`flex-1 py-2.5 sm:py-1.5 flex items-center justify-center space-x-1.5 font-medium transition-colors ${
              rightSidebarTab === 'paths'
                ? 'bg-pea-panel text-pea-bright border-b-2 border-b-pea-accent'
                : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            <Spline size={13} />
            <span>Paths</span>
          </button>
        </div>

        {/* Tab content */}
        <div className="flex-1 overflow-hidden">
          {rightSidebarTab === 'layers' ? (
            <LayersPanel />
          ) : rightSidebarTab === 'channels' ? (
            <ChannelsPanel />
          ) : (
            <PathsPanel />
          )}
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop docked sidebar */}
      <div className="hidden md:flex w-64 min-w-0 overflow-hidden border-l border-pea-border flex-col h-full z-30 shrink-0">
        {sidebarContent}
      </div>

      {/* Mobile slide-out drawer overlay */}
      {isSidebarOpen && (
        <div className="fixed inset-0 z-[150] flex md:hidden">
          {/* Backdrop */}
          <div
            onClick={() => setSidebarOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-2xs animate-backdrop-enter"
          />

          {/* Drawer container */}
          <div className="relative ml-auto w-72 max-w-[85vw] h-full pb-[env(safe-area-inset-bottom)] shadow-modal border-l border-pea-border z-10">
            {sidebarContent}
          </div>
        </div>
      )}
    </>
  );
};
