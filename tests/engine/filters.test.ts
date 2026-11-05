import { describe, it, expect } from 'vitest';
import { Adjustments } from '../../src/core/filters/Adjustments';
import { Convolution } from '../../src/core/filters/Convolution';

describe('Image Adjustments and Convolution Filters', () => {
  it('should invert colors accurately', () => {
    // 1 pixel: R=100, G=150, B=200, A=255
    const data = new Uint8ClampedArray([100, 150, 200, 255]);
    const imgData = { width: 1, height: 1, data } as ImageData;

    Adjustments.applyInvert(imgData);

    expect(imgData.data[0]).toBe(155); // 255 - 100
    expect(imgData.data[1]).toBe(105); // 255 - 150
    expect(imgData.data[2]).toBe(55);  // 255 - 200
    expect(imgData.data[3]).toBe(255); // Alpha preserved
  });

  it('should convert to grayscale with standard luminance formula', () => {
    const data = new Uint8ClampedArray([255, 0, 0, 255]); // Pure red
    const imgData = { width: 1, height: 1, data } as ImageData;

    Adjustments.applyGrayscale(imgData);

    // 0.299 * 255 = 76.245 -> ~76
    expect(imgData.data[0]).toBeCloseTo(76, 0);
    expect(imgData.data[1]).toBeCloseTo(76, 0);
    expect(imgData.data[2]).toBeCloseTo(76, 0);
    expect(imgData.data[3]).toBe(255);
  });

  it('should adjust brightness and contrast', () => {
    const data = new Uint8ClampedArray([100, 100, 100, 255]);
    const imgData = { width: 1, height: 1, data } as ImageData;

    Adjustments.applyBrightnessContrast(imgData, 20, 0);
    expect(imgData.data[0]).toBe(120);
    expect(imgData.data[1]).toBe(120);
    expect(imgData.data[2]).toBe(120);
  });

  it('should adjust hue and saturation', () => {
    const data = new Uint8ClampedArray([255, 128, 64, 255]);
    const imgData = { width: 1, height: 1, data } as ImageData;

    Adjustments.applyHueSaturation(imgData, 0, -100); // Complete desaturation
    // When saturation is -100, R, G, B should be equal
    expect(imgData.data[0]).toBe(imgData.data[1]);
    expect(imgData.data[1]).toBe(imgData.data[2]);
  });

  it('should apply single-pass Pro Adjustments (exposure, temperature, highlights, vibrance)', () => {
    const data = new Uint8ClampedArray([100, 100, 100, 255]);
    const imgData = { width: 1, height: 1, data } as ImageData;

    // Test warm temperature: Red increases, Blue decreases
    Adjustments.applyProAdjustments(imgData, { temperature: 30 });
    expect(imgData.data[0]).toBeGreaterThan(100);
    expect(imgData.data[2]).toBeLessThan(100);

    // Test exposure boost
    const expData = new Uint8ClampedArray([100, 100, 100, 255]);
    const expImg = { width: 1, height: 1, data: expData } as ImageData;
    Adjustments.applyProAdjustments(expImg, { exposure: 25 });
    expect(expImg.data[0]).toBeGreaterThan(100);
  });

  it('should apply convolution kernel for blur and sharpen', () => {
    // 3x3 image with center bright pixel
    const data = new Uint8ClampedArray(3 * 3 * 4);
    const centerIdx = (1 * 3 + 1) * 4;
    data[centerIdx] = 255;
    data[centerIdx + 1] = 255;
    data[centerIdx + 2] = 255;
    data[centerIdx + 3] = 255;

    const imgData = { width: 3, height: 3, data } as ImageData;
    Convolution.applyGaussianBlur(imgData);

    // Neighbors should now have non-zero values due to blur kernel
    const neighborIdx = (0 * 3 + 1) * 4;
    expect(imgData.data[neighborIdx]).toBeGreaterThan(0);
  });

  it('should apply noise without modifying alpha channel', () => {
    const data = new Uint8ClampedArray([128, 128, 128, 255]);
    const imgData = { width: 1, height: 1, data } as ImageData;
    Convolution.applyNoise(imgData, 20);

    expect(imgData.data[3]).toBe(255); // Alpha preserved
  });

  it('should apply high pass filter normalizing uniform background to neutral gray', () => {
    // 3x3 uniform image
    const data = new Uint8ClampedArray(3 * 3 * 4).fill(100);
    for (let i = 3; i < data.length; i += 4) data[i] = 255;
    const imgData = { width: 3, height: 3, data } as ImageData;

    Convolution.applyHighPass(imgData);

    // Uniform area minus blurred uniform area is 0, offset by 128 = 128
    expect(imgData.data[0]).toBeCloseTo(128, 0);
  });

  it('should apply sepia tone transformation', () => {
    const data = new Uint8ClampedArray([100, 100, 100, 255]);
    const imgData = { width: 1, height: 1, data } as ImageData;

    Adjustments.applySepia(imgData);

    // Sepia produces warmer red tones: R > G > B
    expect(imgData.data[0]).toBeGreaterThan(imgData.data[1]);
    expect(imgData.data[1]).toBeGreaterThan(imgData.data[2]);
    expect(imgData.data[3]).toBe(255);
  });

  it('should apply threshold binary conversion', () => {
    // 2 pixels: one dark (50, 50, 50) and one bright (200, 200, 200)
    const data = new Uint8ClampedArray([
      50, 50, 50, 255,
      200, 200, 200, 255
    ]);
    const imgData = { width: 2, height: 1, data } as ImageData;

    Adjustments.applyThreshold(imgData, 128);

    // Pixel 0 below threshold -> 0
    expect(imgData.data[0]).toBe(0);
    expect(imgData.data[1]).toBe(0);
    expect(imgData.data[2]).toBe(0);

    // Pixel 1 above threshold -> 255
    expect(imgData.data[4]).toBe(255);
    expect(imgData.data[5]).toBe(255);
    expect(imgData.data[6]).toBe(255);
  });

  it('should apply posterize quantization', () => {
    const data = new Uint8ClampedArray([63, 120, 190, 255]);
    const imgData = { width: 1, height: 1, data } as ImageData;

    Adjustments.applyPosterize(imgData, 4);

    // 4 levels have discrete steps at 0, 85, 170, 255
    const allowed = [0, 85, 170, 255];
    expect(allowed).toContain(imgData.data[0]);
    expect(allowed).toContain(imgData.data[1]);
    expect(allowed).toContain(imgData.data[2]);
  });

  it('should apply auto contrast stretching min and max levels to 0 and 255', () => {
    // 2 pixels: 50 and 200
    const data = new Uint8ClampedArray([
      50, 50, 50, 255,
      200, 200, 200, 255
    ]);
    const imgData = { width: 2, height: 1, data } as ImageData;

    Adjustments.applyAutoContrast(imgData);

    // Minimum should stretch to 0, maximum to 255
    expect(imgData.data[0]).toBe(0);
    expect(imgData.data[4]).toBe(255);
  });

  it('should apply pixelate mosaic grouping adjacent pixels into uniform color blocks', () => {
    // 4x4 image with varying pixels
    const data = new Uint8ClampedArray(4 * 4 * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = i * 2;
      data[i + 1] = i * 2;
      data[i + 2] = i * 2;
      data[i + 3] = 255;
    }
    const imgData = { width: 4, height: 4, data } as ImageData;

    Convolution.applyMosaic(imgData, 2);

    // Top-left 2x2 block (0,0) and (1,0) should have identical averaged RGB
    expect(imgData.data[0]).toBe(imgData.data[4]);
    expect(imgData.data[1]).toBe(imgData.data[5]);
    expect(imgData.data[2]).toBe(imgData.data[6]);
  });
});
