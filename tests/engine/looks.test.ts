import { describe, it, expect } from 'vitest';
import { LOOK_PRESETS, applyLook } from '../../src/core/filters/looks';

function makeTestImage(width = 8, height = 6): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = (x * 32 + y * 15) % 256;
      data[idx + 1] = (x * 19 + y * 37 + 40) % 256;
      data[idx + 2] = (x * 11 + y * 29 + 90) % 256;
      data[idx + 3] = (x + y) % 3 === 0 ? 180 : 255;
    }
  }
  return { width, height, data, colorSpace: 'srgb' } as ImageData;
}

describe('Looks presets', () => {
  it('provides 12 distinct look presets', () => {
    expect(LOOK_PRESETS.length).toBe(12);
    const ids = new Set(LOOK_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(12);
  });

  it('returns an exact identity copy at intensity 0 and preserves dimensions & alpha', () => {
    const src = makeTestImage(10, 7);
    for (const preset of LOOK_PRESETS) {
      const out = applyLook(src, preset.id, 0);
      expect(out.width).toBe(src.width);
      expect(out.height).toBe(src.height);
      expect(Array.from(out.data)).toEqual(Array.from(src.data));
    }
  });

  it('is deterministic, preserves output size and alpha, and transforms pixels at 100%', () => {
    const src = makeTestImage(10, 7);
    const snapshotBefore = Array.from(src.data);

    for (const preset of LOOK_PRESETS) {
      const run1 = applyLook(src, preset.id, 100);
      const run2 = applyLook(src, preset.id, 100);

      expect(run1.width).toBe(src.width);
      expect(run1.height).toBe(src.height);
      expect(Array.from(run1.data)).toEqual(Array.from(run2.data));

      let rgbDiffs = 0;
      for (let i = 0; i < src.data.length; i += 4) {
        expect(run1.data[i + 3]).toBe(src.data[i + 3]);
        if (
          run1.data[i] !== src.data[i] ||
          run1.data[i + 1] !== src.data[i + 1] ||
          run1.data[i + 2] !== src.data[i + 2]
        ) {
          rgbDiffs++;
        }
      }
      expect(rgbDiffs).toBeGreaterThan(0);
    }

    // Input imageData is never mutated in place
    expect(Array.from(src.data)).toEqual(snapshotBefore);
  });

  it('blends smoothly between original and full look at intermediate intensity', () => {
    const src = makeTestImage(8, 6);
    const full = applyLook(src, 'vivid', 100);
    const half = applyLook(src, 'vivid', 50);

    for (let i = 0; i < src.data.length; i += 4) {
      for (let ch = 0; ch < 3; ch++) {
        const expected = Math.round((src.data[i + ch] + full.data[i + ch]) / 2);
        expect(Math.abs(half.data[i + ch] - expected)).toBeLessThanOrEqual(1);
      }
    }
  });
});
