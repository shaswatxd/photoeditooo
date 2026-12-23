import { describe, it, expect } from 'vitest';
import { Adjustments } from '../../src/core/filters/Adjustments';
import { applyPixelEdit, parsePixelEdit, type PixelEdit } from '../../src/core/filters/pixelEdit';
import { BUILT_IN_ACTIONS } from '../../src/store/useActionsStore';
import type { AdjustmentData } from '../../src/types/editor';

const image = (rgb: number[], width = 1, height = 1) => {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) data.set([...rgb, 255], i);
  return { width, height, data } as unknown as ImageData;
};
const COLOR = [200, 50, 100];
const pixel = (d: ImageData, i = 0) => Array.from(d.data.slice(i * 4, i * 4 + 3));

describe('adjustment layers that mix color channels', () => {
  const run = (type: AdjustmentData['type'], params = {}) => {
    const d = image(COLOR);
    Adjustments.applyAdjustmentData(d, { type, params });
    return pixel(d);
  };

  it('black and white removes the color', () => {
    const [r, g, b] = run('black-white');
    expect(g).toBe(r);
    expect(b).toBe(r);
  });

  it('threshold gives pure black or white, never a color', () => {
    expect(run('threshold', { threshold: 128 })).toEqual([0, 0, 0]);
  });

  it('sepia matches the Sepia filter', () => {
    const d = image(COLOR);
    Adjustments.applySepia(d);
    expect(run('sepia')).toEqual(pixel(d));
  });
});

describe('recordable pixel edits', () => {
  const identity = [{ x: 0, y: 0 }, { x: 255, y: 255 }];
  const edits: PixelEdit[] = [
    { kind: 'preset', preset: 'invert' },
    { kind: 'filter', filter: 'posterize', params: { posterizeLevels: 3 } },
    { kind: 'adjustments', adjustments: { brightness: 20 } },
    { kind: 'data', adjustment: { type: 'levels', params: { inBlack: 40 } } },
    { kind: 'curves', points: { rgb: [{ x: 0, y: 255 }, { x: 255, y: 0 }], r: identity, g: identity, b: identity } },
  ];

  it.each(edits)('$kind survives saving as JSON and still changes the photo the same way', (edit) => {
    const direct = image(COLOR);
    applyPixelEdit(direct, edit);
    expect(pixel(direct)).not.toEqual(COLOR);

    const restored = parsePixelEdit(JSON.parse(JSON.stringify(edit)));
    expect(restored).toEqual(edit);
    const replayed = image(COLOR);
    applyPixelEdit(replayed, restored!);
    expect(pixel(replayed)).toEqual(pixel(direct));
  });

  it.each([
    null,
    { kind: 'script' },
    { kind: 'preset', preset: 'constructor' },
    { kind: 'filter', filter: 'nope', params: {} },
    { kind: 'data', adjustment: { type: 'lookup', params: {} } },
    { kind: 'curves', points: { rgb: [{ x: 'a', y: 0 }], r: [], g: [], b: [] } },
  ])('rejects a broken edit from a file: %j', (raw) => {
    expect(parsePixelEdit(raw)).toBeNull();
  });

  it('drops settings that are not numbers', () => {
    expect(parsePixelEdit({ kind: 'filter', filter: 'mosaic', params: { mosaicSize: 'x', blurRadius: 3 } })).toEqual({
      kind: 'filter',
      filter: 'mosaic',
      params: { blurRadius: 3 },
    });
  });
});

describe('built-in actions', () => {
  const step = (action: string, match: (s: (typeof BUILT_IN_ACTIONS)[number]['steps'][number]) => boolean) =>
    BUILT_IN_ACTIONS.find((a) => a.id === action)!.steps.find(match)!;

  it('Warm Vintage darkens the edges without turning them black', () => {
    const vignette = step('builtin-warm-vintage', (s) => s.type === 'add-smart-filter');
    if (vignette.type !== 'add-smart-filter') throw new Error('no vignette');
    const d = image([200, 200, 200], 21, 21);
    applyPixelEdit(d, { kind: 'filter', filter: vignette.filter, params: vignette.params ?? {} });
    expect(pixel(d)[0]).toBeGreaterThan(80);
    expect(pixel(d)[0]).toBeLessThan(180);
  });

  it('Warm Vintage color balance makes grey warmer', () => {
    const balance = step('builtin-warm-vintage', (s) => s.type === 'add-adjustment-layer' && s.adjustmentType === 'color-balance');
    if (balance.type !== 'add-adjustment-layer') throw new Error('no color balance');
    const d = image([128, 128, 128]);
    Adjustments.applyAdjustmentData(d, { type: balance.adjustmentType, params: balance.params ?? {} });
    expect(pixel(d)[0]).toBeGreaterThan(pixel(d)[2]);
  });

  it('Soft Dream Glow blurs as far as its 12 px label says', () => {
    const blur = step('builtin-soft-glow', (s) => s.type === 'add-smart-filter');
    if (blur.type !== 'add-smart-filter') throw new Error('no blur');
    const d = image([0, 0, 0], 41, 41);
    const middle = 20 * 41 + 20;
    d.data.set([255, 255, 255], middle * 4);
    for (let y = 0; y < 41; y++) d.data.set([255, 255, 255], (y * 41 + 20) * 4);
    applyPixelEdit(d, { kind: 'filter', filter: blur.filter, params: blur.params ?? {} });
    expect(pixel(d, middle + 8)[0]).toBeGreaterThan(0);
  });
});

it('built-in actions put smart filters on the photo, not on an adjustment layer', () => {
  for (const action of BUILT_IN_ACTIONS) {
    const types = action.steps.map((s) => s.type);
    const filter = types.indexOf('add-smart-filter');
    const adjustment = types.indexOf('add-adjustment-layer');
    if (filter >= 0 && adjustment >= 0) expect(filter, action.name).toBeLessThan(adjustment);
  }
});
