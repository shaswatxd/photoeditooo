import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { HistoryManager } from '../../src/core/HistoryManager';
import { rotatedLayerOrigin } from '../../src/core/layerGeometry';

describe('document rotation geometry', () => {
  // 1200x800 document, 100x50 layer at (10, 20)
  it('one clockwise turn moves the layer into the 800x1200 frame', () => {
    expect(rotatedLayerOrigin(10, 20, 100, 50, 1200, 800, 1)).toEqual({ x: 800 - (20 + 50), y: 10 });
  });

  it('two turns equal a 180° rotation inside the same frame', () => {
    expect(rotatedLayerOrigin(10, 20, 100, 50, 1200, 800, 2)).toEqual({ x: 1200 - (10 + 100), y: 800 - (20 + 50) });
  });

  it('four turns return the layer to where it started', () => {
    expect(rotatedLayerOrigin(10, 20, 100, 50, 1200, 800, 4)).toEqual({ x: 10, y: 20 });
  });

  it('three clockwise turns equal one counter-clockwise turn', () => {
    // CCW: x' = y, y' = docW - (x + layerW)
    expect(rotatedLayerOrigin(10, 20, 100, 50, 1200, 800, 3)).toEqual({ x: 20, y: 1200 - (10 + 100) });
  });
});

describe('in-place pixel edits and history', () => {
  it('an edit that never bumps contentVersion still gets its own history pixels', () => {
    const layer = new Layer({ id: 'L', name: 'L', width: 4, height: 4 });
    const history = new HistoryManager(10);
    history.pushState('Initial', [layer], 'L');
    const versionBefore = layer.contentVersion;

    // A menu filter style edit: write pixels, do not call invalidateRenderCache().
    layer.ctx.fillStyle = '#ff0000';
    layer.ctx.fillRect(0, 0, 4, 4);
    history.pushState('Fill', [layer], 'L');

    expect(layer.contentVersion).toBeGreaterThan(versionBefore);
    const [initial, filled] = history.getEntries();
    expect(filled.layers[0].canvas).not.toBe(initial.layers[0].canvas);
  });

  it('a property-only change still shares pixels with the previous step', () => {
    const layer = new Layer({ id: 'L', name: 'L', width: 4, height: 4 });
    const history = new HistoryManager(10);
    history.pushState('Initial', [layer], 'L');
    layer.setOpacity(0.5);
    history.pushState('Opacity', [layer], 'L');
    const [initial, changed] = history.getEntries();
    expect(changed.layers[0].canvas).toBe(initial.layers[0].canvas);
  });

  it('settling twice without new writes does not bump the version again', () => {
    const layer = new Layer({ id: 'L', name: 'L', width: 4, height: 4 });
    layer.ctx.clearRect(0, 0, 1, 1);
    expect(layer.settlePixelWrites()).toBe(true);
    expect(layer.settlePixelWrites()).toBe(false);
  });

  it('a mask edit is tracked too', () => {
    const layer = new Layer({ id: 'L', name: 'L', width: 4, height: 4 });
    layer.addMask(true);
    layer.settlePixelWrites();
    layer.maskCtx!.fillRect(0, 0, 2, 2);
    expect(layer.settlePixelWrites()).toBe(true);
  });
});
