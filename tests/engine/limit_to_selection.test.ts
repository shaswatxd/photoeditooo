import { describe, it, expect } from 'vitest';
import { limitToSelection } from '../../src/core/filters/limitToSelection';

describe('limitToSelection', () => {
  it('keeps the filter only where the document mask selects, honouring layer offset', () => {
    const original = new Uint8ClampedArray(12).fill(10);
    const filtered = new Uint8ClampedArray(12).fill(210);
    // A 3x1 layer starting at document x=1; the mask selects x=1 fully and x=2 half.
    const mask = new Uint8Array([0, 255, 128, 0]);
    limitToSelection(original, filtered, { width: 3, height: 1, x: 1, y: 0 }, mask, 4, 1);
    expect(filtered[0]).toBe(210);
    expect(filtered[4]).toBeGreaterThan(105);
    expect(filtered[4]).toBeLessThan(115);
    expect(filtered[8]).toBe(10);
  });
});
