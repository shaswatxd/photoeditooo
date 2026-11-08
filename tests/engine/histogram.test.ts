import { describe, it, expect } from 'vitest';
import { Adjustments } from '../../src/core/filters/Adjustments';

describe('Histogram & Color Distribution Tests', () => {
  it('computes accurate tonal bins and luminance distribution', () => {
    const w = 4;
    const h = 4;
    const data = new Uint8ClampedArray(w * h * 4);

    // Half black (0,0,0) and half white (255,255,255)
    for (let i = 0; i < data.length; i += 4) {
      const val = i < data.length / 2 ? 0 : 255;
      data[i] = val;
      data[i + 1] = val;
      data[i + 2] = val;
      data[i + 3] = 255;
    }

    const img = { width: w, height: h, data } as unknown as ImageData;
    const hist = Adjustments.computeHistogram(img);

    expect(hist.luminance[0]).toBe(8);
    expect(hist.luminance[255]).toBe(8);
    expect(hist.r[0]).toBe(8);
    expect(hist.r[255]).toBe(8);
    expect(hist.maxCount).toBe(8);
  });
});
