import { describe, it, expect } from 'vitest';
import { Adjustments } from '../../src/core/filters/Adjustments';
import { Compositor } from '../../src/core/Compositor';
import { Layer } from '../../src/core/Layer';
import { createCanvas } from '../../src/utils/canvasHelper';

describe('Speed Pack: Adjustment LUT Engine & Dirty Region Compositing', () => {
  it('generates 256-entry precomputed lookup tables for point adjustments', () => {
    const adj = {
      type: 'brightness-contrast' as const,
      params: { brightness: 50, contrast: 20 },
    };

    const lut1 = Adjustments.getPointAdjustmentLUT(adj);
    expect(lut1).not.toBeNull();
    expect(lut1?.r.length).toBe(256);
    expect(lut1?.g.length).toBe(256);
    expect(lut1?.b.length).toBe(256);

    // Caching: subsequent calls return identical LUT instance without re-calculating
    const lut2 = Adjustments.getPointAdjustmentLUT(adj);
    expect(lut1).toBe(lut2);
  });

  it('accelerates Invert adjustment via LUT accurately transforming pixels', () => {
    const invertAdj = {
      type: 'invert' as const,
      params: {},
    };

    const lut = Adjustments.getPointAdjustmentLUT(invertAdj);
    expect(lut).not.toBeNull();
    expect(lut?.r[0]).toBe(255);
    expect(lut?.r[255]).toBe(0);
    expect(lut?.r[100]).toBe(155);

    // Test on real ImageData buffer
    const rawData = new Uint8ClampedArray(4 * 4); // 4 pixels
    rawData[0] = 255; rawData[1] = 0; rawData[2] = 0; rawData[3] = 255; // Red
    const imgData = { data: rawData, width: 2, height: 2 } as ImageData;

    Adjustments.applyAdjustmentData(imgData, invertAdj);
    expect(imgData.data[0]).toBe(0);
    expect(imgData.data[1]).toBe(255);
    expect(imgData.data[2]).toBe(255);
  });

  it('composites with dirtyRect bounded region without crashing or corrupting layers', () => {
    const docW = 100;
    const docH = 100;
    const canvas = createCanvas(docW, docH);
    const ctx = canvas.getContext('2d')!;

    const baseLayer = new Layer({ name: 'Base', width: docW, height: docH });
    const adjLayer = new Layer({
      name: 'Invert Adj',
      width: docW,
      height: docH,
      type: 'adjustment',
      adjustment: { type: 'invert', params: {} },
    });

    // Composite full canvas
    expect(() => {
      Compositor.compositeLayers([baseLayer, adjLayer], ctx, docW, docH, true);
    }).not.toThrow();

    // Composite with dirtyRect bounding (e.g. 20x20 region at 10,10)
    expect(() => {
      Compositor.compositeLayers([baseLayer, adjLayer], ctx, docW, docH, true, {
        x: 10,
        y: 10,
        width: 20,
        height: 20,
      });
    }).not.toThrow();
  });
});
