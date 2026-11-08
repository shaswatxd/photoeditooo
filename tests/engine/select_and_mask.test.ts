import { describe, it, expect } from 'vitest';
import { RefineEdge } from '../../src/core/tools/RefineEdge';

describe('RefineEdge (Select and Mask) Algorithm Tests', () => {
  it('smooths mask edges using box filtering', () => {
    const w = 10;
    const h = 10;
    const mask = new Uint8Array(w * h);
    // Fill left half with 255
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < 5; x++) {
        mask[y * w + x] = 255;
      }
    }

    const smoothed = RefineEdge.smoothMask(mask, w, h, 2);
    // Boundary pixel at x = 4 should now be softer than 255
    expect(smoothed[5 * w + 4]).toBeLessThan(255);
    expect(smoothed[5 * w + 4]).toBeGreaterThan(0);
  });

  it('feathers mask edges into a smooth gradient', () => {
    const w = 20;
    const h = 20;
    const mask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < 10; x++) {
        mask[y * w + x] = 255;
      }
    }

    const feathered = RefineEdge.featherMask(mask, w, h, 3);
    const midIdx = 10 * w + 9;
    const outsideIdx = 10 * w + 11;

    expect(feathered[midIdx]).toBeLessThan(255);
    expect(feathered[outsideIdx]).toBeGreaterThan(0);
    // Gradient monotonicity
    expect(feathered[midIdx]).toBeGreaterThan(feathered[outsideIdx]);
  });

  it('increases edge steepness with contrastMask', () => {
    const mask = new Uint8Array([0, 50, 128, 200, 255]);
    const contrasted = RefineEdge.contrastMask(mask, 50);

    expect(contrasted[0]).toBe(0);
    expect(contrasted[4]).toBe(255);
    // Low value (<128) pushed further down towards 0
    expect(contrasted[1]).toBeLessThan(50);
    // High value (>128) pushed further up towards 255
    expect(contrasted[3]).toBeGreaterThan(200);
  });

  it('shifts edges with dilation and erosion', () => {
    const w = 10;
    const h = 10;
    const mask = new Uint8Array(w * h);
    // 2x2 square in center
    mask[4 * w + 4] = 255;
    mask[4 * w + 5] = 255;
    mask[5 * w + 4] = 255;
    mask[5 * w + 5] = 255;

    // Dilate (shift +50%)
    const dilated = RefineEdge.shiftEdgeMask(mask, w, h, 50);
    expect(dilated[4 * w + 3]).toBe(255); // Expanded outward

    // Erode (shift -50%)
    const eroded = RefineEdge.shiftEdgeMask(mask, w, h, -50);
    expect(eroded[4 * w + 4]).toBe(0); // Shrunk inward
  });

  it('decontaminates fringe colors from halo pixels', () => {
    const w = 4;
    const h = 2;
    const data = new Uint8ClampedArray(w * h * 4);
    const mask = new Uint8Array(w * h);

    // Left pixels (x=0,1): pure blue subject (0, 0, 255), opaque (mask=255)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < 2; x++) {
        const idx = y * w + x;
        mask[idx] = 255;
        data[idx * 4] = 0;
        data[idx * 4 + 1] = 0;
        data[idx * 4 + 2] = 255;
        data[idx * 4 + 3] = 255;
      }
    }

    // Border pixel at (2, 0): contaminated green halo (0, 255, 0), semi-transparent (mask=128)
    const haloIdx = 2;
    mask[haloIdx] = 128;
    data[haloIdx * 4] = 0;
    data[haloIdx * 4 + 1] = 255; // green spill
    data[haloIdx * 4 + 2] = 0;
    data[haloIdx * 4 + 3] = 255;

    const img = { width: w, height: h, data } as unknown as ImageData;
    RefineEdge.decontaminateColors(img, mask, 100);

    // Halo pixel should receive blue color from interior opaque pixels
    expect(img.data[haloIdx * 4 + 2]).toBeGreaterThan(150);
  });

  it('executes full refine pipeline end to end', () => {
    const w = 15;
    const h = 15;
    const mask = new Uint8Array(w * h);
    for (let y = 3; y < 12; y++) {
      for (let x = 3; x < 12; x++) {
        mask[y * w + x] = 255;
      }
    }

    const refined = RefineEdge.refineSelectionMask(mask, w, h, {
      smooth: 20,
      feather: 2,
      contrast: 20,
      shiftEdge: 10,
    });

    expect(refined.length).toBe(mask.length);
    expect(refined[7 * w + 7]).toBe(255);
  });
});
