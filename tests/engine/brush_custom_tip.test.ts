import { describe, expect, it } from 'vitest';
import { toTipAlpha } from '../../src/utils/brushTip';

describe('custom brush tip', () => {
  it('paints the dark parts of an opaque image', () => {
    const data = new Uint8ClampedArray([0, 0, 0, 255, 255, 255, 255, 255]);
    expect(toTipAlpha(data)).toBe(true);
    expect([data[3], data[7]]).toEqual([255, 0]);
  });

  it('keeps the alpha of a transparent image', () => {
    const data = new Uint8ClampedArray([255, 255, 255, 200, 0, 0, 0, 0]);
    expect(toTipAlpha(data)).toBe(true);
    expect([data[3], data[7]]).toEqual([200, 0]);
  });

  it('rejects an image that would paint nothing', () => {
    expect(toTipAlpha(new Uint8ClampedArray([255, 255, 255, 255]))).toBe(false);
  });
});
