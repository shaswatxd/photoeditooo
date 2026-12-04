/** Named brush settings saved by the user, kept in localStorage on this device. */
import type { ToolOptions } from '../types/editor';

const STORAGE_KEY = 'photoeditooo-brush-presets';
export const MAX_BRUSH_PRESETS = 30;

const SETTING_KEYS = [
  'brushSize',
  'brushOpacity',
  'brushHardness',
  'brushSpacing',
  'brushFlow',
  'brushSmoothing',
  'brushPressureSize',
  'brushSymmetry',
  'brushPreset',
] as const;

export type BrushSettings = Partial<Pick<ToolOptions, (typeof SETTING_KEYS)[number]>>;

export interface BrushPreset {
  name: string;
  settings: BrushSettings;
}

const listeners = new Set<() => void>();
let cache: BrushPreset[] | null = null;

/** Keeps only known brush keys, so a stored entry cannot set unrelated options. */
export function pickBrushSettings(source: unknown): BrushSettings {
  const out: Record<string, unknown> = {};
  if (source && typeof source === 'object') {
    for (const key of SETTING_KEYS) {
      const value = (source as Record<string, unknown>)[key];
      if (typeof value === 'number' ? Number.isFinite(value) : typeof value === 'string' || typeof value === 'boolean') {
        out[key] = value;
      }
    }
  }
  return out as BrushSettings;
}

function read(): BrushPreset[] {
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '[]');
    if (!Array.isArray(raw)) return [];
    return raw
      .filter((entry) => typeof entry?.name === 'string')
      .slice(0, MAX_BRUSH_PRESETS)
      .map((entry) => ({ name: entry.name, settings: pickBrushSettings(entry.settings) }));
  } catch {
    return [];
  }
}

export function getBrushPresets(): BrushPreset[] {
  cache ??= read();
  return cache;
}

export function subscribeBrushPresets(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Returns false when the list could not be persisted for the next visit. */
function write(next: BrushPreset[]): boolean {
  cache = next;
  listeners.forEach((listener) => listener());
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

/** Saving under an existing name replaces that preset. */
export function saveBrushPreset(name: string, options: ToolOptions): boolean {
  const clean = name.trim().slice(0, 40);
  if (!clean) return false;
  const others = getBrushPresets().filter((preset) => preset.name !== clean);
  if (others.length >= MAX_BRUSH_PRESETS) return false;
  return write([...others, { name: clean, settings: pickBrushSettings(options) }]);
}

export function deleteBrushPreset(name: string): boolean {
  return write(getBrushPresets().filter((preset) => preset.name !== name));
}
