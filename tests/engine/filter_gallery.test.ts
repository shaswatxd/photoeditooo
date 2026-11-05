import { describe, it, expect } from 'vitest';
import { Convolution } from '../../src/core/filters/Convolution';

describe('Filter Gallery: Convolution & Creative Effects', () => {
  it('applies box blur with variable radius to smooth pixel buffer', () => {
    const w = 10, h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    // Center pixel is 255
    data[(5 * w + 5) * 4] = 255;
    data[(5 * w + 5) * 4 + 3] = 255;

    const imgData = { width: w, height: h, data } as ImageData;
    Convolution.applyBoxBlur(imgData, 2);

    // Neighbor pixels should receive diffused energy
    expect(imgData.data[(5 * w + 6) * 4]).toBeGreaterThan(0);
    expect(imgData.data[(5 * w + 5) * 4]).toBeLessThan(255);
  });

  it('applies radial vignette shading correctly tapering edges', () => {
    const w = 20, h = 20;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 200;
      data[i + 1] = 200;
      data[i + 2] = 200;
      data[i + 3] = 255;
    }

    const imgData = { width: w, height: h, data } as ImageData;
    Convolution.applyVignette(imgData, 0.8);

    // Center pixel should be close to original
    const centerIdx = (10 * w + 10) * 4;
    expect(imgData.data[centerIdx]).toBeGreaterThan(180);

    // Corner pixel (0, 0) should be substantially darkened by vignette
    const cornerIdx = 0;
    expect(imgData.data[cornerIdx]).toBeLessThan(imgData.data[centerIdx]);
  });
});
