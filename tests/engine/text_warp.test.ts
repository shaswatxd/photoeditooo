import { describe, it, expect } from 'vitest';
import { layoutWarpedText } from '../../src/utils/textLayout';
import { Layer } from '../../src/core/Layer';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';

describe('Text Warp & Curved Typography Engine', () => {
  it('returns empty glyph array for empty string or style none', () => {
    expect(layoutWarpedText([], [], 'arc', 30, 0, 0, 100, 100)).toEqual([]);
    expect(layoutWarpedText(['A'], [10], 'none', 30, 0, 0, 100, 100)).toEqual([]);
  });

  it('computes arc warp with correct direction and rotation', () => {
    const chars = ['P', 'R', 'O'];
    const widths = [20, 20, 20];
    const glyphs = layoutWarpedText(chars, widths, 'arc', 50, 0, 0, 200, 200, 32);

    expect(glyphs.length).toBe(3);
    // Center character is centered horizontally
    expect(glyphs[1].x).toBeCloseTo(200, 0);
    // Left and right characters are rotated opposite directions
    expect(glyphs[0].rotation).toBeLessThan(0);
    expect(glyphs[2].rotation).toBeGreaterThan(0);
  });

  it('computes arch warp with vertical upright characters (rotation 0)', () => {
    const chars = ['H', 'E', 'A', 'D'];
    const widths = [15, 15, 15, 15];
    const glyphs = layoutWarpedText(chars, widths, 'arch', 40, 0, 0, 100, 100, 32);

    expect(glyphs.length).toBe(4);
    for (const g of glyphs) {
      expect(g.rotation).toBe(0);
    }
  });

  it('computes wave warp with undulating y-offsets', () => {
    const chars = ['W', 'A', 'V', 'E', 'S'];
    const widths = [15, 15, 15, 15, 15];
    const glyphs = layoutWarpedText(chars, widths, 'wave', 50, 0, 0, 150, 150, 32);

    expect(glyphs.length).toBe(5);
    expect(glyphs.some((g) => g.y !== 150)).toBe(true);
  });

  it('computes circle badge warp across 360 degree radial layout', () => {
    const chars = 'STUDIO'.split('');
    const widths = chars.map(() => 16);
    const glyphs = layoutWarpedText(chars, widths, 'circle', 50, 0, 0, 250, 250, 32);

    expect(glyphs.length).toBe(chars.length);
    for (const g of glyphs) {
      expect(Number.isFinite(g.x)).toBe(true);
      expect(Number.isFinite(g.y)).toBe(true);
      expect(Number.isFinite(g.rotation)).toBe(true);
    }
  });

  it('renders warped text layer and serializes warp parameters in project file', async () => {
    const layer = new Layer({
      name: 'Warp Layer',
      width: 400,
      height: 200,
      type: 'text',
    });

    layer.setTextData({
      text: 'CYBERPUNK',
      fontSize: 28,
      warpStyle: 'bulge',
      warpBend: 45,
      warpDistortH: 10,
    });

    expect(layer.textData?.warpStyle).toBe('bulge');
    expect(layer.textData?.warpBend).toBe(45);
    expect(layer.textData?.warpDistortH).toBe(10);

    // Test serialization
    const doc = {
      id: 'doc-warp',
      name: 'Warp Doc',
      width: 400,
      height: 200,
      layers: [layer],
    };

    const json = await ProjectSerializer.serializeAsync(doc as any);
    const deserialized = await ProjectSerializer.deserialize(json);
    const restoredText = deserialized.layers[0].textData;

    expect(restoredText?.warpStyle).toBe('bulge');
    expect(restoredText?.warpBend).toBe(45);
    expect(restoredText?.warpDistortH).toBe(10);
  });
});
