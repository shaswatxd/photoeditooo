import { describe, expect, it } from 'vitest';
import { HistoryBrushTool } from '../../src/core/tools/HistoryBrushTool';
import type { Layer } from '../../src/core/Layer';

/** A tiny in-memory stand-in for a layer's 2D context. */
function fakeLayer(width: number, height: number, fill: number[], x = 0, y = 0): Layer {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) data.set(fill, i * 4);
  const ctx = {
    getImageData: (sx: number, sy: number, w: number, h: number) => {
      const out = new Uint8ClampedArray(w * h * 4);
      for (let yy = 0; yy < h; yy++)
        for (let xx = 0; xx < w; xx++) out.set(data.subarray(((sy + yy) * width + sx + xx) * 4, ((sy + yy) * width + sx + xx) * 4 + 4), (yy * w + xx) * 4);
      return { data: out, width: w, height: h } as ImageData;
    },
    putImageData: (img: ImageData, dx: number, dy: number) => {
      for (let yy = 0; yy < img.height; yy++)
        for (let xx = 0; xx < img.width; xx++) data.set(img.data.subarray((yy * img.width + xx) * 4, (yy * img.width + xx) * 4 + 4), ((dy + yy) * width + dx + xx) * 4);
    },
  };
  return { width, height, x, y, visible: true, canvas: {}, ctx, invalidateRegionEdit: () => {}, markPixelsDirty: () => {}, data } as unknown as Layer;
}

const px = (l: Layer, x: number, y: number) => Array.from((l as unknown as { data: Uint8ClampedArray }).data.subarray((y * l.width + x) * 4, (y * l.width + x) * 4 + 4));

describe('HistoryBrushTool', () => {
  it('paints the old pixels back under the brush, and only there', () => {
    const before = fakeLayer(20, 20, [200, 10, 10, 255]);
    const now = fakeLayer(20, 20, [10, 10, 200, 255]);
    const tool = new HistoryBrushTool();
    tool.options = { size: 6, opacity: 1, hardness: 1 };
    tool.setSource(before);
    tool.onPointerDown(10, 10, now);
    tool.onPointerUp(now);
    expect(px(now, 10, 10)).toEqual([200, 10, 10, 255]);
    expect(px(now, 2, 2)).toEqual([10, 10, 200, 255]);
  });

  it('blends with opacity and follows layer offsets', () => {
    const before = fakeLayer(20, 20, [100, 100, 100, 255], 5, 0);
    const now = fakeLayer(20, 20, [0, 0, 0, 255], 0, 0);
    const tool = new HistoryBrushTool();
    tool.options = { size: 4, opacity: 0.5, hardness: 1 };
    tool.setSource(before);
    tool.applyAt(10, 10, now);
    expect(px(now, 10, 10)[0]).toBe(50);
    // Left of the old layer there was nothing: painting fades toward transparent.
    tool.applyAt(2, 10, now);
    expect(px(now, 2, 10)[3]).toBeLessThan(255);
  });

  it('does nothing without a source', () => {
    const now = fakeLayer(10, 10, [1, 2, 3, 255]);
    const tool = new HistoryBrushTool();
    tool.applyAt(5, 5, now);
    expect(px(now, 5, 5)).toEqual([1, 2, 3, 255]);
  });
});
