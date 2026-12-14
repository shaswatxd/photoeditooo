import { describe, it, expect } from 'vitest';
import { compareRgbaBuffers } from '../e2e/visualDiff.mjs';

describe('Visual regression pixel-diff engine', () => {
  it('reports 0% mismatch for identical RGBA buffers', () => {
    const a = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
    const b = new Uint8ClampedArray([10, 20, 30, 255, 40, 50, 60, 255]);
    const res = compareRgbaBuffers(a, b, 2, 1);
    expect(res.mismatchPixels).toBe(0);
    expect(res.mismatchPercent).toBe(0);
  });

  it('flags pixels exceeding channel tolerance and highlights them in diff buffer', () => {
    const a = new Uint8ClampedArray([10, 20, 30, 255, 100, 100, 100, 255]);
    const b = new Uint8ClampedArray([12, 22, 32, 255, 250, 100, 100, 255]);
    const res = compareRgbaBuffers(a, b, 2, 1, 10);
    expect(res.mismatchPixels).toBe(1);
    expect(res.mismatchPercent).toBe(50);
    // Second pixel highlighted magenta (255, 0, 128, 255)
    expect(Array.from(res.diffRgba.slice(4, 8))).toEqual([255, 0, 128, 255]);
  });

  it('reports 100% mismatch when dimensions/lengths differ', () => {
    const a = new Uint8ClampedArray(16);
    const b = new Uint8ClampedArray(8);
    const res = compareRgbaBuffers(a, b, 2, 2);
    expect(res.mismatchPercent).toBe(100);
  });
});
