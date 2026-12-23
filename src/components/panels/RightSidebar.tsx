import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { LayersPanel } from './LayersPanel';
import { ChannelsPanel } from './ChannelsPanel';
import { PathsPanel } from './PathsPanel';
import { HistoryPanel } from './HistoryPanel';
import { ColorPanel } from './ColorPanel';
import { PropertiesPanel } from './PropertiesPanel';
import { HistogramPanel } from './HistogramPanel';
import { ActionsPanel } from './ActionsPanel';
import { EscapeToCancel } from '../common/EscapeToCancel';
import { Layers, X, Eye, Spline, ChevronUp, ChevronDown } from 'lucide-react';

type SecondaryTab = 'history' | 'color' | 'properties' | 'histogram' | 'actions';

const SECONDARY_TABS: [SecondaryTab, string][] = [
  ['history', 'History'],
  ['actions', 'Actions'],
  ['color', 'Color'],
  ['properties', 'Info'],
  ['histogram', 'Histogram'],
];

type PrimaryTab = 'layers' | 'channels' | 'paths';

const PANELS: Record<PrimaryTab | SecondaryTab, React.FC> = {
  layers: LayersPanel,
  channels: ChannelsPanel,
  paths: PathsPanel,
  history: HistoryPanel,
  actions: ActionsPanel,
  color: ColorPanel,
  properties: PropertiesPanel,
  histogram: HistogramPanel,
};

/** One row of tabs on phones, the most used first. */
const PHONE_TABS: [PrimaryTab | SecondaryTab, string][] = [
  ['layers', 'Layers'],
  ['history', 'History'],
  ['color', 'Color'],
  ['properties', 'Info'],
  ['actions', 'Actions'],
  ['channels', 'Channels'],
  ['paths', 'Paths'],
  ['histogram', 'Histogram'],
];

const PHONE = '(max-width: 767px)';
const onPhoneChange = (notify: () => void) => {
  const query = window.matchMedia(PHONE);
  query.addEventListener('change', notify);
  return () => query.removeEventListener('change', notify);
};

/** A panel tab: the selected one gets a blue underline that fades in. */
const PanelTab: React.FC<{
  selected: boolean;
  onSelect: () => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
  children: React.ReactNode;
}> = ({ selected, onSelect, onKeyDown, children }) => (
  <button
    type="button"
    role="tab"
    aria-selected={selected}
    tabIndex={selected ? 0 : -1}
    onClick={onSelect}
    onKeyDown={onKeyDown}
    className={`flex-auto min-w-0 max-md:min-w-fit py-2.5 sm:py-1.5 px-1.5 flex items-center justify-center gap-1.5 font-medium whitespace-nowrap cursor-pointer transition-[color,background-color,box-shadow] duration-200 ${
      selected
        ? 'bg-pea-panel text-pea-bright shadow-[inset_0_-2px_0_rgb(var(--color-accent))]'
        : 'text-pea-text shadow-[inset_0_-2px_0_transparent] hover:text-pea-bright hover:bg-pea-hover'
    }`}
  >
    {children}
  </button>
);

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
  const isPhone = useSyncExternalStore(onPhoneChange, () => window.matchMedia(PHONE).matches);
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

  const handleTabKeyDown = <T extends string>(
    e: React.KeyboardEvent<HTMLButtonElement>,
    ids: readonly T[],
    current: T,
    select: (next: T) => void
  ) => {
    const idx = ids.indexOf(current);
    if (idx < 0) return;
    let nextIdx: number;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % ids.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + ids.length) % ids.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = ids.length - 1;
    else return;

    e.preventDefault();
    select(ids[nextIdx]);
    const tablist = e.currentTarget.closest('[role="tablist"]');
    const tabs = tablist?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
    tabs?.[nextIdx]?.focus();
  };

  const primaryTabs = ['layers', 'channels', 'paths'] as const;
  const secondaryTabIds = SECONDARY_TABS.map(([id]) => id);

  const PrimaryPanel = PANELS[rightSidebarTab];
  const SecondaryPanel = PANELS[secondaryTab];

  const sidebarContent = (
    <div className="flex flex-col h-full bg-pea-panel select-none">
      {/* Top Half: History, Color, Properties */}
      <div
        className={`flex flex-col min-h-0 border-b border-pea-border shrink-0 ${secondaryCollapsed ? '' : 'h-56'}`}
      >
        {/* Tabs header */}
        <div role="tablist" aria-label="Info panels" className="flex min-w-0 bg-pea-darker border-b border-pea-border text-ui-sm">
          <div className="flex flex-1 min-w-0 overflow-x-auto no-scrollbar">
          {SECONDARY_TABS.map(([id, label]) => (
            <PanelTab
              key={id}
              selected={!secondaryCollapsed && secondaryTab === id}
              onSelect={() => setSecondaryTab(id)}
              onKeyDown={(e) => handleTabKeyDown(e, secondaryTabIds, secondaryTab, setSecondaryTab)}
            >
              {label}
            </PanelTab>
          ))}
          </div>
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
        <div
          key={secondaryTab}
          id="secondary-panel-content"
          role="tabpanel"
          className={`flex-1 overflow-hidden animate-panel-in ${secondaryCollapsed ? 'hidden' : ''}`}
        >
          <SecondaryPanel />
        </div>
      </div>

      {/* Bottom Half: Layers | Channels | Paths */}
      <div className="flex-1 flex flex-col min-h-0">
        {/* Tabs header */}
        <div role="tablist" aria-label="Layers, channels and paths" className="flex bg-pea-darker border-b border-pea-border text-ui-sm">
          <PanelTab
            selected={rightSidebarTab === 'layers'}
            onSelect={() => setRightSidebarTab('layers')}
            onKeyDown={(e) => handleTabKeyDown(e, primaryTabs, rightSidebarTab, setRightSidebarTab)}
          >
            <Layers size={13} aria-hidden="true" />
            <span>Layers</span>
          </PanelTab>
          <PanelTab
            selected={rightSidebarTab === 'channels'}
            onSelect={() => setRightSidebarTab('channels')}
            onKeyDown={(e) => handleTabKeyDown(e, primaryTabs, rightSidebarTab, setRightSidebarTab)}
          >
            <Eye size={13} aria-hidden="true" />
            <span>Channels</span>
          </PanelTab>
          <PanelTab
            selected={rightSidebarTab === 'paths'}
            onSelect={() => setRightSidebarTab('paths')}
            onKeyDown={(e) => handleTabKeyDown(e, primaryTabs, rightSidebarTab, setRightSidebarTab)}
          >
            <Spline size={13} aria-hidden="true" />
            <span>Paths</span>
          </PanelTab>
        </div>

        {/* Tab content */}
        <div key={rightSidebarTab} role="tabpanel" className="flex-1 overflow-hidden animate-panel-in">
          <PrimaryPanel />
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

      {/* Phones only: left in the page on a desktop, an open dialog would switch off every shortcut. */}
      {isPhone && isSidebarOpen && <PanelsSheet onClose={() => setSidebarOpen(false)} />}
    </>
  );
};

/** The panels on phones: a bottom sheet, with the photo still in view above it. Pull it down to close. */
const PanelsSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { rightSidebarTab, setRightSidebarTab } = useEditorStore();
  const [secondary, setSecondary] = useState<SecondaryTab | null>(null);
  const current = secondary ?? rightSidebarTab;
  const Panel = PANELS[current];

  const select = (id: PrimaryTab | SecondaryTab) => {
    if (id === 'layers' || id === 'channels' || id === 'paths') {
      setRightSidebarTab(id);
      setSecondary(null);
    } else {
      setSecondary(id);
    }
  };

  return (
    <div className="fixed inset-0 z-150 flex items-center justify-center">
      <EscapeToCancel onEscape={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Panels"
        className="relative z-10 h-[58dvh] flex flex-col bg-pea-panel border-pea-border shadow-modal overflow-hidden select-none"
      >
        <div className="flex items-center justify-between pl-4 pr-3 bg-pea-darkest shrink-0">
          <span className="font-semibold text-pea-bright text-xs">Panels</span>
          <button
            type="button"
            aria-label="Close panels"
            onClick={onClose}
            className="text-pea-text hover:text-pea-bright cursor-pointer"
          >
            <X size={18} />
          </button>
        </div>
        <div
          role="tablist"
          aria-label="Panels"
          className="flex shrink-0 overflow-x-auto no-scrollbar bg-pea-darker border-b border-pea-border text-xs"
        >
          {PHONE_TABS.map(([id, label]) => (
            <PanelTab key={id} selected={current === id} onSelect={() => select(id)}>
              <span className="px-1.5">{label}</span>
            </PanelTab>
          ))}
        </div>
        <div key={current} role="tabpanel" aria-label={current} className="flex-1 min-h-0 overflow-hidden animate-panel-in">
          <Panel />
        </div>
      </div>
      {/* Clear, so changes to a layer can be seen on the photo. */}
      <div onClick={onClose} aria-hidden="true" className="absolute inset-0" />
    </div>
  );
};
