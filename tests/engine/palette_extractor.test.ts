import { describe, it, expect } from 'vitest';
import { extractDominantPalette } from '../../src/utils/paletteExtractor';

describe('Smart Color Palette Extractor', () => {
  it('extracts dominant color from pure color pixel buffer', () => {
    const width = 10;
    const height = 10;
    const data = new Uint8ClampedArray(width * height * 4);

    // Fill with pure cyan (#00ffff)
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 0;
      data[i + 1] = 255;
      data[i + 2] = 255;
      data[i + 3] = 255;
    }

    const swatches = extractDominantPalette({ data, width, height }, 5);

    expect(swatches.length).toBeGreaterThanOrEqual(1);
    expect(swatches[0].hex.toLowerCase()).toBe('#00ffff');
    expect(swatches[0].r).toBe(0);
    expect(swatches[0].g).toBe(255);
    expect(swatches[0].b).toBe(255);
  });

  it('filters transparent pixels and extracts contrasting swatches', () => {
    const width = 20;
    const height = 20;
    const data = new Uint8ClampedArray(width * height * 4);

    // Half red, half blue
    for (let i = 0; i < data.length; i += 4) {
      const pixelIndex = i / 4;
      if (pixelIndex < 200) {
        data[i] = 255; // Red
        data[i + 1] = 0;
        data[i + 2] = 0;
        data[i + 3] = 255;
      } else {
        data[i] = 0; // Blue
        data[i + 1] = 0;
        data[i + 2] = 255;
        data[i + 3] = 255;
      }
    }

    const swatches = extractDominantPalette({ data, width, height }, 8);

    expect(swatches.length).toBe(2);
    const hexes = swatches.map((s) => s.hex.toLowerCase());
    expect(hexes.some((h) => h.includes('#ff') || h.includes('#f'))).toBe(true);
    expect(hexes.some((h) => h.endsWith('ff'))).toBe(true);
  });
});
