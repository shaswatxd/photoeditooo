import { describe, expect, it } from 'vitest';
import {
  deleteBrushPreset,
  getBrushPresets,
  pickBrushSettings,
  saveBrushPreset,
} from '../../src/utils/brushPresets';
import { DEFAULT_TOOL_OPTIONS } from '../../src/store/slices/defaults';

describe('brush presets', () => {
  it('keeps only brush settings', () => {
    const picked = pickBrushSettings({ brushSize: 40, brushFlow: Number.NaN, fontSize: 90 });
    expect(picked).toEqual({ brushSize: 40 });
  });

  it('saves, replaces by name and deletes', () => {
    saveBrushPreset(' Ink ', { ...DEFAULT_TOOL_OPTIONS, brushSize: 8 });
    saveBrushPreset('Ink', { ...DEFAULT_TOOL_OPTIONS, brushSize: 9 });
    expect(getBrushPresets().map((p) => [p.name, p.settings.brushSize])).toEqual([['Ink', 9]]);

    deleteBrushPreset('Ink');
    expect(getBrushPresets()).toEqual([]);
  });

  it('refuses a blank name', () => {
    expect(saveBrushPreset('   ', DEFAULT_TOOL_OPTIONS)).toBe(false);
  });
});
