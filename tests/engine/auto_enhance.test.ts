import { describe, it, expect } from 'vitest';
import { autoEnhance } from '../../src/core/filters/autoEnhance';
import { Adjustments } from '../../src/core/filters/Adjustments';

function image(width: number, height: number, px: (i: number) => [number, number, number, number]): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(px(i), i * 4);
  return { width, height, data } as ImageData;
}

const lumaAt = (d: Uint8ClampedArray, i: number) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

function stats(img: ImageData) {
  const l: number[] = [];
  for (let i = 0; i < img.data.length; i += 4) if (img.data[i + 3] > 0) l.push(lumaAt(img.data, i));
  l.sort((a, b) => a - b);
  return { min: l[0], max: l[l.length - 1], median: l[Math.floor(l.length / 2)] };
}

describe('autoEnhance', () => {
  it('stretches a dark, flat photo to a full range and brightens its mid-tones', () => {
    const img = image(100, 10, (i) => {
      const v = 40 + (i % 100) * 0.7; // 40..109: dark and low contrast
      return [v, v, v, 255];
    });
    const before = stats(img);
    autoEnhance(img);
    const after = stats(img);
    expect(after.min).toBeLessThan(15);
    expect(after.max).toBeGreaterThan(230);
    expect(after.median).toBeGreaterThan(before.median + 40);
  });

  it('keeps a photo that is strongly colored on purpose (a sunset glow) from turning blue', () => {
    const img = image(64, 64, (i) => {
      const t = (i % 64) / 63;
      return [180 + 60 * t, 90 + 60 * t, 20 + 20 * t, 255];
    });
    autoEnhance(img);
    for (let i = 0; i < img.data.length; i += 4) {
      // The darkest pixel becomes the black point (near gray); every other one stays
      // orange: red above green above blue.
      if (img.data[i] < 20) continue;
      expect(img.data[i]).toBeGreaterThan(img.data[i + 1]);
      expect(img.data[i + 1]).toBeGreaterThan(img.data[i + 2]);
    }
  });

  it('reduces a warm color cast on gray things without removing it completely', () => {
    const img = image(64, 64, (i) => {
      const v = 60 + ((i % 64) / 63) * 140; // gray objects, 60..200, with a warm tint
      return [v + 12, v + 4, v - 10, 255];
    });
    // Cast as the ratio of average red to average blue: 1.0 is neutral. A ratio stays
    // comparable when the brightness range is stretched; a raw difference does not.
    const castOf = (d: Uint8ClampedArray) => {
      let r = 0, b = 0;
      for (let i = 0; i < d.length; i += 4) { r += d[i]; b += d[i + 2]; }
      return r / b;
    };
    const before = castOf(img.data);
    autoEnhance(img);
    const after = castOf(img.data);
    expect(after - 1).toBeLessThan((before - 1) * 0.75);
    expect(after).toBeGreaterThan(1);
  });

  it('barely changes an image that already spans the full range with a neutral balance', () => {
    const img = image(256, 4, (i) => {
      const v = i % 256;
      return [v, v, v, 255];
    });
    const original = img.data.slice();
    autoEnhance(img);
    let maxDiff = 0;
    for (let i = 0; i < img.data.length; i += 4) maxDiff = Math.max(maxDiff, Math.abs(img.data[i] - original[i]));
    expect(maxDiff).toBeLessThan(20);
  });

  it('leaves fully transparent pixels untouched and handles a solid color', () => {
    const img = image(10, 10, (i) => (i < 50 ? [12, 34, 56, 0] : [128, 128, 128, 255]));
    autoEnhance(img);
    expect(Array.from(img.data.slice(0, 4))).toEqual([12, 34, 56, 0]);
    const v = img.data[50 * 4];
    expect(Number.isFinite(v)).toBe(true);
    expect(Math.abs(v - 128)).toBeLessThan(15);
  });

  it('does nothing to a fully transparent layer', () => {
    const img = image(4, 4, () => [0, 0, 0, 0]);
    expect(autoEnhance(img)).toEqual({ black: 0, white: 255, gamma: 1, gains: [1, 1, 1] });
  });
});

describe('Adjustments.applyAutoContrast', () => {
  it('ignores a few stray black and white pixels when stretching', () => {
    const img = image(1000, 1, (i) => {
      if (i === 0) return [0, 0, 0, 255];
      if (i === 1) return [255, 255, 255, 255];
      const v = 100 + (i % 51);
      return [v, v, v, 255];
    });
    Adjustments.applyAutoContrast(img);
    // Before the fix the stray pixels pinned the range at 0..255 and nothing changed.
    expect(img.data[10 * 4 + 0]).toBeLessThan(100);
    let max = 0;
    for (let i = 8; i < img.data.length; i += 4) max = Math.max(max, img.data[i]);
    expect(max).toBeGreaterThan(240);
  });
});
