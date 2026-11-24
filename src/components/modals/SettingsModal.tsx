import React, { useEffect, useMemo, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  AUTOSAVE_INTERVAL_OPTIONS,
  HISTORY_STEP_MAX,
  HISTORY_STEP_MIN,
  useSettingsStore,
} from '../../store/useSettingsStore';
import { autosave } from '../../core/io/autosave';
import { FilterRunner } from '../../core/workers/FilterRunner';
import { APP_NAME, APP_VERSION, DEVELOPER_NAME, DEVELOPER_CREDIT, APP_LICENSE } from '../../config/appInfo';
import { notify } from '../common/ToastContainer';
import { PhotoeditoooLogo } from '../brand/PhotoeditoooLogo';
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
  ExternalLink,
  Heart,
} from 'lucide-react';

type SectionId = 'general' | 'performance' | 'autosave' | 'privacy' | 'about';

const SECTIONS: { id: SectionId; label: string; icon: React.ReactNode }[] = [
  { id: 'general', label: 'General', icon: <SlidersHorizontal size={13} /> },
  { id: 'performance', label: 'Performance', icon: <Cpu size={13} /> },
  { id: 'autosave', label: 'Autosave', icon: <HardDrive size={13} /> },
  { id: 'privacy', label: 'Privacy & Data', icon: <ShieldCheck size={13} /> },
  { id: 'about', label: 'About & Credits', icon: <Info size={13} /> },
];

const FEATURES = [
  'Layered raster engine with 12 blend modes',
  'Layer masks, clipping masks and real layer groups',
  'Editable layer styles and adjustment layers',
  'PSD import/export with groups and masks',
  '12 worker-backed filters with live preview',
  'Project autosave and crash recovery',
  'Selections with add / subtract / intersect',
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
    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
      checked ? 'bg-pea-accent' : 'bg-pea-border'
    } ${disabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'}`}
  >
    <span
      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow-xs transition-transform ${
        checked ? 'translate-x-[18px]' : 'translate-x-[3px]'
      }`}
    />
  </button>
);

const SettingRow: React.FC<{
  title: string;
  description: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
}> = ({ title, description, icon, children }) => (
  <div className="flex items-start justify-between gap-4 py-3 border-b border-pea-border/50 last:border-b-0">
    <div className="flex items-start space-x-2 min-w-0">
      {icon && <span className="text-pea-text/60 mt-0.5 shrink-0">{icon}</span>}
      <div className="min-w-0">
        <p className="text-xs font-medium text-pea-bright">{title}</p>
        <p className="text-ui-xs text-pea-text/70 leading-relaxed mt-0.5">{description}</p>
      </div>
    </div>
    <div className="shrink-0 pt-0.5">{children}</div>
  </div>
);

const SectionTitle: React.FC<{ title: string; subtitle: string }> = ({ title, subtitle }) => (
  <div className="mb-2">
    <h3 className="text-sm font-semibold text-pea-bright">{title}</h3>
    <p className="text-ui-xs text-pea-text/60 mt-0.5">{subtitle}</p>
  </div>
);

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

  const settings = useSettingsStore();
  const updateSetting = useSettingsStore((state) => state.update);
  const resetSettings = useSettingsStore((state) => state.reset);

  const [activeSection, setActiveSection] = useState<SectionId>('general');

  const isOpen = modalOpen === 'settings';
  const lastAutosave = useMemo(
    () => (isOpen ? autosave.getLastSavedAt() : null),
    [isOpen, settings.autosaveEnabled, settings.autosaveIntervalMs]
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        openModal(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, openModal]);

  if (!isOpen) return null;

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

  const workerSupported = FilterRunner.isWorkerSupported();

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 select-none"
      onClick={() => openModal(null)}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-dialog-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[620px] max-h-[88vh] bg-pea-panel border border-pea-border rounded-sm shadow-2xl overflow-hidden flex flex-col text-pea-text"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-pea-darker border-b border-pea-border shrink-0">
          <div className="flex items-center space-x-2">
            <span className="text-pea-accent">
              <SlidersHorizontal size={15} />
            </span>
            <h2 id="settings-dialog-title" className="text-xs font-semibold text-pea-bright tracking-wide">
              Settings
            </h2>
            <span className="text-ui-xs font-mono text-pea-text/50">v{APP_VERSION}</span>
          </div>
          <button
            type="button"
            onClick={() => openModal(null)}
            aria-label="Close settings"
            className="text-pea-text/70 hover:text-white p-1 rounded-xs transition-colors cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Body: section rail + content */}
        <div className="flex-1 flex min-h-0 flex-col sm:flex-row">
          <nav
            aria-label="Settings sections"
            className="sm:w-44 shrink-0 bg-pea-darker/60 border-b sm:border-b-0 sm:border-r border-pea-border flex sm:flex-col overflow-x-auto sm:overflow-x-visible p-1.5 gap-0.5"
          >
            {SECTIONS.map((section) => {
              const active = activeSection === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => setActiveSection(section.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`flex items-center space-x-2 px-2.5 py-1.5 rounded-xs text-ui-xs whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-pea-accent/20 text-pea-bright font-medium border border-pea-accent/40'
                      : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover border border-transparent'
                  }`}
                >
                  {section.icon}
                  <span>{section.label}</span>
                </button>
              );
            })}
          </nav>

          <div className="flex-1 min-w-0 overflow-y-auto p-4">
            {activeSection === 'general' && (
              <section>
                <SectionTitle
                  title="Workspace"
                  subtitle="These preferences are stored on this device and restore on your next visit."
                />
                <SettingRow
                  title="Rulers"
                  description="Show document rulers along the top and left edges. Shortcut: Ctrl+R."
                  icon={<Ruler size={14} />}
                >
                  <Toggle checked={rulerVisible} onChange={() => toggleRuler()} label="Toggle rulers" />
                </SettingRow>
                <SettingRow
                  title="Pixel grid"
                  description="Overlay a 50 px grid on the canvas for alignment checks."
                  icon={<LayoutGrid size={14} />}
                >
                  <Toggle checked={gridVisible} onChange={() => toggleGrid()} label="Toggle grid" />
                </SettingRow>
                <SettingRow
                  title="Snap to guides"
                  description="Snap moved layers and shapes to guides and smart guides."
                  icon={<Magnet size={14} />}
                >
                  <Toggle
                    checked={snapToGuides}
                    onChange={(next) => setSnapToGuides(next)}
                    label="Toggle snap to guides"
                  />
                </SettingRow>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleResetWorkspace}
                    className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xs bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white text-ui-xs transition-colors cursor-pointer"
                  >
                    <RotateCcw size={12} />
                    <span>Reset workspace</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fitToScreen()}
                    className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xs bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white text-ui-xs transition-colors cursor-pointer"
                  >
                    <span>Fit on screen</span>
                  </button>
                </div>
              </section>
            )}

            {activeSection === 'performance' && (
              <section>
                <SectionTitle
                  title="Performance"
                  subtitle="Controls how heavy pixel work and undo history are handled."
                />
                <SettingRow
                  title="Background worker for filters"
                  description={
                    workerSupported
                      ? 'Run Filter Gallery and adjustment previews in a Web Worker so the interface stays responsive.'
                      : 'Web Workers are not available in this browser, so filters run on the main thread.'
                  }
                  icon={<Cpu size={14} />}
                >
                  <Toggle
                    checked={settings.useWorkerForFilters && workerSupported}
                    onChange={(next) => updateSetting({ useWorkerForFilters: next })}
                    label="Toggle background worker"
                    disabled={!workerSupported}
                  />
                </SettingRow>

                <SettingRow
                  title="High-quality segmentation model (16 MB)"
                  description="Downloads the multiclass model on first use and caches it locally. Leave off to use the lightweight 250 KB default."
                  icon={<Cpu size={14} />}
                >
                  <Toggle
                    checked={settings.highQualitySegmentation}
                    onChange={(next) => updateSetting({ highQualitySegmentation: next })}
                    label="Toggle high-quality segmentation model"
                  />
                </SettingRow>

                <div className="flex items-start justify-between gap-4 py-3">
                  <div className="flex items-start space-x-2">
                    <span className="text-pea-text/60 mt-0.5">
                      <History size={14} />
                    </span>
                    <div>
                      <p className="text-xs font-medium text-pea-bright">Undo history steps</p>
                      <p className="text-ui-xs text-pea-text/70 leading-relaxed mt-0.5">
                        How many snapshots are kept. Lower values use less memory on large documents.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-2 shrink-0">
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
                    <span className="font-mono text-ui-xs text-pea-bright w-7 text-right">
                      {settings.historySteps}
                    </span>
                  </div>
                </div>
                <p className="mt-2 text-ui-xs text-pea-text/50">
                  History is capped by both steps and a 192 MB memory budget; whichever limit is reached first
                  applies.
                </p>
              </section>
            )}

            {activeSection === 'autosave' && (
              <section>
                <SectionTitle
                  title="Autosave & recovery"
                  subtitle="Snapshots are written to IndexedDB on this device. Nothing is uploaded."
                />
                <SettingRow
                  title="Enable autosave"
                  description="Keep a recoverable snapshot of the current document while it has unsaved changes."
                  icon={<HardDrive size={14} />}
                >
                  <Toggle
                    checked={settings.autosaveEnabled}
                    onChange={(next) => updateSetting({ autosaveEnabled: next })}
                    label="Toggle autosave"
                  />
                </SettingRow>

                <SettingRow
                  title="Autosave interval"
                  description="How often the snapshot is refreshed. Shorter intervals recover more recent work."
                  icon={<History size={14} />}
                >
                  <select
                    value={settings.autosaveIntervalMs}
                    onChange={(e) => updateSetting({ autosaveIntervalMs: Number(e.target.value) })}
                    disabled={!settings.autosaveEnabled}
                    aria-label="Autosave interval"
                    className="bg-pea-darkest border border-pea-border px-2 py-1 text-ui-xs text-pea-bright rounded-xs focus:outline-none disabled:opacity-50 cursor-pointer"
                  >
                    {AUTOSAVE_INTERVAL_OPTIONS.map((ms) => (
                      <option key={ms} value={ms}>
                        Every {ms / 1000} seconds
                      </option>
                    ))}
                  </select>
                </SettingRow>

                <div className="mt-3 flex items-center justify-between gap-3 text-ui-xs text-pea-text/70">
                  <span>
                    {settings.autosaveEnabled
                      ? lastAutosave
                        ? `Last snapshot: ${new Date(lastAutosave).toLocaleTimeString()}`
                        : 'Waiting for the document to change.'
                      : 'Autosave is turned off.'}
                  </span>
                  <button
                    type="button"
                    onClick={confirmClearAutosave}
                    className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xs bg-red-950/50 border border-red-900/60 hover:bg-red-900/50 text-red-200 text-ui-xs transition-colors cursor-pointer"
                  >
                    <Trash2 size={12} />
                    <span>Delete autosave data</span>
                  </button>
                </div>
              </section>
            )}

            {activeSection === 'privacy' && (
              <section>
                <SectionTitle
                  title="Privacy & data"
                  subtitle="Local files stay on your device. There is no account or telemetry."
                />

                <div className="rounded-xs border border-pea-border/70 bg-pea-darkest/70 p-3 mb-3 text-ui-xs leading-relaxed text-pea-text/80 space-y-1.5">
                  <p>
                    Local files are decoded in the browser and are never uploaded. Autosave snapshots stay in
                    IndexedDB on this device until you delete them here.
                  </p>
                  <p>
                    Non-system fonts load from Google Fonts when selected. Remote image URLs are requested directly
                    first; if a host lacks CORS headers, PhotoEditooo retries through this site&apos;s own `/api/proxy`
                    relay. No third-party image proxy is used.
                  </p>
                </div>

                <div className="mt-4 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={confirmClearAutosave}
                    className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xs bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white text-ui-xs transition-colors cursor-pointer"
                  >
                    <Trash2 size={12} />
                    <span>Delete autosave snapshot</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleResetAllSettings}
                    className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-xs bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white text-ui-xs transition-colors cursor-pointer"
                  >
                    <RotateCcw size={12} />
                    <span>Reset all settings</span>
                  </button>
                </div>
              </section>
            )}

            {activeSection === 'about' && (
              <section>
                <div className="flex items-center space-x-3">
                  <PhotoeditoooLogo />
                  <div>
                    <p className="text-sm font-semibold text-pea-bright">{APP_NAME}</p>
                    <p className="text-ui-xs text-pea-text/60">
                      Version {APP_VERSION} · {APP_LICENSE} License
                    </p>
                  </div>
                </div>

                {/* Credit */}
                <div className="mt-3 rounded-xs border border-pea-accent/40 bg-pea-accent/10 px-3 py-2.5 flex items-center justify-between gap-2.5">
                  <div className="flex items-center space-x-2.5">
                    <Heart size={16} className="text-pink-400 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-pea-bright">{DEVELOPER_CREDIT}</p>
                      <div className="flex items-center space-x-2 text-ui-xs text-pea-text/70">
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
                          className="inline-flex items-center space-x-1 hover:text-pea-bright hover:underline"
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

                <p className="mt-3 text-ui-xs leading-relaxed text-pea-text/75">
                  Browser-based layered photo and raster editor with masks, PSD import/export,
                  filters, and typography. Files stay on your device.
                </p>

                <div className="mt-3">
                  <p className="text-ui-xs uppercase tracking-wider font-semibold text-pea-text/50 mb-1.5">
                    Included features
                  </p>
                  <ul className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-1">
                    {FEATURES.map((feature) => (
                      <li key={feature} className="flex items-start space-x-1.5 text-ui-xs text-pea-text/80">
                        <Check size={12} className="text-emerald-400 mt-0.5 shrink-0" />
                        <span>{feature}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-3 pt-2.5 border-t border-pea-border/60 flex flex-wrap items-center gap-3 text-ui-xs">
                  <a
                    href="https://photoeditooo.vercel.app"
                    target="_blank"
                    rel="noreferrer noopener"
                    className="inline-flex items-center space-x-1 text-pea-accent hover:text-pea-bright transition-colors"
                  >
                    <ExternalLink size={12} />
                    <span>Live application</span>
                  </a>
                  <span className="text-pea-text/40">© 2026 {DEVELOPER_NAME}</span>
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="shrink-0 px-4 py-2 bg-pea-darker border-t border-pea-border flex items-center justify-between">
          <span className="text-ui-xs text-pea-text/50">
            {APP_NAME} v{APP_VERSION} · {DEVELOPER_CREDIT}
          </span>
          <button
            type="button"
            onClick={() => openModal(null)}
            className="px-3 py-1 rounded-xs bg-pea-accent hover:bg-pea-accent/90 text-white font-medium text-xs cursor-pointer transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
