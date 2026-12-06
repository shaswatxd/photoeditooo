import React, { useMemo, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  AUTOSAVE_INTERVAL_OPTIONS,
  HISTORY_STEP_MAX,
  HISTORY_STEP_MIN,
  useSettingsStore,
} from '../../store/useSettingsStore';
import { autosave } from '../../core/io/autosave';
import { FilterRunner } from '../../core/workers/FilterRunner';
import { APP_NAME, APP_VERSION, DEVELOPER_CREDIT, APP_LICENSE } from '../../config/appInfo';
import { notify } from '../common/ToastContainer';
import { PhotoeditoooLogo } from '../brand/PhotoeditoooLogo';
import { EscapeToCancel } from '../common/EscapeToCancel';
import {
  X,
  SlidersHorizontal,
  Cpu,
  HardDrive,
  ShieldCheck,
  Info,
  Check,
  Trash2,
  RotateCcw,
  Ruler,
  LayoutGrid,
  Magnet,
  History,
  Heart,
  Search,
  Maximize2,
  Lock,
  Database,
  EyeOff,
  Globe,
  Sparkles,
} from 'lucide-react';

type SectionId = 'general' | 'performance' | 'autosave' | 'privacy' | 'about';

const SECTIONS: { id: SectionId; label: string; icon: React.ReactNode }[] = [
  { id: 'general', label: 'General', icon: <SlidersHorizontal size={14} /> },
  { id: 'performance', label: 'Performance', icon: <Cpu size={14} /> },
  { id: 'autosave', label: 'Autosave', icon: <HardDrive size={14} /> },
  { id: 'privacy', label: 'Privacy & Data', icon: <ShieldCheck size={14} /> },
  { id: 'about', label: 'About & Credits', icon: <Info size={14} /> },
];

const FEATURES = [
  'Layered raster engine with 16 blend modes',
  'Multi-layer selection, groups & clipping masks',
  'Editable layer styles & adjustment layers',
  'PSD import/export with groups and masks',
  '12 worker-backed filters & 12 Looks presets',
  'Project autosave and crash recovery',
  'Mobile bottom toolbar & multi-finger gestures',
  'Rulers, guides, smart guides and snapping',
];

const Toggle: React.FC<{
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}> = ({ checked, onChange, label, disabled }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-[26px] w-[44px] shrink-0 items-center rounded-full transition-colors duration-200 ${
      checked ? 'bg-pea-accent shadow-[inset_0_1px_2px_rgba(0,0,0,0.25)]' : 'bg-[#3b3e4a]'
    } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
  >
    <span
      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.4)] transition-transform duration-300 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
        checked ? 'translate-x-[21px]' : 'translate-x-[3px]'
      }`}
    />
  </button>
);

const SettingRow: React.FC<{
  title: string;
  description: string;
  icon?: React.ReactNode;
  shortcut?: string;
  badge?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, description, icon, shortcut, badge, children }) => (
  <div className="flex items-center justify-between gap-4 px-3.5 py-3 transition-colors hover:bg-pea-hover/25">
    <div className="flex items-start gap-3 min-w-0">
      {icon && (
        <span className="w-8 h-8 rounded-md bg-pea-panel border border-pea-border/70 flex items-center justify-center text-pea-text/80 shrink-0 mt-0.5">
          {icon}
        </span>
      )}
      <div className="min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-ui-sm font-medium text-pea-bright">{title}</p>
          {shortcut && (
            <kbd className="px-1.5 py-0.5 rounded-xs bg-pea-darkest border border-pea-border/80 font-mono text-ui-xs text-pea-text/80">
              {shortcut}
            </kbd>
          )}
          {badge}
        </div>
        <p className="text-ui-xs text-pea-text/75 leading-relaxed mt-0.5">{description}</p>
      </div>
    </div>
    <div className="shrink-0">{children}</div>
  </div>
);

const SectionTitle: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
  <div className="mb-3">
    <h3 className="text-ui-md font-semibold text-pea-bright">{title}</h3>
    <p className="text-ui-xs text-pea-text/70 mt-0.5">{subtitle}</p>
  </div>
);

function formatBytesToMb(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const SettingsModal: React.FC = () => {
  const modalOpen = useEditorStore((state) => state.modalOpen);
  const openModal = useEditorStore((state) => state.openModal);
  const requestDiscardConfirmation = useEditorStore((state) => state.requestDiscardConfirmation);
  const fitToScreen = useEditorStore((state) => state.fitToScreen);
  const rulerVisible = useEditorStore((state) => state.rulerVisible);
  const gridVisible = useEditorStore((state) => state.gridVisible);
  const snapToGuides = useEditorStore((state) => state.snapToGuides);
  const toggleRuler = useEditorStore((state) => state.toggleRuler);
  const toggleGrid = useEditorStore((state) => state.toggleGrid);
  const setSnapToGuides = useEditorStore((state) => state.setSnapToGuides);
  const history = useEditorStore((state) => state.history);

  const settings = useSettingsStore();
  const updateSetting = useSettingsStore((state) => state.update);
  const resetSettings = useSettingsStore((state) => state.reset);

  const [activeSection, setActiveSection] = useState<SectionId>('general');
  const [searchQuery, setSearchQuery] = useState('');

  const isOpen = modalOpen === 'settings';
  const lastAutosave = useMemo(
    () => (isOpen ? autosave.getLastSavedAt() : null),
    [isOpen]
  );

  if (!isOpen) return null;

  const workerSupported = FilterRunner.isWorkerSupported();
  const retainedBytes = history.getTotalMemoryBytes();
  const maxMemoryBytes = history.getMaxMemoryBytes();
  const memoryPct = Math.min(100, Math.round((retainedBytes / Math.max(1, maxMemoryBytes)) * 100));

  const confirmClearAutosave = () => {
    requestDiscardConfirmation(
      () => {
        void autosave.clear();
        notify('Autosave data deleted from this device', 'success');
      },
      'The autosave snapshot stored on this device will be deleted. Unsaved documents cannot be recovered after this. Your current document stays open.',
      'Delete Autosave Data?',
      {
        confirmLabel: 'Delete Data',
        cancelLabel: 'Keep It',
        tone: 'danger',
        alwaysPrompt: true,
      }
    );
  };

  const handleResetWorkspace = () => {
    if (rulerVisible) toggleRuler();
    if (gridVisible) toggleGrid();
    setSnapToGuides(true);
    fitToScreen();
    notify('Workspace reset', 'info');
  };

  const handleResetAllSettings = () => {
    resetSettings();
    notify('All settings restored to defaults', 'info');
  };

  const query = searchQuery.trim().toLowerCase();

  const searchableItems: Array<{
    id: string;
    section: string;
    keywords: string;
    render: React.ReactNode;
  }> = [
    {
      id: 'rulers',
      section: 'General',
      keywords: 'rulers guides ctrl+r measurements canvas edge',
      render: (
        <SettingRow
          key="rulers"
          title="Rulers"
          shortcut="Ctrl+R"
          description="Show document rulers along the top and left edges."
          icon={<Ruler size={15} />}
        >
          <Toggle checked={rulerVisible} onChange={() => toggleRuler()} label="Toggle rulers" />
        </SettingRow>
      ),
    },
    {
      id: 'grid',
      section: 'General',
      keywords: 'pixel grid alignment overlay canvas',
      render: (
        <SettingRow
          key="grid"
          title="Pixel grid"
          description="Overlay a 50 px grid on the canvas for alignment checks."
          icon={<LayoutGrid size={15} />}
        >
          <Toggle checked={gridVisible} onChange={() => toggleGrid()} label="Toggle grid" />
        </SettingRow>
      ),
    },
    {
      id: 'snap',
      section: 'General',
      keywords: 'snap guides smart guides move align',
      render: (
        <SettingRow
          key="snap"
          title="Snap to guides"
          description="Snap moved layers and shapes to guides and smart guides."
          icon={<Magnet size={15} />}
        >
          <Toggle
            checked={snapToGuides}
            onChange={(next) => setSnapToGuides(next)}
            label="Toggle snap to guides"
          />
        </SettingRow>
      ),
    },
    {
      id: 'worker',
      section: 'Performance',
      keywords: 'background worker filters web worker speed performance',
      render: (
        <SettingRow
          key="worker"
          title="Background worker for filters"
          description={
            workerSupported
              ? 'Run Filter Gallery and adjustment previews in a Web Worker so the interface stays responsive.'
              : 'Web Workers are not available in this browser, so filters run on the main thread.'
          }
          icon={<Cpu size={15} />}
          badge={
            <span
              className={`px-1.5 py-0.5 rounded-xs text-ui-xs font-medium ${
                workerSupported
                  ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                  : 'bg-pea-panel text-pea-muted border border-pea-border'
              }`}
            >
              {workerSupported ? 'Active' : 'Unavailable'}
            </span>
          }
        >
          <Toggle
            checked={settings.useWorkerForFilters && workerSupported}
            onChange={(next) => updateSetting({ useWorkerForFilters: next })}
            label="Toggle background worker"
            disabled={!workerSupported}
          />
        </SettingRow>
      ),
    },
    {
      id: 'segmentation',
      section: 'Performance',
      keywords: 'ai segmentation model quality remove background subject 16mb',
      render: (
        <SettingRow
          key="segmentation"
          title="High-quality segmentation model"
          description="Downloads the multiclass model on first use and caches it locally. Leave off to use the lightweight 250 KB default."
          icon={<Sparkles size={15} />}
          badge={
            <span className="px-1.5 py-0.5 rounded-xs bg-pea-panel border border-pea-border text-ui-xs text-pea-text/80 font-mono">
              16 MB
            </span>
          }
        >
          <Toggle
            checked={settings.highQualitySegmentation}
            onChange={(next) => updateSetting({ highQualitySegmentation: next })}
            label="Toggle high-quality segmentation model"
          />
        </SettingRow>
      ),
    },
    {
      id: 'history-steps',
      section: 'Performance',
      keywords: 'undo history steps memory snapshots budget',
      render: (
        <SettingRow
          key="history-steps"
          title="Undo history steps"
          description="How many snapshots are kept. Lower values use less memory on large documents."
          icon={<History size={15} />}
        >
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={HISTORY_STEP_MIN}
              max={HISTORY_STEP_MAX}
              step={5}
              value={settings.historySteps}
              onChange={(e) => updateSetting({ historySteps: Number(e.target.value) })}
              aria-label="Undo history steps"
              className="w-24 accent-pea-accent cursor-pointer"
            />
            <span className="px-2 py-0.5 rounded-xs bg-pea-darkest border border-pea-border font-mono text-ui-xs text-pea-bright min-w-[2.5rem] text-center">
              {settings.historySteps}
            </span>
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'autosave-enable',
      section: 'Autosave',
      keywords: 'autosave recovery backup indexeddb crash',
      render: (
        <SettingRow
          key="autosave-enable"
          title="Enable autosave"
          description="Keep a recoverable snapshot of the current document while it has unsaved changes."
          icon={<HardDrive size={15} />}
        >
          <Toggle
            checked={settings.autosaveEnabled}
            onChange={(next) => updateSetting({ autosaveEnabled: next })}
            label="Toggle autosave"
          />
        </SettingRow>
      ),
    },
    {
      id: 'autosave-interval',
      section: 'Autosave',
      keywords: 'autosave interval seconds frequency timer',
      render: (
        <SettingRow
          key="autosave-interval"
          title="Autosave interval"
          description="How often the snapshot is refreshed. Shorter intervals recover more recent work."
          icon={<History size={15} />}
        >
          <div
            role="group"
            aria-label="Autosave interval"
            className="inline-flex rounded-sm bg-pea-darkest border border-pea-border p-0.5 gap-0.5"
          >
            {AUTOSAVE_INTERVAL_OPTIONS.map((ms) => {
              const selected = settings.autosaveIntervalMs === ms;
              return (
                <button
                  key={ms}
                  type="button"
                  disabled={!settings.autosaveEnabled}
                  aria-pressed={selected}
                  onClick={() => updateSetting({ autosaveIntervalMs: ms })}
                  className={`px-2 py-1 rounded-xs font-mono text-ui-xs transition-all duration-150 cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    selected
                      ? 'bg-pea-active text-pea-bright font-medium shadow-sm'
                      : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover/60'
                  }`}
                >
                  {ms / 1000}s
                </button>
              );
            })}
          </div>
        </SettingRow>
      ),
    },
  ];

  const searchMatches = query
    ? searchableItems.filter(
        (item) =>
          item.keywords.includes(query) || item.section.toLowerCase().includes(query)
      )
    : [];

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 select-none animate-backdrop-enter"
      onClick={() => openModal(null)}
      role="presentation"
    >
      <EscapeToCancel onEscape={() => openModal(null)} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[740px] max-h-[88vh] bg-pea-panel border border-pea-border/90 rounded-xl shadow-modal overflow-hidden flex flex-col text-pea-text animate-modal-enter"
      >
        {/* Header with search */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 bg-pea-darker border-b border-pea-border shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-md bg-pea-accent/15 border border-pea-accent/30 flex items-center justify-center text-pea-accent">
              <SlidersHorizontal size={15} />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="settings-dialog-title" className="text-ui-base font-semibold text-pea-bright tracking-wide">
                  Preferences
                </h2>
                <span className="px-1.5 py-0.5 rounded-xs bg-pea-panel border border-pea-border text-ui-xs font-mono text-pea-text/70">
                  v{APP_VERSION}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-1 sm:flex-initial justify-end">
            <div className="relative flex-1 sm:w-52 max-w-xs">
              <Search
                size={13}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-pea-muted pointer-events-none"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search settings..."
                aria-label="Search settings"
                className="w-full pl-8 pr-7 py-1.5 bg-pea-darkest border border-pea-border rounded-sm text-ui-xs text-pea-bright placeholder:text-pea-muted focus:outline-none focus:border-pea-accent transition-colors"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-pea-muted hover:text-pea-bright cursor-pointer"
                >
                  <X size={12} />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => openModal(null)}
              aria-label="Close settings"
              className="text-pea-text/70 hover:text-white hover:bg-pea-hover p-1.5 rounded-sm transition-colors cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Body: section rail + content */}
        <div className="flex-1 flex min-h-0 flex-col sm:flex-row">
          <nav
            aria-label="Settings sections"
            className="sm:w-52 shrink-0 bg-pea-darker/60 border-b sm:border-b-0 sm:border-r border-pea-border flex sm:flex-col overflow-x-auto sm:overflow-x-visible p-2 gap-1"
          >
            {SECTIONS.map((section) => {
              const active = !query && activeSection === section.id;
              let badge: React.ReactNode = null;
              if (section.id === 'autosave') {
                badge = (
                  <span
                    className={`px-1.5 py-0.5 rounded-xs font-mono text-ui-xs ${
                      settings.autosaveEnabled
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-pea-panel text-pea-muted'
                    }`}
                  >
                    {settings.autosaveEnabled ? 'ON' : 'OFF'}
                  </span>
                );
              } else if (section.id === 'performance') {
                badge = (
                  <span className="px-1.5 py-0.5 rounded-xs bg-pea-panel font-mono text-ui-xs text-pea-text/80">
                    {settings.historySteps}
                  </span>
                );
              }

              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveSection(section.id);
                  }}
                  aria-current={active ? 'page' : undefined}
                  className={`relative flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-ui-xs whitespace-nowrap transition-all duration-150 cursor-pointer ${
                    active
                      ? 'bg-[#243455] text-[#cfe0ff] font-medium border border-[#35538c]'
                      : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover/70 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={active ? 'text-pea-accent' : 'text-pea-text/70'}>
                      {section.icon}
                    </span>
                    <span>{section.label}</span>
                  </span>
                  {badge}
                </button>
              );
            })}
          </nav>

          <div className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-5 space-y-4">
            {query ? (
              <section>
                <SectionTitle
                  title="Search results"
                  subtitle={`${searchMatches.length} matching preference${searchMatches.length === 1 ? '' : 's'} for "${searchQuery.trim()}"`}
                />
                {searchMatches.length > 0 ? (
                  <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
                    {searchMatches.map((item) => item.render)}
                  </div>
                ) : (
                  <div className="rounded-lg border border-pea-border/70 bg-pea-darker/50 p-6 text-center space-y-2">
                    <p className="text-ui-sm text-pea-bright font-medium">No matching preferences</p>
                    <p className="text-ui-xs text-pea-text/70">
                      Try searching for rulers, grid, worker, segmentation, history, or autosave.
                    </p>
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      className="mt-1 px-3 py-1 rounded-sm bg-pea-hover hover:bg-pea-active text-pea-bright text-ui-xs cursor-pointer"
                    >
                      Clear search
                    </button>
                  </div>
                )}
              </section>
            ) : (
              <>
                {activeSection === 'general' && (
                  <section className="space-y-4">
                    <SectionTitle
                      title="Workspace"
                      subtitle="Stored locally on this device and restored automatically on your next visit."
                    />
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
                      {searchableItems[0].render}
                      {searchableItems[1].render}
                      {searchableItems[2].render}
                    </div>

                    <div className="rounded-lg border border-pea-border/70 bg-pea-darker/40 p-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-ui-xs text-pea-text/75">Quick canvas actions</span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => fitToScreen()}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-pea-panel hover:bg-pea-hover border border-pea-border text-pea-bright text-ui-xs transition-colors cursor-pointer"
                        >
                          <Maximize2 size={12} />
                          <span>Fit on screen</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleResetWorkspace}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-pea-panel hover:bg-pea-hover border border-pea-border text-pea-text hover:text-pea-bright text-ui-xs transition-colors cursor-pointer"
                        >
                          <RotateCcw size={12} />
                          <span>Reset workspace</span>
                        </button>
                      </div>
                    </div>
                  </section>
                )}

                {activeSection === 'performance' && (
                  <section className="space-y-4">
                    <SectionTitle
                      title="Performance & Memory"
                      subtitle="Background worker, segmentation model quality, and undo memory limit."
                    />
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
                      {searchableItems[3].render}
                      {searchableItems[4].render}
                      {searchableItems[5].render}
                    </div>

                    {/* Live History Memory Budget card */}
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/50 p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-ui-xs">
                        <span className="font-medium text-pea-bright">History memory budget</span>
                        <span className="font-mono text-pea-text/80">
                          {formatBytesToMb(retainedBytes)} / {formatBytesToMb(maxMemoryBytes)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-pea-darkest overflow-hidden border border-pea-border/60">
                        <div
                          className="h-full rounded-full bg-pea-accent transition-all duration-300"
                          style={{ width: `${Math.max(2, memoryPct)}%` }}
                        />
                      </div>
                      <p className="text-ui-xs text-pea-text/65">
                        History stops at whichever limit is reached first: {settings.historySteps} steps or{' '}
                        {formatBytesToMb(maxMemoryBytes)}.
                      </p>
                    </div>
                  </section>
                )}

                {activeSection === 'autosave' && (
                  <section className="space-y-4">
                    <SectionTitle
                      title="Autosave & Recovery"
                      subtitle="Snapshots are saved locally to IndexedDB on this device. Nothing is uploaded."
                    />
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
                      {searchableItems[6].render}
                      {searchableItems[7].render}
                    </div>

                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/50 p-3.5 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 text-ui-xs">
                        <span
                          className={`w-2 h-2 rounded-full shrink-0 ${
                            settings.autosaveEnabled ? 'bg-emerald-400 animate-pulse' : 'bg-pea-muted'
                          }`}
                        />
                        <span className="text-pea-text/85">
                          {settings.autosaveEnabled
                            ? lastAutosave
                              ? `Last snapshot saved at ${new Date(lastAutosave).toLocaleTimeString()}`
                              : 'Active — waiting for the next document edit.'
                            : 'Autosave is turned off.'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={confirmClearAutosave}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-red-950/50 border border-red-900/60 hover:bg-red-900/60 text-red-200 text-ui-xs transition-colors cursor-pointer"
                      >
                        <Trash2 size={12} />
                        <span>Delete autosave data</span>
                      </button>
                    </div>
                  </section>
                )}

                {activeSection === 'privacy' && (
                  <section className="space-y-4">
                    <SectionTitle
                      title="Privacy & Data"
                      subtitle="Local files stay on your device. No accounts, tracking, or telemetry."
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="rounded-lg border border-pea-border/70 bg-pea-darker/60 p-3 space-y-1">
                        <div className="flex items-center gap-2 text-pea-bright text-ui-sm font-medium">
                          <Lock size={14} className="text-emerald-400" />
                          <span>Local-only decoding</span>
                        </div>
                        <p className="text-ui-xs text-pea-text/75 leading-relaxed">
                          Images, PSDs, and filters run strictly in your browser. Files are never uploaded.
                        </p>
                      </div>
                      <div className="rounded-lg border border-pea-border/70 bg-pea-darker/60 p-3 space-y-1">
                        <div className="flex items-center gap-2 text-pea-bright text-ui-sm font-medium">
                          <Database size={14} className="text-pea-accent" />
                          <span>IndexedDB snapshots</span>
                        </div>
                        <p className="text-ui-xs text-pea-text/75 leading-relaxed">
                          Crash recovery snapshots stay on this device until you clear them below.
                        </p>
                      </div>
                      <div className="rounded-lg border border-pea-border/70 bg-pea-darker/60 p-3 space-y-1">
                        <div className="flex items-center gap-2 text-pea-bright text-ui-sm font-medium">
                          <EyeOff size={14} className="text-pea-text" />
                          <span>Zero telemetry</span>
                        </div>
                        <p className="text-ui-xs text-pea-text/75 leading-relaxed">
                          No analytics, cookies, or usage tracking of your artwork or sessions.
                        </p>
                      </div>
                      <div className="rounded-lg border border-pea-border/70 bg-pea-darker/60 p-3 space-y-1">
                        <div className="flex items-center gap-2 text-pea-bright text-ui-sm font-medium">
                          <Globe size={14} className="text-sky-400" />
                          <span>Same-origin URL relay</span>
                        </div>
                        <p className="text-ui-xs text-pea-text/75 leading-relaxed">
                          Remote URLs try direct fetch first; CORS-blocked hosts fall back to `/api/proxy`.
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={confirmClearAutosave}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-pea-hover hover:bg-pea-active border border-pea-border text-pea-bright text-ui-xs transition-colors cursor-pointer"
                      >
                        <Trash2 size={12} />
                        <span>Delete autosave snapshot</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleResetAllSettings}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-sm bg-pea-hover hover:bg-pea-active border border-pea-border text-pea-text hover:text-pea-bright text-ui-xs transition-colors cursor-pointer"
                      >
                        <RotateCcw size={12} />
                        <span>Reset all settings</span>
                      </button>
                    </div>
                  </section>
                )}

                {activeSection === 'about' && (
                  <section className="space-y-4">
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <PhotoeditoooLogo />
                        <div>
                          <p className="text-ui-md font-semibold text-pea-bright">{APP_NAME}</p>
                          <p className="text-ui-xs text-pea-text/70">
                            Version {APP_VERSION} · {APP_LICENSE} License
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-lg border border-pea-accent/40 bg-pea-accent/10 px-3.5 py-3 flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5">
                        <Heart size={16} className="text-pink-400 shrink-0" />
                        <div>
                          <p className="text-ui-sm font-semibold text-pea-bright">{DEVELOPER_CREDIT}</p>
                          <div className="flex items-center gap-2 text-ui-xs text-pea-text/75">
                            <a
                              href="https://shaswatcrafts.vercel.app"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="hover:text-pea-bright hover:underline"
                            >
                              shaswatcrafts.vercel.app
                            </a>
                            <span className="text-pea-border">·</span>
                            <a
                              href="https://github.com/shaswatxd"
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 hover:text-pea-bright hover:underline"
                            >
                              <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
                                <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
                              </svg>
                              <span>GitHub</span>
                            </a>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="rounded-lg border border-pea-border/70 bg-pea-darker/50 p-3.5">
                      <p className="text-ui-xs uppercase tracking-wider font-semibold text-pea-muted mb-2">
                        Included features
                      </p>
                      <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1.5">
                        {FEATURES.map((feature) => (
                          <li key={feature} className="flex items-start gap-1.5 text-ui-xs text-pea-text/85">
                            <Check size={12} className="text-emerald-400 mt-0.5 shrink-0" />
                            <span>{feature}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </section>
                )}
              </>
            )}
          </div>
        </div>

        {/* Sticky Footer */}
        <div className="px-4 py-2.5 bg-pea-darker border-t border-pea-border flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetAllSettings}
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-pea-text hover:text-pea-bright hover:bg-pea-hover text-ui-xs transition-colors cursor-pointer"
          >
            <RotateCcw size={12} />
            <span>Reset to Defaults</span>
          </button>

          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1 text-ui-xs text-pea-muted">
              <kbd className="px-1.5 py-0.5 rounded-xs bg-pea-darkest border border-pea-border font-mono">
                Esc
              </kbd>
              <span>to close</span>
            </span>
            <button
              type="button"
              onClick={() => openModal(null)}
              className="px-4 py-1.5 rounded-sm bg-pea-accent hover:bg-pea-accentHover text-white font-medium text-ui-xs transition-colors cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
