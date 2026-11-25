import { describe, it, expect } from 'vitest';
import { Adjustments } from '../../src/core/filters/Adjustments';

describe('Levels and Curves Color Engine', () => {
  it('should compute 256-bin histogram for ImageData accurately', () => {
    // 2x2 image:
    // Pixel 0: [0, 0, 0, 255] (black)
    // Pixel 1: [255, 255, 255, 255] (white)
    // Pixel 2: [128, 64, 32, 255]
    // Pixel 3: [128, 64, 32, 255]
    const data = new Uint8ClampedArray([
      0, 0, 0, 255,
      255, 255, 255, 255,
      128, 64, 32, 255,
      128, 64, 32, 255,
    ]);
    const imgData = { width: 2, height: 2, data } as ImageData;

    const hist = Adjustments.computeHistogram(imgData);

    expect(hist.r.length).toBe(256);
    expect(hist.g.length).toBe(256);
    expect(hist.b.length).toBe(256);
    expect(hist.luminance.length).toBe(256);

    expect(hist.r[0]).toBe(1);
    expect(hist.r[255]).toBe(1);
    expect(hist.r[128]).toBe(2);

    expect(hist.g[0]).toBe(1);
    expect(hist.g[255]).toBe(1);
    expect(hist.g[64]).toBe(2);

    expect(hist.b[0]).toBe(1);
    expect(hist.b[255]).toBe(1);
    expect(hist.b[32]).toBe(2);

    expect(hist.maxCount).toBeGreaterThanOrEqual(2);
  });

  it('should create identity Levels LUT when default parameters are passed', () => {
    const lut = Adjustments.createLevelsLut(0, 1.0, 255, 0, 255);
    expect(lut.length).toBe(256);
    expect(lut[0]).toBe(0);
    expect(lut[128]).toBe(128);
    expect(lut[255]).toBe(255);
  });

  it('should clamp black point and white point in Levels LUT', () => {
    // Everything <= 50 becomes 0, everything >= 200 becomes 255
    const lut = Adjustments.createLevelsLut(50, 1.0, 200, 0, 255);
    expect(lut[0]).toBe(0);
    expect(lut[50]).toBe(0);
    expect(lut[200]).toBe(255);
    expect(lut[255]).toBe(255);
    // Midpoint between 50 and 200 is 125 -> should map near 127/128
    expect(Math.abs(lut[125] - 128)).toBeLessThanOrEqual(2);
  });

  it('should apply gamma adjustments in Levels LUT', () => {
    // Gamma > 1 brightens midtones
    const lutBright = Adjustments.createLevelsLut(0, 1.5, 255, 0, 255);
    expect(lutBright[128]).toBeGreaterThan(128);

    // Gamma < 1 darkens midtones
    const lutDark = Adjustments.createLevelsLut(0, 0.6, 255, 0, 255);
    expect(lutDark[128]).toBeLessThan(128);
  });

  it('should apply Levels transformation to ImageData without altering alpha', () => {
    const data = new Uint8ClampedArray([100, 100, 100, 200]);
    const imgData = { width: 1, height: 1, data } as ImageData;

    Adjustments.applyLevels(imgData, 50, 1.0, 200, 0, 255);

    expect(imgData.data[0]).not.toBe(100);
    expect(imgData.data[3]).toBe(200); // Alpha preserved intact
  });

  it('should create identity Curves LUT for diagonal linear points (0,0) to (255,255)', () => {
    const lut = Adjustments.createCurveLut([
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ]);
    expect(lut.length).toBe(256);
    // Every entry, not just the midpoint: an eased S-curve also passes 0/128/255.
    for (let i = 0; i < 256; i++) expect(lut[i]).toBe(i);
  });

  it('keeps a straight two-point curve straight and never overshoots between points', () => {
    const line = Adjustments.createCurveLut([
      { x: 0, y: 50 },
      { x: 255, y: 200 },
    ]);
    for (let i = 0; i < 256; i++) expect(Math.abs(line[i] - (50 + (150 * i) / 255))).toBeLessThanOrEqual(0.5);

    const curve = Adjustments.createCurveLut([
      { x: 0, y: 0 },
      { x: 64, y: 40 },
      { x: 192, y: 215 },
      { x: 255, y: 255 },
    ]);
    for (let i = 1; i < 256; i++) expect(curve[i]).toBeGreaterThanOrEqual(curve[i - 1]);
  });

  it('should interpolate S-curve for contrast boost correctly', () => {
    // S-curve: lower shadows, boost highlights
    const lut = Adjustments.createCurveLut([
      { x: 0, y: 0 },
      { x: 64, y: 40 }, // Darkened shadows
      { x: 192, y: 215 }, // Boosted highlights
      { x: 255, y: 255 },
    ]);

    expect(lut[64]).toBeLessThan(64);
    expect(lut[192]).toBeGreaterThan(192);
    expect(lut[0]).toBe(0);
    expect(lut[255]).toBe(255);
  });

  it('should apply Curves transformation per-channel to ImageData', () => {
    const data = new Uint8ClampedArray([64, 128, 192, 255]);
    const imgData = { width: 1, height: 1, data } as ImageData;

    const masterLut = Adjustments.createCurveLut([{ x: 0, y: 0 }, { x: 255, y: 255 }]); // Identity master
    const rLut = Adjustments.createCurveLut([{ x: 0, y: 0 }, { x: 255, y: 100 }]); // Cap R
    const gLut = Adjustments.createCurveLut([{ x: 0, y: 0 }, { x: 255, y: 255 }]); // Identity G
    const bLut = Adjustments.createCurveLut([{ x: 0, y: 50 }, { x: 255, y: 255 }]); // Boost B

    Adjustments.applyCurves(imgData, masterLut, rLut, gLut, bLut);

    expect(imgData.data[0]).toBeLessThan(64);
    expect(imgData.data[1]).toBe(128);
    expect(imgData.data[2]).toBeGreaterThan(192);
    expect(imgData.data[3]).toBe(255);
  });
});
