import { describe, it, expect } from 'vitest';
import { magicErase } from '../../src/core/tools/magicErase';

/** w×h image: white background with a red square from (s,s) to (e,e). */
function scene(w: number, h: number, s: number, e: number) {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      const inSquare = x >= s && x < e && y >= s && y < e;
      data.set(inSquare ? [220, 30, 30, 255] : [255, 255, 255, 255], i);
    }
  return data;
}
const alphaAt = (d: Uint8ClampedArray, w: number, x: number, y: number) => d[(y * w + x) * 4 + 3];
const opts = { tolerance: 20, contiguous: true, smooth: false };

describe('magicErase', () => {
  it('erases the clicked background and keeps the subject', () => {
    const d = scene(20, 20, 5, 15);
    const n = magicErase(d, 20, 20, 0, 0, opts);
    expect(n).toBe(400 - 100);
    expect(alphaAt(d, 20, 0, 0)).toBe(0);
    expect(alphaAt(d, 20, 10, 10)).toBe(255);
  });

  it('with "connected only" leaves a separate area of the same color alone', () => {
    // A white island inside the red square.
    const d = scene(20, 20, 4, 16);
    for (let y = 8; y < 12; y++) for (let x = 8; x < 12; x++) d.set([255, 255, 255, 255], (y * 20 + x) * 4);
    magicErase(d, 20, 20, 0, 0, opts);
    expect(alphaAt(d, 20, 9, 9)).toBe(255);
    const d2 = scene(20, 20, 4, 16);
    for (let y = 8; y < 12; y++) for (let x = 8; x < 12; x++) d2.set([255, 255, 255, 255], (y * 20 + x) * 4);
    magicErase(d2, 20, 20, 0, 0, { ...opts, contiguous: false });
    expect(alphaAt(d2, 20, 9, 9)).toBe(0);
  });

  it('smooth edges fade a pixel close to the erased color instead of cutting it hard', () => {
    const d = scene(10, 1, 20, 20); // all white
    d.set([215, 215, 215, 255], 5 * 4); // light gray: just outside the tolerance
    magicErase(d, 10, 1, 0, 0, { tolerance: 15, contiguous: true, smooth: true });
    const a = alphaAt(d, 10, 5, 0);
    expect(a).toBeGreaterThan(0);
    expect(a).toBeLessThan(255);
    const hard = scene(10, 1, 20, 20);
    hard.set([215, 215, 215, 255], 5 * 4);
    magicErase(hard, 10, 1, 0, 0, { tolerance: 15, contiguous: true, smooth: false });
    expect(alphaAt(hard, 10, 5, 0)).toBe(255);
  });

  it('only erases inside the selection when one is given', () => {
    const d = scene(10, 10, 20, 20); // all white
    const allowed = new Uint8Array(100);
    for (let i = 0; i < 50; i++) allowed[i] = 1; // top half
    magicErase(d, 10, 10, 0, 0, opts, allowed);
    expect(alphaAt(d, 10, 0, 0)).toBe(0);
    expect(alphaAt(d, 10, 0, 9)).toBe(255);
  });

  it('does nothing when clicking outside the layer or on a transparent pixel', () => {
    const d = scene(4, 4, 9, 9);
    expect(magicErase(d, 4, 4, -1, 0, opts)).toBe(0);
    d[3] = 0;
    expect(magicErase(d, 4, 4, 0, 0, opts)).toBe(0);
  });

  it('finishes a fill larger than one million pixels', () => {
    const w = 1200, h = 1000; // 1.2 MP of one color
    const d = new Uint8ClampedArray(w * h * 4).fill(255);
    expect(magicErase(d, w, h, 0, 0, opts)).toBe(w * h);
    expect(alphaAt(d, w, w - 1, h - 1)).toBe(0);
  });
});
