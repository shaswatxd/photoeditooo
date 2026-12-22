import { describe, it, expect, beforeEach } from 'vitest';
import {
  useSettingsStore,
  DEFAULT_SETTINGS,
  sanitizeSettings,
  HISTORY_STEP_MIN,
  HISTORY_STEP_MAX,
} from '../../src/store/useSettingsStore';

describe('Settings store', () => {
  beforeEach(() => {
    useSettingsStore.getState().reset();
  });

  it('starts from documented defaults', () => {
    const state = useSettingsStore.getState();
    expect(state.autosaveEnabled).toBe(true);
    expect(state.autosaveIntervalMs).toBe(20_000);
    expect(state.historySteps).toBe(25);
    expect(state.useWorkerForFilters).toBe(true);
    expect(state.useGpuForFilters).toBe(true);
    expect(state.snapToGuides).toBe(true);
  });

  it('clamps the undo depth to the supported range', () => {
    useSettingsStore.getState().update({ historySteps: 1000 });
    expect(useSettingsStore.getState().historySteps).toBe(HISTORY_STEP_MAX);

    useSettingsStore.getState().update({ historySteps: 1 });
    expect(useSettingsStore.getState().historySteps).toBe(HISTORY_STEP_MIN);
  });

  it('rejects autosave intervals that are not offered by the UI', () => {
    useSettingsStore.getState().update({ autosaveIntervalMs: 12_345 });
    expect(useSettingsStore.getState().autosaveIntervalMs).toBe(
      DEFAULT_SETTINGS.autosaveIntervalMs
    );

    useSettingsStore.getState().update({ autosaveIntervalMs: 60_000 });
    expect(useSettingsStore.getState().autosaveIntervalMs).toBe(60_000);
  });

  it('keeps unrelated settings when one value changes', () => {
    useSettingsStore.getState().update({ useWorkerForFilters: false });
    useSettingsStore.getState().update({ rulerVisible: true });

    const state = useSettingsStore.getState();
    expect(state.useWorkerForFilters).toBe(false);
    expect(state.rulerVisible).toBe(true);
    expect(state.autosaveEnabled).toBe(true);
  });

  it('resets every value back to defaults', () => {
    useSettingsStore.getState().update({
      autosaveEnabled: false,
      useWorkerForFilters: false,
      gridVisible: true,
      historySteps: 90,
    });

    useSettingsStore.getState().reset();

    const state = useSettingsStore.getState();
    expect(state.autosaveEnabled).toBe(DEFAULT_SETTINGS.autosaveEnabled);
    expect(state.useWorkerForFilters).toBe(DEFAULT_SETTINGS.useWorkerForFilters);
    expect(state.gridVisible).toBe(DEFAULT_SETTINGS.gridVisible);
    expect(state.historySteps).toBe(DEFAULT_SETTINGS.historySteps);
  });

  it('sanitizes corrupt persisted data instead of trusting it', () => {
    const sanitized = sanitizeSettings({
      historySteps: Number.NaN,
      autosaveIntervalMs: -5,
      autosaveEnabled: 0 as unknown as boolean,
      useWorkerForFilters: 'yes' as unknown as boolean,
    });

    expect(sanitized.historySteps).toBe(DEFAULT_SETTINGS.historySteps);
    expect(sanitized.autosaveIntervalMs).toBe(DEFAULT_SETTINGS.autosaveIntervalMs);
    expect(sanitized.autosaveEnabled).toBe(false);
    expect(sanitized.useWorkerForFilters).toBe(true);
  });

  it('sanitizes tool, export, and motion preferences cleanly', () => {
    const sanitized = sanitizeSettings({
      defaultBrushSize: 999,
      defaultExportFormat: 'gif' as unknown as typeof DEFAULT_SETTINGS.defaultExportFormat,
      defaultExportQuality: 10,
      defaultExportDpi: 600 as unknown as typeof DEFAULT_SETTINGS.defaultExportDpi,
      motionPreference: 'invalid' as unknown as typeof DEFAULT_SETTINGS.motionPreference,
    });

    expect(sanitized.defaultBrushSize).toBe(200);
    expect(sanitized.defaultExportFormat).toBe('png');
    expect(sanitized.defaultExportQuality).toBe(50);
    expect(sanitized.defaultExportDpi).toBe(300);
    expect(sanitized.motionPreference).toBe('system');
  });
});
