import { describe, it, expect, beforeEach, vi } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { Compositor } from '../../src/core/Compositor';
import { Adjustments } from '../../src/core/filters/Adjustments';

function createMockCanvasAndCtx(width: number, height: number) {
  const drawCalls: Array<{ args: unknown[] }> = [];
  const clearCalls: Array<[number, number, number, number]> = [];
  const clipRects: Array<[number, number, number, number]> = [];

  const canvas: any = {
    width,
    height,
    getContext: () => ctx,
  };

  const ctx: any = {
    canvas,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    clip: () => {},
    rect: (x: number, y: number, w: number, h: number) => {
      clipRects.push([x, y, w, h]);
    },
    clearRect: (x: number, y: number, w: number, h: number) => {
      clearCalls.push([x, y, w, h]);
    },
    drawImage: (...args: unknown[]) => {
      drawCalls.push({ args });
    },
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4),
    }),
    putImageData: () => {},
  };

  return { canvas, ctx, drawCalls, clearCalls, clipRects };
}

describe('Adjustment layer caching and dirty-region repaints', () => {
  beforeEach(() => {
    Compositor.clearAdjustmentCache();
    vi.restoreAllMocks();
  });

  it('caches intermediate adjustment layer composites and skips recomputation when upper layers change', () => {
    const base = new Layer({ name: 'Base', width: 100, height: 100 });
    const adj1 = new Layer({
      name: 'Brightness',
      type: 'adjustment',
      width: 100,
      height: 100,
      adjustment: { type: 'brightness-contrast', params: { brightness: 20, contrast: 0 } },
    });
    const adj2 = new Layer({
      name: 'HueSat',
      type: 'adjustment',
      width: 100,
      height: 100,
      adjustment: { type: 'hue-saturation', params: { hue: 15, saturation: 10, lightness: 0 } },
    });
    const top = new Layer({ name: 'TopBrush', width: 100, height: 100 });
    const layers = [base, adj1, adj2, top];

    const applySpy = vi.spyOn(Adjustments, 'applyAdjustmentData');
    const { ctx } = createMockCanvasAndCtx(100, 100);

    // 1. Cold composite: both adjustment layers run and populate cache
    Compositor.compositeLayers(layers, ctx, 100, 100, true);
    expect(applySpy).toHaveBeenCalledTimes(2);
    expect(Compositor.getAdjustmentCacheStats().entries).toBe(2);

    // 2. Edit top layer (above both adjustment layers): 0 adjustment calls!
    applySpy.mockClear();
    top.setOpacity(0.5);
    Compositor.compositeLayers(layers, ctx, 100, 100, true);
    expect(applySpy).toHaveBeenCalledTimes(0);

    // 3. Edit adj2 only: adj1 hits cache, only adj2 recomputes (1 call)
    applySpy.mockClear();
    adj2.adjustment = { type: 'hue-saturation', params: { hue: 40, saturation: 10, lightness: 0 } };
    Compositor.compositeLayers(layers, ctx, 100, 100, true);
    expect(applySpy).toHaveBeenCalledTimes(1);

    // 4. Edit base layer below adj1: both adj1 and adj2 recompute (2 calls)
    applySpy.mockClear();
    base.invalidateRenderCache();
    Compositor.compositeLayers(layers, ctx, 100, 100, true);
    expect(applySpy).toHaveBeenCalledTimes(2);
  });

  it('blits dirtyRect slice from cached adjustment layer when painting above adjustments', () => {
    const base = new Layer({ name: 'Base', width: 200, height: 200 });
    const adj = new Layer({
      name: 'Levels',
      type: 'adjustment',
      width: 200,
      height: 200,
      adjustment: { type: 'brightness-contrast', params: { brightness: 10, contrast: 5 } },
    });
    const brushLayer = new Layer({ name: 'Brush', width: 200, height: 200 });
    const layers = [base, adj, brushLayer];

    const applySpy = vi.spyOn(Adjustments, 'applyAdjustmentData');
    const { ctx, clearCalls, drawCalls } = createMockCanvasAndCtx(200, 200);

    // Warm cache with full composite
    Compositor.compositeLayers(layers, ctx, 200, 200, true);
    expect(applySpy).toHaveBeenCalledTimes(1);

    // Dirty-region paint on brushLayer above adj
    applySpy.mockClear();
    clearCalls.length = 0;
    drawCalls.length = 0;
    brushLayer.markStamp(50, 60, 10);
    const dirty = brushLayer.consumeViewportDirtyRegion();
    expect(dirty).toEqual({ x: 40, y: 50, width: 20, height: 20 });

    Compositor.compositeLayers(layers, ctx, 200, 200, true, dirty);
    expect(applySpy).toHaveBeenCalledTimes(0);
    expect(clearCalls).toEqual([[40, 50, 20, 20]]);
    // First drawImage should be the 9-arg dirty-rect blit from adj's cached canvas
    expect(drawCalls[0].args.slice(1)).toEqual([40, 50, 20, 20, 40, 50, 20, 20]);
  });

  it('enforces bounded LRU eviction on the adjustment cache', () => {
    const base = new Layer({ name: 'Base', width: 64, height: 64 });
    const adjustments = Array.from({ length: 6 }, (_, idx) =>
      new Layer({
        name: `Adj${idx}`,
        type: 'adjustment',
        width: 64,
        height: 64,
        adjustment: { type: 'brightness-contrast', params: { brightness: idx + 1, contrast: 0 } },
      })
    );

    const { ctx } = createMockCanvasAndCtx(64, 64);
    Compositor.compositeLayers([base, ...adjustments], ctx, 64, 64, true);

    const stats = Compositor.getAdjustmentCacheStats();
    expect(stats.entries).toBeLessThanOrEqual(4);
    expect(stats.pixels).toBe(stats.entries * 64 * 64);

    Compositor.clearAdjustmentCache();
    expect(Compositor.getAdjustmentCacheStats()).toEqual({ entries: 0, pixels: 0 });
  });

  it('normalizes fractional dirty rects without dropping right or bottom edge pixels', () => {
    const norm = Compositor.normalizeDirtyRect(
      { x: 10.6, y: 20.7, width: 5.6, height: 4.5 },
      100,
      100
    );
    // x: [10.6, 16.2] -> [10, 17] => width 7
    // y: [20.7, 25.2] -> [20, 26] => height 6
    expect(norm).toEqual({ x: 10, y: 20, width: 7, height: 6 });

    const clamped = Compositor.normalizeDirtyRect(
      { x: -5.2, y: 95.3, width: 120, height: 20 },
      100,
      100
    );
    expect(clamped).toEqual({ x: 0, y: 95, width: 100, height: 5 });
  });

  it('tracks per-frame viewportDirtyRegion separately from history dirtyRegion', () => {
    const layer = new Layer({ name: 'Paint', width: 200, height: 200 });

    layer.markStamp(20, 20, 5);
    expect(layer.dirtyRegion).toEqual({ x: 15, y: 15, width: 10, height: 10, target: 'layer' });

    // settlePixelWrites must preserve viewportDirtyRegion for the current frame
    layer.ctx.fillRect(15, 15, 10, 10);
    expect(layer.settlePixelWrites()).toBe(true);
    expect(layer.consumeViewportDirtyRegion()).toEqual({ x: 15, y: 15, width: 10, height: 10 });

    // History dirtyRegion remains intact across frames
    expect(layer.dirtyRegion).toEqual({ x: 15, y: 15, width: 10, height: 10, target: 'layer' });

    // Next dab produces a small per-frame region while history region expands to union
    layer.markStamp(150, 150, 5);
    expect(layer.consumeViewportDirtyRegion()).toEqual({ x: 145, y: 145, width: 10, height: 10 });
    expect(layer.dirtyRegion).toEqual({ x: 15, y: 15, width: 140, height: 140, target: 'layer' });

    // Direct invalidateRenderCache forces full repaint (null viewport dirty region)
    layer.markStamp(30, 30, 5);
    layer.invalidateRenderCache();
    expect(layer.consumeViewportDirtyRegion()).toBeNull();
  });

  it('culls layers strictly outside dirtyRect during partial composites', () => {
    const leftLayer = new Layer({ name: 'Left', width: 40, height: 40, x: 0, y: 0 });
    const rightLayer = new Layer({ name: 'Right', width: 40, height: 40, x: 150, y: 150 });
    const { ctx, drawCalls } = createMockCanvasAndCtx(200, 200);

    Compositor.compositeLayers([leftLayer, rightLayer], ctx, 200, 200, true, {
      x: 155,
      y: 155,
      width: 20,
      height: 20,
    });

    expect(drawCalls.length).toBe(1);
    expect(drawCalls[0].args[0]).toBe(rightLayer.canvas);
  });
});
