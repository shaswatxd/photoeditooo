import React, { useEffect, useMemo, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { useAuthStore } from '../../store/useAuthStore';
import { AccountSyncSection } from '../common/AccountSyncSection';
import {
  AUTOSAVE_INTERVAL_OPTIONS,
  BRUSH_SIZE_MAX,
  BRUSH_SIZE_MIN,
  EXPORT_DPI_OPTIONS,
  EXPORT_FORMAT_OPTIONS,
  HISTORY_STEP_MAX,
  HISTORY_STEP_MIN,
  MOTION_OPTIONS,
  useSettingsStore,
} from '../../store/useSettingsStore';
import { autosave } from '../../core/io/autosave';
import { recentProjects } from '../../core/io/recentProjects';
import { FilterRunner } from '../../core/workers/FilterRunner';
import { APP_NAME, APP_VERSION, DEVELOPER_CREDIT, APP_LICENSE } from '../../config/appInfo';
import { notify } from '../common/ToastContainer';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';
import { EscapeToCancel } from '../common/EscapeToCancel';
import {
  X,
  SlidersHorizontal,
  Brush,
  Download,
  Sparkles,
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
  Gauge,
  MousePointerClick,
  Wand2,
  Image as ImageIcon,
  Cloud,
} from 'lucide-react';

type SectionId =
  | 'account'
  | 'general'
  | 'tools'
  | 'export'
  | 'ai'
  | 'performance'
  | 'autosave'
  | 'privacy'
  | 'about';

const SECTIONS: { id: SectionId; label: string; icon: React.ReactNode }[] = [
  { id: 'account', label: 'Account & sync', icon: <Cloud size={14} /> },
  { id: 'general', label: 'General', icon: <SlidersHorizontal size={14} /> },
  { id: 'tools', label: 'Tools & brush', icon: <Brush size={14} /> },
  { id: 'export', label: 'Export defaults', icon: <Download size={14} /> },
  { id: 'ai', label: 'AI & models', icon: <Sparkles size={14} /> },
  { id: 'performance', label: 'Performance', icon: <Cpu size={14} /> },
  { id: 'autosave', label: 'Autosave', icon: <HardDrive size={14} /> },
  { id: 'privacy', label: 'Privacy & data', icon: <ShieldCheck size={14} /> },
  { id: 'about', label: 'About & credits', icon: <Info size={14} /> },
];

const FEATURES = [
  'Layers with 27 blend modes & Smart Objects',
  'Select several layers, groups and clipping masks',
  '9 layer styles and 14 adjustment layers',
  'Opens and saves PSD, RAW/DNG, TIFF, PDF, HEIC',
  '23 filters, 12 ready-made looks & Actions macros',
  'On-device AI cutout, bokeh blur & object removal',
  'Touch toolbar and gestures on phones and tablets',
  'Rulers, guides, Alpha channels and snapping',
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
    className={`group relative inline-flex h-[24px] w-[42px] shrink-0 items-center rounded-full transition-colors duration-200 ${
      checked ? 'bg-pea-accent' : 'bg-pea-active'
    } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer active:scale-[0.96]'}`}
  >
    <span
      className={`inline-block h-[18px] w-[18px] transform rounded-full transition-transform duration-100 ${
        checked ? 'translate-x-[21px] bg-pea-darkest' : 'translate-x-[3px] bg-pea-bright'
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
  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 px-3.5 py-3 transition-colors duration-150 hover:bg-pea-hover/30">
    <div className="flex items-start gap-3 min-w-0">
      {icon && (
        <span className="w-8 h-8 rounded-md bg-pea-panel border border-pea-border/70 flex items-center justify-center text-pea-text/85 shrink-0 mt-0.5 shadow-2xs">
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
    <div className="shrink-0 pl-11 sm:pl-0">{children}</div>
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
  const setToolOptions = useEditorStore((state) => state.setToolOptions);
  const history = useEditorStore((state) => state.history);

  const settings = useSettingsStore();
  const updateSetting = useSettingsStore((state) => state.update);
  const resetSettings = useSettingsStore((state) => state.reset);
  const authUser = useAuthStore((state) => state.user);
  const authAutoSync = useAuthStore((state) => state.autoSync);
  const setAuthAutoSync = useAuthStore((state) => state.setAutoSync);

  const [activeSection, setActiveSection] = useState<SectionId>(() => {
    try {
      if (sessionStorage.getItem('photoeditooo:settings-section') === 'account') return 'account';
    } catch {
      // Ignore storage errors
    }
    return 'general';
  });
  const [searchQuery, setSearchQuery] = useState('');

  useEffect(() => {
    // Cleared here and not while rendering: React may run the first render more than once.
    const clearRequest = () => {
      try {
        sessionStorage.removeItem('photoeditooo:settings-section');
      } catch {
        // Ignore storage errors
      }
    };
    clearRequest();
    const onSwitchSection = (e: Event) => {
      clearRequest();
      const detail = (e as CustomEvent<SectionId>).detail;
      if (detail) {
        setSearchQuery('');
        setActiveSection(detail);
      }
    };
    window.addEventListener('photoeditooo:settings-section', onSwitchSection);
    return () => window.removeEventListener('photoeditooo:settings-section', onSwitchSection);
  }, []);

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
        void recentProjects.clear();
        notify('Autosave data deleted from this device', 'success');
      },
      'The saved copy and the recent files list in this browser will be deleted, so unsaved work cannot be recovered from them. Your open document stays open.',
      'Delete autosave data?',
      {
        confirmLabel: 'Delete data',
        cancelLabel: 'Keep it',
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
    notify('View reset', 'info');
  };

  const handleResetAllSettings = () => {
    resetSettings();
    setToolOptions({ brushSize: 25 });
    notify('All settings restored to defaults', 'info');
  };

  const query = searchQuery.trim().toLowerCase();

  const searchableItems: Array<{
    id: string;
    section: SectionId;
    sectionLabel: string;
    keywords: string;
    render: React.ReactNode;
  }> = [
    {
      id: 'rulers',
      section: 'general',
      sectionLabel: 'General',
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
      section: 'general',
      sectionLabel: 'General',
      keywords: 'pixel grid alignment overlay canvas',
      render: (
        <SettingRow
          key="grid"
          title="Pixel grid"
          description="Overlay a 50 px alignment grid across the document."
          icon={<LayoutGrid size={15} />}
        >
          <Toggle checked={gridVisible} onChange={() => toggleGrid()} label="Toggle grid" />
        </SettingRow>
      ),
    },
    {
      id: 'snap',
      section: 'general',
      sectionLabel: 'General',
      keywords: 'snap guides smart guides move align',
      render: (
        <SettingRow
          key="snap"
          title="Snap to guides"
          description="Magnetically align moved layers and shapes to guides."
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
      id: 'motion',
      section: 'general',
      sectionLabel: 'General',
      keywords: 'motion animation transitions smooth reduced spring ui speed',
      render: (
        <SettingRow
          key="motion"
          title="Interface motion"
          description="Control spring transitions for dialogs, panels and toasts."
          icon={<Gauge size={15} />}
        >
          <div
            role="group"
            aria-label="Interface motion"
            className="inline-flex rounded-sm bg-pea-darkest border border-pea-border p-0.5 gap-0.5"
          >
            {MOTION_OPTIONS.map((opt) => {
              const selected = settings.motionPreference === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateSetting({ motionPreference: opt.value })}
                  className={`px-2 py-1 rounded-xs text-ui-xs transition-all duration-150 cursor-pointer ${
                    selected
                      ? 'bg-pea-active text-pea-bright font-medium shadow-xs'
                      : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover/60'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'brush-size',
      section: 'tools',
      sectionLabel: 'Tools & brush',
      keywords: 'brush default size diameter paint tool stroke',
      render: (
        <SettingRow
          key="brush-size"
          title="Default brush size"
          description="Starting diameter applied to the brush tool and new sessions."
          icon={<Brush size={15} />}
        >
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={BRUSH_SIZE_MIN}
              max={BRUSH_SIZE_MAX}
              step={1}
              value={settings.defaultBrushSize}
              onChange={(e) => {
                const next = Number(e.target.value);
                updateSetting({ defaultBrushSize: next });
                setToolOptions({ brushSize: next });
              }}
              aria-label="Default brush size"
              className="w-24 accent-pea-accent cursor-pointer"
            />
            <span className="px-2 py-0.5 rounded-xs bg-pea-darkest border border-pea-border font-mono text-ui-xs text-pea-bright min-w-12 text-center">
              {settings.defaultBrushSize} px
            </span>
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'invert-zoom',
      section: 'tools',
      sectionLabel: 'Tools & brush',
      keywords: 'scroll wheel zoom invert trackpad direction mouse canvas',
      render: (
        <SettingRow
          key="invert-zoom"
          title="Invert scroll zoom"
          description="Reverse mouse wheel and trackpad pinch zoom direction."
          icon={<MousePointerClick size={15} />}
        >
          <Toggle
            checked={settings.invertScrollZoom}
            onChange={(next) => updateSetting({ invertScrollZoom: next })}
            label="Invert scroll zoom"
          />
        </SettingRow>
      ),
    },
    {
      id: 'export-format',
      section: 'export',
      sectionLabel: 'Export defaults',
      keywords: 'export format default png jpeg webp avif bmp tiff pdf svg save',
      render: (
        <SettingRow
          key="export-format"
          title="Default file format"
          description="Pre-selected format whenever you open Export as…."
          icon={<ImageIcon size={15} />}
        >
          <select
            value={settings.defaultExportFormat}
            onChange={(e) =>
              updateSetting({
                defaultExportFormat: e.target.value as typeof settings.defaultExportFormat,
              })
            }
            aria-label="Default export format"
            className="uppercase bg-pea-darkest border border-pea-border rounded-xs px-2.5 py-1 text-ui-xs text-pea-bright font-mono focus:outline-hidden focus:border-pea-accent cursor-pointer"
          >
            {EXPORT_FORMAT_OPTIONS.map((fmt) => (
              <option key={fmt} value={fmt}>
                {fmt.toUpperCase()}
              </option>
            ))}
          </select>
        </SettingRow>
      ),
    },
    {
      id: 'export-quality',
      section: 'export',
      sectionLabel: 'Export defaults',
      keywords: 'export quality jpeg webp avif pdf compression percent',
      render: (
        <SettingRow
          key="export-quality"
          title="Default image quality"
          description="Compression level pre-filled for JPEG, WebP, AVIF and PDF exports."
          icon={<Download size={15} />}
        >
          <div className="flex items-center gap-2.5">
            <input
              type="range"
              min={50}
              max={100}
              step={1}
              value={settings.defaultExportQuality}
              onChange={(e) => updateSetting({ defaultExportQuality: Number(e.target.value) })}
              aria-label="Default export quality"
              className="w-24 accent-pea-accent cursor-pointer"
            />
            <span className="px-2 py-0.5 rounded-xs bg-pea-darkest border border-pea-border font-mono text-ui-xs text-pea-bright min-w-12 text-center">
              {settings.defaultExportQuality}%
            </span>
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'export-dpi',
      section: 'export',
      sectionLabel: 'Export defaults',
      keywords: 'export dpi resolution print png bmp tiff pdf 72 150 300',
      render: (
        <SettingRow
          key="export-dpi"
          title="Default print resolution"
          description="DPI metadata written into PNG, BMP, TIFF and PDF exports."
          icon={<Ruler size={15} />}
        >
          <div
            role="group"
            aria-label="Default print resolution"
            className="inline-flex rounded-sm bg-pea-darkest border border-pea-border p-0.5 gap-0.5"
          >
            {EXPORT_DPI_OPTIONS.map((dpi) => {
              const selected = settings.defaultExportDpi === dpi;
              return (
                <button
                  key={dpi}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => updateSetting({ defaultExportDpi: dpi })}
                  className={`px-2 py-1 rounded-xs font-mono text-ui-xs transition-all duration-150 cursor-pointer ${
                    selected
                      ? 'bg-pea-active text-pea-bright font-medium shadow-xs'
                      : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover/60'
                  }`}
                >
                  {dpi} DPI
                </button>
              );
            })}
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'segmentation',
      section: 'ai',
      sectionLabel: 'AI & models',
      keywords: 'ai segmentation model quality remove background subject 16mb mediapipe',
      render: (
        <SettingRow
          key="segmentation"
          title="High-accuracy subject model"
          description="Downloads a 16 MB multiclass model once for cleaner hair and fine-edge cutouts in Remove Background & Blur Background."
          icon={<Sparkles size={15} />}
          badge={
            <span className="px-1.5 py-0.5 rounded-xs text-ui-xs font-medium bg-pea-accent/15 text-pea-accent border border-pea-accent/30">
              On-device
            </span>
          }
        >
          <Toggle
            checked={settings.highQualitySegmentation}
            onChange={(next) => updateSetting({ highQualitySegmentation: next })}
            label="High-accuracy subject model"
          />
        </SettingRow>
      ),
    },
    {
      id: 'ai-remove-object',
      section: 'ai',
      sectionLabel: 'AI & models',
      keywords: 'ai remove object inpaint erase magic cleanup onnx 35mb',
      render: (
        <SettingRow
          key="ai-remove-object"
          title="Use AI for Remove Object"
          description="Automatically run the on-device neural inpainting model instead of fast texture fill every time you paint over an object."
          icon={<Wand2 size={15} />}
        >
          <Toggle
            checked={settings.aiRemoveObject}
            onChange={(next) => updateSetting({ aiRemoveObject: next })}
            label="Use AI for Remove Object"
          />
        </SettingRow>
      ),
    },
    {
      id: 'worker',
      section: 'performance',
      sectionLabel: 'Performance',
      keywords: 'background worker filters web worker speed performance',
      render: (
        <SettingRow
          key="worker"
          title="Run filters in the background"
          description={
            workerSupported
              ? 'Process heavy filter and adjustment previews off the main thread so the UI stays fluid.'
              : 'This browser cannot run filters in a Web Worker.'
          }
          icon={<Cpu size={15} />}
          badge={
            workerSupported ? undefined : (
              <span className="px-1.5 py-0.5 rounded-xs text-ui-xs font-medium bg-pea-panel text-pea-muted border border-pea-border">
                Not available
              </span>
            )
          }
        >
          <Toggle
            checked={settings.useWorkerForFilters && workerSupported}
            onChange={(next) => updateSetting({ useWorkerForFilters: next })}
            label="Run filters in the background"
            disabled={!workerSupported}
          />
        </SettingRow>
      ),
    },
    {
      id: 'gpu-filters',
      section: 'performance',
      sectionLabel: 'Performance',
      keywords: 'gpu webgpu graphics card chip filters lens blur surface blur speed performance',
      render: (
        <SettingRow
          key="gpu-filters"
          title="Use the graphics chip for heavy filters"
          description="Runs Lens blur and Surface blur on the GPU (WebGPU) when this device has one, many times faster. Falls back to the processor by itself."
          icon={<Cpu size={15} />}
        >
          <Toggle
            checked={settings.useGpuForFilters}
            onChange={(next) => updateSetting({ useGpuForFilters: next })}
            label="Use the graphics chip for heavy filters"
          />
        </SettingRow>
      ),
    },
    {
      id: 'history-steps',
      section: 'performance',
      sectionLabel: 'Performance',
      keywords: 'undo history steps memory snapshots budget',
      render: (
        <SettingRow
          key="history-steps"
          title="Undo history depth"
          description="Maximum states kept in memory. Fewer steps save RAM on large multi-layer PSDs."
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
              aria-label="Undo steps"
              className="w-24 accent-pea-accent cursor-pointer"
            />
            <span className="px-2 py-0.5 rounded-xs bg-pea-darkest border border-pea-border font-mono text-ui-xs text-pea-bright min-w-10 text-center">
              {settings.historySteps}
            </span>
          </div>
        </SettingRow>
      ),
    },
    {
      id: 'autosave-enable',
      section: 'autosave',
      sectionLabel: 'Autosave',
      keywords: 'autosave recovery backup indexeddb crash',
      render: (
        <SettingRow
          key="autosave-enable"
          title="Enable autosave"
          description="Keep a recovery copy in this browser so unsaved edits survive crashes or accidental closes."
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
      section: 'autosave',
      sectionLabel: 'Autosave',
      keywords: 'autosave interval seconds frequency timer',
      render: (
        <SettingRow
          key="autosave-interval"
          title="Autosave interval"
          description="How often recovery snapshots refresh while you edit."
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
                      ? 'bg-pea-active text-pea-bright font-medium shadow-xs'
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

  const renderSectionRows = (section: SectionId) =>
    searchableItems.filter((item) => item.section === section).map((item) => item.render);

  const searchMatches = query
    ? searchableItems.filter(
        (item) =>
          item.keywords.includes(query) || item.sectionLabel.toLowerCase().includes(query)
      )
    : [];

  return (
    <div
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 select-none animate-backdrop-enter"
      onClick={() => openModal(null)}
      role="presentation"
    >
      <EscapeToCancel onEscape={() => openModal(null)} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[780px] h-[min(620px,88vh)] bg-pea-panel border border-pea-border/90 rounded-xl shadow-modal overflow-hidden flex flex-col text-pea-text animate-modal-enter"
      >
        {/* Header with search */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 bg-pea-darker border-b border-pea-border shrink-0">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-md bg-pea-accent/15 border border-pea-accent/30 flex items-center justify-center text-pea-accent">
              <SlidersHorizontal size={15} />
            </span>
            <div className="flex items-center gap-2">
              <h2 id="settings-dialog-title" className="text-ui-base font-semibold text-pea-bright ">
                Settings
              </h2>
              <span className="px-1.5 py-0.5 rounded-xs bg-pea-panel border border-pea-border text-ui-xs font-mono text-pea-text/70">
                v{APP_VERSION}
              </span>
            </div>
          </div>

          <div className="relative order-3 basis-full sm:order-2 sm:basis-auto sm:ml-auto sm:w-56">
            <Search
              size={13}
              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-pea-muted pointer-events-none"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search settings…"
              aria-label="Search settings"
              className="w-full pl-8 pr-7 py-1.5 bg-pea-darkest border border-pea-border rounded-sm text-ui-xs text-pea-bright placeholder:text-pea-muted focus:outline-hidden focus:border-pea-accent transition-colors"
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
            className="order-2 sm:order-3 text-pea-text/70 hover:text-white hover:bg-pea-hover p-1.5 rounded-sm transition-colors cursor-pointer active:scale-95"
          >
            <X size={15} />
          </button>
        </div>

        {/* Body: section rail + animated content */}
        <div className="flex-1 flex min-h-0 flex-col sm:flex-row">
          <nav
            aria-label="Settings sections"
            className="sm:w-52 shrink-0 bg-pea-darker/60 border-b sm:border-b-0 sm:border-r border-pea-border flex sm:flex-col overflow-x-auto sm:overflow-x-visible sm:overflow-y-auto p-2 gap-1 no-scrollbar"
          >
            {SECTIONS.map((section) => {
              const active = !query && activeSection === section.id;
              let badge: React.ReactNode = null;
              if (section.id === 'account') {
                badge = authUser ? (
                  <span className="px-1.5 py-0.5 rounded-xs text-ui-xs bg-emerald-500/15 text-emerald-300">
                    On
                  </span>
                ) : (
                  <span className="px-1.5 py-0.5 rounded-xs text-ui-xs bg-pea-panel text-pea-muted">
                    Off
                  </span>
                );
              } else if (section.id === 'autosave') {
                badge = (
                  <span
                    className={`px-1.5 py-0.5 rounded-xs text-ui-xs ${
                      settings.autosaveEnabled
                        ? 'bg-emerald-500/15 text-emerald-300'
                        : 'bg-pea-panel text-pea-muted'
                    }`}
                  >
                    {settings.autosaveEnabled ? 'On' : 'Off'}
                  </span>
                );
              } else if (section.id === 'export') {
                badge = (
                  <span className="uppercase px-1.5 py-0.5 rounded-xs text-ui-xs font-mono bg-pea-panel text-pea-text/75">
                    {settings.defaultExportFormat}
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
                  className={`relative flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-ui-xs whitespace-nowrap transition-all duration-180 cursor-pointer active:scale-[0.98] ${
                    active
                      ? 'bg-pea-bright text-pea-darkest font-semibold border border-pea-bright'
                      : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover/70 border border-transparent'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <span className={`transition-colors ${active ? 'text-pea-darkest' : 'text-pea-text/70'}`}>
                      {section.icon}
                    </span>
                    <span>{section.label}</span>
                  </span>
                  {badge}
                </button>
              );
            })}
          </nav>

          <div
            key={query ? `search-${query}` : activeSection}
            className="flex-1 min-w-0 overflow-y-auto p-4 sm:p-5 space-y-4 animate-section-in"
          >
            {query ? (
              <section>
                <SectionTitle
                  title="Search results"
                  subtitle={`${searchMatches.length} matching setting${searchMatches.length === 1 ? '' : 's'} for "${searchQuery.trim()}"`}
                />
                {searchMatches.length > 0 ? (
                  <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
                    {searchMatches.map((item) => item.render)}
                  </div>
                ) : (
                  <div className="rounded-lg border border-pea-border/70 bg-pea-darker/50 p-6 text-center space-y-2">
                    <p className="text-ui-sm text-pea-bright font-medium">No settings match</p>
                    <p className="text-ui-xs text-pea-text/70">
                      Try brush, export, dpi, ai, motion, undo, or autosave.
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
                {activeSection === 'account' && (
                  <AccountSyncSection
                    toggle={
                      <Toggle
                        checked={authAutoSync}
                        onChange={setAuthAutoSync}
                        label="Auto-sync settings and Actions"
                      />
                    }
                  />
                )}

                {activeSection === 'general' && (
                  <section className="space-y-4">
                    <SectionTitle
                      title="Workspace & motion"
                      subtitle="Saved locally on this device and restored automatically on your next visit."
                    />
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
                      {renderSectionRows('general')}
                    </div>

                    <div className="rounded-lg border border-pea-border/70 bg-pea-darker/40 p-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-ui-xs text-pea-text/75">Quick view actions</span>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => fitToScreen()}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-pea-panel hover:bg-pea-hover border border-pea-border text-pea-bright text-ui-xs transition-all cursor-pointer active:scale-95"
                        >
                          <Maximize2 size={12} />
                          <span>Fit on screen</span>
                        </button>
                        <button
                          type="button"
                          onClick={handleResetWorkspace}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-pea-panel hover:bg-pea-hover border border-pea-border text-pea-text hover:text-pea-bright text-ui-xs transition-all cursor-pointer active:scale-95"
                        >
                          <RotateCcw size={12} />
                          <span>Reset view</span>
                        </button>
                      </div>
                    </div>
                  </section>
                )}

                {activeSection === 'tools' && (
                  <section className="space-y-4">
                    <SectionTitle
                      title="Tools & brush"
                      subtitle="Tune painting defaults and canvas navigation to match how you work."
                    />
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
                      {renderSectionRows('tools')}
                    </div>
                    <div className="rounded-lg border border-pea-border/70 bg-pea-darker/40 p-3.5 text-ui-xs text-pea-text/75 leading-relaxed">
                      Tip: Press <kbd className="px-1.5 py-0.5 rounded-xs bg-pea-darkest border border-pea-border font-mono text-pea-bright">[</kbd> and <kbd className="px-1.5 py-0.5 rounded-xs bg-pea-darkest border border-pea-border font-mono text-pea-bright">]</kbd> anytime to resize brushes quickly, or load custom Photoshop <span className="font-mono text-pea-bright">.ABR</span> packs from the Brush Tip menu.
                    </div>
                  </section>
                )}

                {activeSection === 'export' && (
                  <section className="space-y-4">
                    <SectionTitle
                      title="Export defaults"
                      subtitle="These values are pre-selected automatically whenever you open Export as…."
                    />
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
                      {renderSectionRows('export')}
                    </div>
                    <div className="rounded-lg border border-pea-border/70 bg-pea-darker/40 p-3.5 text-ui-xs text-pea-text/75 leading-relaxed">
                      Supports 8 export formats (<span className="text-pea-bright font-mono">PNG, JPEG, WebP, AVIF, BMP, TIFF, PDF, SVG</span>) plus 1× / 2× Retina batch export.
                    </div>
                  </section>
                )}

                {activeSection === 'ai' && (
                  <section className="space-y-4">
                    <SectionTitle
                      title="AI & on-device models"
                      subtitle="Every AI model runs privately inside your browser. Zero images leave your device."
                    />
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
                      {renderSectionRows('ai')}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="rounded-lg border border-pea-border/70 bg-pea-darker/50 p-3 space-y-1">
                        <p className="text-ui-sm font-medium text-pea-bright">Subject &amp; portrait engine</p>
                        <p className="text-ui-xs text-pea-text/70">
                          Powers Select Subject, Remove Background, Portrait Bokeh Blur &amp; Studio Backdrop Replace.
                        </p>
                      </div>
                      <div className="rounded-lg border border-pea-border/70 bg-pea-darker/50 p-3 space-y-1">
                        <p className="text-ui-sm font-medium text-pea-bright">Object removal engine</p>
                        <p className="text-ui-xs text-pea-text/70">
                          Fast texture fill by default, with optional neural ONNX inpainting for complex scenes.
                        </p>
                      </div>
                    </div>
                  </section>
                )}

                {activeSection === 'performance' && (
                  <section className="space-y-4">
                    <SectionTitle
                      title="Performance & memory"
                      subtitle="Background processing and undo snapshot memory limits."
                    />
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
                      {renderSectionRows('performance')}
                    </div>

                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/50 p-3.5 space-y-2">
                      <div className="flex items-center justify-between text-ui-xs">
                        <span className="font-medium text-pea-bright">Undo memory used</span>
                        <span className="font-mono text-pea-text/80">
                          {formatBytesToMb(retainedBytes)} / {formatBytesToMb(maxMemoryBytes)}
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-pea-darkest overflow-hidden border border-pea-border/60">
                        <div
                          className="h-full rounded-full bg-pea-accent transition-all duration-300 ease-out"
                          style={{ width: `${Math.max(2, memoryPct)}%` }}
                        />
                      </div>
                      <p className="text-ui-xs text-pea-text/65">
                        Keeps up to {settings.historySteps} steps or {formatBytesToMb(maxMemoryBytes)}, whichever comes first.
                      </p>
                    </div>
                  </section>
                )}

                {activeSection === 'autosave' && (
                  <section className="space-y-4">
                    <SectionTitle
                      title="Autosave & recovery"
                      subtitle="Snapshots stay in this browser on this device. Nothing is uploaded."
                    />
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
                      {renderSectionRows('autosave')}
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
                              ? `Last copy saved at ${new Date(lastAutosave).toLocaleTimeString()}`
                              : 'On. The next copy is saved after your next change.'
                            : 'Autosave is turned off.'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={confirmClearAutosave}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-red-950/50 border border-red-900/60 hover:bg-red-900/60 text-red-200 text-ui-xs transition-all cursor-pointer active:scale-95"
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
                      title="Privacy & data"
                      subtitle="Local by default. Cloud sync is optional and only uploads when you sign in."
                    />

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="rounded-lg border border-pea-border/70 bg-pea-darker/60 p-3 space-y-1">
                        <div className="flex items-center gap-2 text-pea-bright text-ui-sm font-medium">
                          <Lock size={14} className="text-emerald-400" />
                          <span>Local by default</span>
                        </div>
                        <p className="text-ui-xs text-pea-text/75 leading-relaxed">
                          Images, PSD files, RAW previews and filters run locally in your browser. Nothing is uploaded unless you opt into cloud sync.
                        </p>
                      </div>
                      <div className="rounded-lg border border-pea-border/70 bg-pea-darker/60 p-3 space-y-1">
                        <div className="flex items-center gap-2 text-pea-bright text-ui-sm font-medium">
                          <Database size={14} className="text-pea-accent" />
                          <span>Autosave stays on this device</span>
                        </div>
                        <p className="text-ui-xs text-pea-text/75 leading-relaxed">
                          Recovery copies stay in IndexedDB until you delete them in Autosave.
                        </p>
                      </div>
                      <div className="rounded-lg border border-pea-border/70 bg-pea-darker/60 p-3 space-y-1">
                        <div className="flex items-center gap-2 text-pea-bright text-ui-sm font-medium">
                          <EyeOff size={14} className="text-pea-text" />
                          <span>No tracking of you or your photos</span>
                        </div>
                        <p className="text-ui-xs text-pea-text/75 leading-relaxed">
                          No cookies and nothing about your images or edits leaves the device. The site counts page visits
                          anonymously (Vercel Web Analytics), with no cookies and no personal data.
                        </p>
                      </div>
                      <div className="rounded-lg border border-pea-border/70 bg-pea-darker/60 p-3 space-y-1">
                        <div className="flex items-center gap-2 text-pea-bright text-ui-sm font-medium">
                          <Globe size={14} className="text-pea-accent" />
                          <span>Opening images from links</span>
                        </div>
                        <p className="text-ui-xs text-pea-text/75 leading-relaxed">
                          Loads straight from the link; if blocked by CORS, uses PhotoEditooo&apos;s own relay.
                        </p>
                      </div>
                    </div>
                  </section>
                )}

                {activeSection === 'about' && (
                  <section className="space-y-4">
                    <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <PhotoeditoooIcon size={36} />
                        <div>
                          <p className="text-ui-md font-semibold text-pea-bright">{APP_NAME}</p>
                          <p className="text-ui-xs text-pea-text/70">
                            Photo Studio · Version {APP_VERSION} · {APP_LICENSE} License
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
                      <p className="text-ui-xs font-semibold text-pea-muted mb-2">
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
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm text-pea-text hover:text-pea-bright hover:bg-pea-hover text-ui-xs transition-all cursor-pointer active:scale-95"
          >
            <RotateCcw size={12} />
            <span>Reset all settings</span>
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
              className="px-4 py-1.5 rounded-sm bg-pea-accent hover:bg-pea-accentHover text-pea-onAccent font-medium text-ui-xs transition-all cursor-pointer active:scale-95 shadow-2xs"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
