import { describe, it, expect } from 'vitest';
import { applyFilterToPixels } from '../../src/core/workers/filterJob';
import { shouldCloseSheet } from '../../src/hooks/useDialogMotion';

const W = 81;
const blur = (d: Uint8ClampedArray, gaussianRadius?: number) =>
  applyFilterToPixels(d, W, W, 'gaussian-blur', { gaussianRadius });
/** White on the right half, black on the left. */
const edge = () => {
  const d = new Uint8ClampedArray(W * W * 4);
  for (let i = 0; i < W * W; i++) d.set(i % W > 40 ? [255, 255, 255, 255] : [0, 0, 0, 255], i * 4);
  return d;
};
const at = (d: Uint8ClampedArray, x: number, c = 0) => d[(40 * W + x) * 4 + c];

describe('Gaussian blur radius', () => {
  it.each([3, 8])('spreads an edge like a true Gaussian of %d px', (sigma) => {
    const d = edge();
    blur(d, sigma);
    // One sigma past the edge (which lies at 40.5) a Gaussian reaches 84%.
    const share = (at(d, 40 + sigma) + at(d, 41 + sigma)) / 2 / 255;
    expect(Math.abs(share - 0.841)).toBeLessThan(0.03);
  });

  it('leaves a flat photo unchanged, up to its borders', () => {
    const d = new Uint8ClampedArray(W * W * 4);
    for (let i = 0; i < d.length; i += 4) d.set([90, 140, 200, 255], i);
    const before = d.slice();
    blur(d, 20);
    expect(d).toEqual(before);
  });

  it('does not darken colors next to transparent pixels', () => {
    const d = edge();
    for (let i = 0; i < W * W; i++) if (i % W <= 40) d[i * 4 + 3] = 0;
    blur(d, 6);
    expect(at(d, 38, 3)).toBeGreaterThan(40);
    expect(at(d, 38)).toBeGreaterThanOrEqual(253);
  });

  it('keeps the old light blur for projects saved without a radius', () => {
    const d = edge();
    blur(d);
    expect(at(d, 38)).toBe(0);
    expect(at(d, 40)).toBe(64);
  });
});

it('a sheet closes on a long pull or a quick flick, not on a nudge', () => {
  expect(shouldCloseSheet(120, 0.1)).toBe(true);
  expect(shouldCloseSheet(50, 1)).toBe(true);
  expect(shouldCloseSheet(50, 0.1)).toBe(false);
  expect(shouldCloseSheet(10, 2)).toBe(false);
});
