import { describe, expect, it } from 'vitest';
import { smartUpscaleImageData } from '../../src/core/filters/smartUpscale';

function makeStepImage(w: number, h: number): ImageData {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      const bright = x >= w / 2;
      data[idx] = bright ? 230 : 30;
      data[idx + 1] = bright ? 220 : 40;
      data[idx + 2] = bright ? 210 : 50;
      data[idx + 3] = 255;
    }
  }
  return { data, width: w, height: h, colorSpace: 'srgb' } as ImageData;
}

describe('Smart 2x/4x Upscaler', () => {
  it('upscales exact dimensions for 2x and 4x', () => {
    const src = makeStepImage(12, 8);
    const up2 = smartUpscaleImageData(src, 2, 50);
    expect(up2.width).toBe(24);
    expect(up2.height).toBe(16);

    const up4 = smartUpscaleImageData(src, 4, 50);
    expect(up4.width).toBe(48);
    expect(up4.height).toBe(32);
  });

  it('preserves high-contrast edge sharpness across the step boundary', () => {
    const src = makeStepImage(16, 16);
    const up = smartUpscaleImageData(src, 2, 70);
    const y = 16;
    const leftVal = up.data[(y * up.width + 13) * 4];
    const rightVal = up.data[(y * up.width + 18) * 4];
    expect(rightVal - leftVal).toBeGreaterThan(170);
  });

  it('does not bleed dark RGB fringes into transparent edges', () => {
    const w = 10;
    const h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        if (x < 5) {
          data[idx] = 255;
          data[idx + 1] = 255;
          data[idx + 2] = 255;
          data[idx + 3] = 255;
        } else {
          data[idx] = 0;
          data[idx + 1] = 0;
          data[idx + 2] = 0;
          data[idx + 3] = 0;
        }
      }
    }
    const src = { data, width: w, height: h, colorSpace: 'srgb' } as ImageData;
    const up = smartUpscaleImageData(src, 2, 0);
    // Semi-transparent border pixel should still have bright white RGB, not dark black bleed
    const borderIdx = (10 * up.width + 9) * 4;
    expect(up.data[borderIdx]).toBeGreaterThan(220);
  });
});
