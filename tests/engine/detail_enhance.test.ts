import { describe, expect, it } from 'vitest';
import { applyDetailEnhance, DEFAULT_DETAIL_PARAMS } from '../../src/core/filters/detailEnhance';

function makeImageData(width: number, height: number, fill: (x: number, y: number) => [number, number, number, number]): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b, a] = fill(x, y);
      const idx = (y * width + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = a;
    }
  }
  return { data, width, height, colorSpace: 'srgb' } as ImageData;
}

function lumaVariance(img: ImageData): number {
  let sum = 0;
  let sumSq = 0;
  const n = img.width * img.height;
  for (let i = 0; i < n; i++) {
    const idx = i * 4;
    const l = 0.299 * img.data[idx] + 0.587 * img.data[idx + 1] + 0.114 * img.data[idx + 2];
    sum += l;
    sumSq += l * l;
  }
  const mean = sum / n;
  return sumSq / n - mean * mean;
}

describe('Detail & Dehaze filter', () => {
  it('leaves pixels untouched when all parameters are zero', () => {
    const img = makeImageData(16, 16, (x, y) => [x * 10, y * 10, 120, 255]);
    const before = img.data.slice();
    applyDetailEnhance(img, DEFAULT_DETAIL_PARAMS);
    expect(img.data).toEqual(before);
  });

  it('positive dehaze increases contrast on a hazy washed-out scene', () => {
    // Washed-out hazy image: values lifted toward 210
    const img = makeImageData(32, 32, (x, y) => {
      const base = (x + y) % 2 === 0 ? 150 : 210;
      return [base, base + 5, base + 10, 255];
    });
    const beforeVar = lumaVariance(img);
    applyDetailEnhance(img, { ...DEFAULT_DETAIL_PARAMS, dehaze: 70 });
    expect(lumaVariance(img)).toBeGreaterThan(beforeVar * 1.5);
  });

  it('denoise reduces high-frequency salt-and-pepper noise while preserving a sharp step edge', () => {
    const img = makeImageData(24, 24, (x, y) => {
      const base = x < 12 ? 40 : 210;
      const noise = ((x * 7 + y * 13) % 2 === 0 ? 18 : -18);
      const v = Math.max(0, Math.min(255, base + noise));
      return [v, v, v, 255];
    });

    const leftNoiseBefore = Math.abs(img.data[(5 * 24 + 4) * 4] - img.data[(5 * 24 + 5) * 4]);
    applyDetailEnhance(img, { ...DEFAULT_DETAIL_PARAMS, denoise: 85 });
    const leftNoiseAfter = Math.abs(img.data[(5 * 24 + 4) * 4] - img.data[(5 * 24 + 5) * 4]);
    const edgeContrastAfter = Math.abs(img.data[(12 * 24 + 10) * 4] - img.data[(12 * 24 + 14) * 4]);

    expect(leftNoiseAfter).toBeLessThan(leftNoiseBefore * 0.5);
    expect(edgeContrastAfter).toBeGreaterThan(140);
  });

  it('positive texture and clarity increase local detail contrast', () => {
    const img = makeImageData(32, 32, (x, y) => {
      const fine = (x % 2 === 0 ? 10 : -10) + (y % 4 < 2 ? 12 : -12);
      const v = 128 + fine;
      return [v, v, v, 255];
    });
    const beforeVar = lumaVariance(img);
    applyDetailEnhance(img, { ...DEFAULT_DETAIL_PARAMS, texture: 60, clarity: 60 });
    expect(lumaVariance(img)).toBeGreaterThan(beforeVar * 1.8);
  });
});
