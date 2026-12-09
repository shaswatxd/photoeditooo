import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import {
  WARP_PRESETS,
  applyWarpPreset,
  createWarpGrid,
  evaluateWarpSurface,
  isIdentityWarpGrid,
  warpGridBounds,
  warpGridPixels,
} from '../../src/core/transform/warpGrid';
import { applyWarpGridToLayer } from '../../src/core/transform/warpLayer';
import { useEditorStore } from '../../src/store/useEditorStore';

describe('Warp grid transform and on-canvas perspective handles', () => {
  it('evaluates an identity warp grid accurately across the surface', () => {
    const grid = createWarpGrid(120, 80, 3, 3, 10, 20);
    expect(grid.points.length).toBe(16);
    expect(isIdentityWarpGrid(grid, 120, 80, 10, 20)).toBe(true);

    const center = evaluateWarpSurface(grid, 0.5, 0.5);
    expect(center.x).toBeCloseTo(70, 3);
    expect(center.y).toBeCloseTo(60, 3);

    const br = evaluateWarpSurface(grid, 1, 1);
    expect(br.x).toBeCloseTo(130, 3);
    expect(br.y).toBeCloseTo(100, 3);
  });

  it('generates valid non-identity deformations for every warp preset', () => {
    for (const preset of WARP_PRESETS) {
      const grid = applyWarpPreset(100, 100, preset.id, 0.35, 3, 3);
      expect(grid.points.length).toBe(16);
      for (const p of grid.points) {
        expect(Number.isFinite(p.x)).toBe(true);
        expect(Number.isFinite(p.y)).toBe(true);
      }
      if (preset.id === 'none') {
        expect(isIdentityWarpGrid(grid, 100, 100)).toBe(true);
      } else {
        expect(isIdentityWarpGrid(grid, 100, 100)).toBe(false);
      }
    }
  });

  it('warps solid RGBA pixels through an identity grid with zero cracks or holes', () => {
    const w = 24;
    const h = 24;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      src[i * 4] = 200;
      src[i * 4 + 1] = 80;
      src[i * 4 + 2] = 40;
      src[i * 4 + 3] = 255;
    }

    const grid = createWarpGrid(w, h, 3, 3);
    const out = warpGridPixels(src, w, h, grid, 8);
    expect(out.width).toBe(w);
    expect(out.height).toBe(h);

    // Every pixel should be filled cleanly
    let opaqueCount = 0;
    for (let i = 0; i < out.width * out.height; i++) {
      if (out.data[i * 4 + 3] === 255) opaqueCount++;
    }
    expect(opaqueCount).toBe(w * h);
  });

  it('expands bounds and produces warped pixels for an Arc preset', () => {
    const w = 40;
    const h = 40;
    const src = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) {
      src[i * 4] = 50;
      src[i * 4 + 1] = 160;
      src[i * 4 + 2] = 240;
      src[i * 4 + 3] = 255;
    }

    const grid = applyWarpPreset(w, h, 'arc', 0.4, 3, 3);
    const bounds = warpGridBounds(grid);
    expect(bounds.height).toBeGreaterThan(h);

    const out = warpGridPixels(src, w, h, grid, 12);
    let nonZero = 0;
    for (let i = 3; i < out.data.length; i += 4) {
      if (out.data[i] > 0) nonZero++;
    }
    expect(nonZero).toBeGreaterThan(w * h * 0.7);
  });

  it('applyWarpGridToLayer warps layer canvas and mask and rejects adjustment layers', () => {
    const adj = new Layer({
      name: 'Adj',
      type: 'adjustment',
      width: 30,
      height: 30,
      adjustment: { type: 'invert', params: {} },
    });
    expect(() => applyWarpGridToLayer(adj, createWarpGrid(30, 30))).toThrow();

    const layer = new Layer({ name: 'Photo', width: 32, height: 32, x: 10, y: 15 });
    layer.addMask(true);
    const grid = applyWarpPreset(32, 32, 'bulge', 0.4, 3, 3);
    applyWarpGridToLayer(layer, grid);

    expect(layer.width).toBeGreaterThanOrEqual(32);
    expect(layer.height).toBeGreaterThanOrEqual(32);
    expect(layer.maskCanvas).not.toBeNull();
    expect(layer.maskCanvas!.width).toBe(layer.width);
    expect(layer.maskCanvas!.height).toBe(layer.height);
  });

  it('supports on-canvas perspective and warp transform modes in useEditorStore', () => {
    const store = useEditorStore.getState();
    store.createNewDocumentTab({ name: 'TransformTest', width: 120, height: 120 });

    // Start on-canvas perspective mode
    useEditorStore.getState().startTransform('layer', 'perspective');
    let ts = useEditorStore.getState().transformState;
    expect(ts.active).toBe(true);
    expect(ts.mode).toBe('perspective');
    expect(ts.quad?.length).toBe(4);

    // Switch live to warp mode
    useEditorStore.getState().setTransformMode('warp');
    ts = useEditorStore.getState().transformState;
    expect(ts.mode).toBe('warp');
    expect(ts.warpGrid?.points.length).toBe(16);

    // Apply a preset and commit
    const warped = applyWarpPreset(ts.width, ts.height, 'flag', 0.3, 3, 3, ts.x, ts.y);
    useEditorStore.getState().updateTransform({ warpGrid: warped, warpPreset: 'flag' });
    useEditorStore.getState().commitTransform();

    expect(useEditorStore.getState().transformState.active).toBe(false);
    const entries = useEditorStore.getState().historyEntries;
    const latestHistory = entries[entries.length - 1];
    expect(latestHistory?.description).toContain('Warp');
  });
});
