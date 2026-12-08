import { describe, expect, it } from 'vitest';
import {
  applyColorMatch,
  applyCubeLut,
  computeLabStats,
  parseCubeLut,
} from '../../src/core/filters/lutAndColorMatch';

function makeSolidImage(w: number, h: number, r: number, g: number, b: number): ImageData {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  }
  return { data, width: w, height: h, colorSpace: 'srgb' } as ImageData;
}

describe('.cube 3D LUT and Color Match', () => {
  it('parses a valid 2x2x2 .cube LUT and applies color inversion via trilinear interpolation', () => {
    const cubeText = [
      'TITLE "Invert 2x2x2"',
      'LUT_3D_SIZE 2',
      'DOMAIN_MIN 0.0 0.0 0.0',
      'DOMAIN_MAX 1.0 1.0 1.0',
      // R-fastest order: (r,g,b) in {0,1}^3 -> inverted (1-r, 1-g, 1-b)
      '1.0 1.0 1.0', // 0,0,0
      '0.0 1.0 1.0', // 1,0,0
      '1.0 0.0 1.0', // 0,1,0
      '0.0 0.0 1.0', // 1,1,0
      '1.0 1.0 0.0', // 0,0,1
      '0.0 1.0 0.0', // 1,0,1
      '1.0 0.0 0.0', // 0,1,1
      '0.0 0.0 0.0', // 1,1,1
    ].join('\n');

    const lut = parseCubeLut(cubeText);
    expect(lut.title).toBe('Invert 2x2x2');
    expect(lut.size).toBe(2);

    const img = makeSolidImage(4, 4, 255, 0, 128);
    applyCubeLut(img, lut, 100);
    expect(img.data[0]).toBe(0);
    expect(img.data[1]).toBe(255);
    expect(img.data[2]).toBeGreaterThanOrEqual(126);
    expect(img.data[2]).toBeLessThanOrEqual(129);
  });

  it('rejects malformed .cube files cleanly', () => {
    expect(() => parseCubeLut('TITLE "Bad"\n0 0 0')).toThrow(/LUT_3D_SIZE/);
  });

  it('transfers warm color mood from a reference image onto a cool target image', () => {
    const coolTarget = makeSolidImage(16, 16, 60, 110, 200);
    const warmRef = makeSolidImage(16, 16, 220, 140, 60);
    const refStats = computeLabStats(warmRef);

    applyColorMatch(coolTarget, refStats, 100, 100);
    // After matching to warmRef, Red should now exceed Blue significantly
    expect(coolTarget.data[0]).toBeGreaterThan(coolTarget.data[2] + 80);
  });
});
