import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ExportFormatPref = 'png' | 'jpeg' | 'webp' | 'avif' | 'bmp' | 'tiff' | 'pdf' | 'svg';
export type ExportDpiPref = 72 | 150 | 300;
export type MotionPreference = 'system' | 'smooth' | 'reduced';

export interface SettingsValues {
  /** Persist the document into IndexedDB while it has unsaved changes. */
  autosaveEnabled: boolean;
  /** How often autosave checks for changes (ms). */
  autosaveIntervalMs: number;
  /** Maximum undo steps retained by the history manager. */
  historySteps: number;
  /** Run filters/adjustments in a Web Worker when the browser supports it. */
  useWorkerForFilters: boolean;
  /** Run the heaviest filters (lens and surface blur) on the graphics chip via WebGPU when available. */
  useGpuForFilters: boolean;
  /** Opt in to the 16 MB multiclass segmentation model instead of the lightweight default. */
  highQualitySegmentation: boolean;
  /** Remove object fills with the AI model straight away instead of texture fill. */
  aiRemoveObject: boolean;
  /** Workspace toggles are remembered per device. */
  rulerVisible: boolean;
  gridVisible: boolean;
  snapToGuides: boolean;
  /** Tool & viewport defaults */
  defaultBrushSize: number;
  invertScrollZoom: boolean;
  /** Export defaults applied whenever Export As opens */
  defaultExportFormat: ExportFormatPref;
  defaultExportQuality: number;
  defaultExportDpi: ExportDpiPref;
  /** Interface motion preference */
  motionPreference: MotionPreference;
}

export const DEFAULT_SETTINGS: SettingsValues = {
  autosaveEnabled: true,
  autosaveIntervalMs: 20_000,
  historySteps: 25,
  useWorkerForFilters: true,
  useGpuForFilters: true,
  highQualitySegmentation: false,
  aiRemoveObject: false,
  rulerVisible: false,
  gridVisible: false,
  snapToGuides: true,
  defaultBrushSize: 25,
  invertScrollZoom: false,
  defaultExportFormat: 'png',
  defaultExportQuality: 92,
  defaultExportDpi: 300,
  motionPreference: 'system',
};

export const AUTOSAVE_INTERVAL_OPTIONS = [10_000, 20_000, 30_000, 60_000] as const;
export const EXPORT_FORMAT_OPTIONS: readonly ExportFormatPref[] = [
  'png',
  'jpeg',
  'webp',
  'avif',
  'bmp',
  'tiff',
  'pdf',
  'svg',
];
export const EXPORT_DPI_OPTIONS: readonly ExportDpiPref[] = [72, 150, 300];
export const MOTION_OPTIONS: readonly { value: MotionPreference; label: string }[] = [
  { value: 'system', label: 'System' },
  { value: 'smooth', label: 'Smooth' },
  { value: 'reduced', label: 'Reduced' },
];
export const HISTORY_STEP_MIN = 5;
export const HISTORY_STEP_MAX = 100;
export const BRUSH_SIZE_MIN = 5;
export const BRUSH_SIZE_MAX = 200;

/** Clamps persisted/user-provided values so a corrupt file cannot break the app. */
export function sanitizeSettings(input: Partial<SettingsValues> | undefined): SettingsValues {
  const merged = { ...DEFAULT_SETTINGS, ...(input ?? {}) };

  const interval = Number(merged.autosaveIntervalMs);
  const historySteps = Number(merged.historySteps);
  const brushSize = Number(merged.defaultBrushSize);
  const exportQuality = Number(merged.defaultExportQuality);
  const exportDpi = Number(merged.defaultExportDpi);
  const motion = merged.motionPreference;

  return {
    autosaveEnabled: Boolean(merged.autosaveEnabled),
    autosaveIntervalMs: AUTOSAVE_INTERVAL_OPTIONS.includes(
      interval as (typeof AUTOSAVE_INTERVAL_OPTIONS)[number]
    )
      ? interval
      : DEFAULT_SETTINGS.autosaveIntervalMs,
    historySteps: Number.isFinite(historySteps)
      ? Math.max(HISTORY_STEP_MIN, Math.min(HISTORY_STEP_MAX, Math.round(historySteps)))
      : DEFAULT_SETTINGS.historySteps,
    useWorkerForFilters: Boolean(merged.useWorkerForFilters),
    useGpuForFilters: merged.useGpuForFilters !== false,
    highQualitySegmentation: Boolean(merged.highQualitySegmentation),
    aiRemoveObject: Boolean(merged.aiRemoveObject),
    rulerVisible: Boolean(merged.rulerVisible),
    gridVisible: Boolean(merged.gridVisible),
    snapToGuides: Boolean(merged.snapToGuides),
    defaultBrushSize: Number.isFinite(brushSize)
      ? Math.max(BRUSH_SIZE_MIN, Math.min(BRUSH_SIZE_MAX, Math.round(brushSize)))
      : DEFAULT_SETTINGS.defaultBrushSize,
    invertScrollZoom: Boolean(merged.invertScrollZoom),
    defaultExportFormat: EXPORT_FORMAT_OPTIONS.includes(merged.defaultExportFormat)
      ? merged.defaultExportFormat
      : DEFAULT_SETTINGS.defaultExportFormat,
    defaultExportQuality: Number.isFinite(exportQuality)
      ? Math.max(50, Math.min(100, Math.round(exportQuality)))
      : DEFAULT_SETTINGS.defaultExportQuality,
    defaultExportDpi: EXPORT_DPI_OPTIONS.includes(exportDpi as ExportDpiPref)
      ? (exportDpi as ExportDpiPref)
      : DEFAULT_SETTINGS.defaultExportDpi,
    motionPreference:
      motion === 'system' || motion === 'smooth' || motion === 'reduced'
        ? motion
        : DEFAULT_SETTINGS.motionPreference,
  };
}

interface SettingsStore extends SettingsValues {
  update: (patch: Partial<SettingsValues>) => void;
  reset: () => void;
}

/** localStorage-backed storage that degrades to a no-op outside the browser. */
const safeStorage = {
  getItem: (name: string): string | null => {
    try {
      return typeof localStorage !== 'undefined' ? localStorage.getItem(name) : null;
    } catch {
      return null;
    }
  },
  setItem: (name: string, value: string): void => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.setItem(name, value);
    } catch {
      // Private mode / quota: settings simply do not persist.
    }
  },
  removeItem: (name: string): void => {
    try {
      if (typeof localStorage !== 'undefined') localStorage.removeItem(name);
    } catch {
      // Ignore
    }
  },
};

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set) => ({
      ...DEFAULT_SETTINGS,
      update: (patch) =>
        set((state) => sanitizeSettings({ ...state, ...patch })),
      reset: () => set({ ...DEFAULT_SETTINGS }),
    }),
    {
      name: 'photoeditooo-settings',
      version: 2,
      storage: createJSONStorage(() => safeStorage),
      partialize: (state): SettingsValues => ({
        autosaveEnabled: state.autosaveEnabled,
        autosaveIntervalMs: state.autosaveIntervalMs,
        historySteps: state.historySteps,
        useWorkerForFilters: state.useWorkerForFilters,
        useGpuForFilters: state.useGpuForFilters,
        highQualitySegmentation: state.highQualitySegmentation,
        aiRemoveObject: state.aiRemoveObject,
        rulerVisible: state.rulerVisible,
        gridVisible: state.gridVisible,
        snapToGuides: state.snapToGuides,
        defaultBrushSize: state.defaultBrushSize,
        invertScrollZoom: state.invertScrollZoom,
        defaultExportFormat: state.defaultExportFormat,
        defaultExportQuality: state.defaultExportQuality,
        defaultExportDpi: state.defaultExportDpi,
        motionPreference: state.motionPreference,
      }),
      merge: (persisted, current) => ({
        ...current,
        ...sanitizeSettings(persisted as Partial<SettingsValues> | undefined),
      }),
    }
  )
);
