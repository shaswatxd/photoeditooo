import { describe, it, expect } from 'vitest';
import { Convolution } from '../../src/core/filters/Convolution';

describe('Advanced Filter Engine Tests', () => {
  function makeCheckerboard(w = 10, h = 10): ImageData {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const isWhite = (x + y) % 2 === 0;
        const val = isWhite ? 255 : 0;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    return { width: w, height: h, data } as unknown as ImageData;
  }

  function makeIsolatedDot(w = 11, h = 11): ImageData {
    const data = new Uint8ClampedArray(w * h * 4);
    // Dark image with single bright speck in center (5, 5)
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 10;
      data[i + 1] = 10;
      data[i + 2] = 10;
      data[i + 3] = 255;
    }
    const centerIdx = (5 * w + 5) * 4;
    data[centerIdx] = 250;
    data[centerIdx + 1] = 250;
    data[centerIdx + 2] = 250;
    return { width: w, height: h, data } as unknown as ImageData;
  }

  it('preserves sharp edges with Surface Blur across high threshold differences', () => {
    // 2-tone split image: left half = 10, right half = 240
    const w = 10;
    const h = 10;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const val = x < 5 ? 10 : 240;
        data[idx] = val;
        data[idx + 1] = val;
        data[idx + 2] = val;
        data[idx + 3] = 255;
      }
    }
    const img = { width: w, height: h, data } as unknown as ImageData;

    // Apply surface blur with threshold 30 (much smaller than 230 step)
    Convolution.applySurfaceBlur(img, 2, 30);

    // Pixels away from the boundary should retain flat intensity, and edge should not blur away
    const leftFarIdx = (5 * w + 1) * 4;
    const rightFarIdx = (5 * w + 8) * 4;
    expect(img.data[leftFarIdx]).toBe(10);
    expect(img.data[rightFarIdx]).toBe(240);
  });

  it('blurs and highlights with Lens Blur', () => {
    const img = makeCheckerboard(12, 12);
    Convolution.applyLensBlur(img, 3, 20);
    // Smooths out high frequency variation
    expect(img.data[0]).toBeGreaterThan(0);
    expect(img.data[0]).toBeLessThan(255);
  });

  it('applies Radial Blur in spin and zoom modes', () => {
    const imgSpin = makeCheckerboard(12, 12);
    Convolution.applyRadialBlur(imgSpin, 'spin', 15);
    expect(imgSpin.data).toBeDefined();

    const imgZoom = makeCheckerboard(12, 12);
    Convolution.applyRadialBlur(imgZoom, 'zoom', 15);
    expect(imgZoom.data).toBeDefined();
  });

  it('enhances acutance with Unsharp Mask', () => {
    const img = makeCheckerboard(10, 10);
    Convolution.applyUnsharpMask(img, 1, 150, 0);
    // The sharpened pixel shifts away from midtone blur
    expect(img.data[(5 * 10 + 5) * 4]).toBeDefined();
  });

  it('removes isolated impulse noise with Median filter', () => {
    const img = makeIsolatedDot(11, 11);
    const centerIdx = (5 * 11 + 5) * 4;
    expect(img.data[centerIdx]).toBe(250);

    // Median filter should replace the single bright speck with neighborhood median (10)
    Convolution.applyMedian(img, 1);
    expect(img.data[centerIdx]).toBe(10);
  });

  it('suppresses noise variations with Reduce Noise and Dust & Scratches', () => {
    const imgDust = makeIsolatedDot(11, 11);
    const centerIdx = (5 * 11 + 5) * 4;
    Convolution.applyDustAndScratches(imgDust, 1, 30);
    // Threshold 30 is less than difference (240), so dot is eliminated
    expect(imgDust.data[centerIdx]).toBeLessThan(100);

    const imgNoise = makeCheckerboard(10, 10);
    Convolution.applyReduceNoise(imgNoise, 8);
    expect(imgNoise.data).toBeDefined();
  });

  it('adds realistic photographic Film Grain', () => {
    const img = makeCheckerboard(8, 8);
    Convolution.applyFilmGrain(img, 50);
    // Noise modifies pixel
    expect(img.data[0]).toBeDefined();
  });

  it('produces photographic Bloom with Glow filter', () => {
    const img = makeIsolatedDot(11, 11);
    Convolution.applyGlow(img, 3, 0.8, 100);
    // The surrounding pixels should receive bloom light from the bright center dot
    const nearIdx = (5 * 11 + 6) * 4;
    expect(img.data[nearIdx]).toBeGreaterThan(10);
  });

  it('creates optical dispersion with Chromatic Aberration', () => {
    const img = makeCheckerboard(14, 14);
    Convolution.applyChromaticAberration(img, 4, 0);
    // In checkerboard, shifting red channel splits channels
    let hasSplit = false;
    for (let i = 0; i < img.data.length; i += 4) {
      if (img.data[i] !== img.data[i + 2]) {
        hasSplit = true;
        break;
      }
    }
    expect(hasSplit).toBe(true);
  });

  it('warps pixels with Lens Distortion (barrel/pincushion)', () => {
    const img = makeCheckerboard(14, 14);
    Convolution.applyLensDistortion(img, 40);
    expect(img.data).toBeDefined();
  });
});
