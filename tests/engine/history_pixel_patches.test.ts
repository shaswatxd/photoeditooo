import { describe, it, expect, beforeEach } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { HistoryManager } from '../../src/core/HistoryManager';
import { BrushTool } from '../../src/core/tools/BrushTool';
import { EraserTool } from '../../src/core/tools/EraserTool';
import { useEditorStore } from '../../src/store/useEditorStore';
import { createCanvas } from '../../src/utils/canvasHelper';

type Rgba = [number, number, number, number];

/** Writes an exact RGBA block through real ImageData. */
function paintRect(layer: Layer, x: number, y: number, w: number, h: number, rgba: Rgba): void {
  const img = layer.ctx.createImageData(w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = rgba[0];
    img.data[i + 1] = rgba[1];
    img.data[i + 2] = rgba[2];
    img.data[i + 3] = rgba[3];
  }
  layer.ctx.putImageData(img, x, y);
  // Tools bump the version through invalidateRenderCache on every dab; the
  // history manager relies on it to tell "unchanged" from "changed".
  layer.invalidateRenderCache();
}

function readPixel(source: CanvasRenderingContext2D, x: number, y: number): number[] {
  return Array.from(source.getImageData(x, y, 1, 1).data);
}

/** Copies a canvas, standing in for the viewport's pre-stroke snapshot. */
function snapshot(source: HTMLCanvasElement): HTMLCanvasElement {
  const copy = createCanvas(source.width, source.height);
  copy.getContext('2d')!.drawImage(source, 0, 0);
  return copy;
}

/**
 * One brush step: copy the pre-stroke pixels, paint, tell the layer what was
 * touched, then push history exactly as the viewport does.
 */
function stroke(
  manager: HistoryManager,
  layer: Layer,
  x: number,
  y: number,
  w: number,
  h: number,
  rgba: Rgba,
  target: 'layer' | 'mask' = 'layer'
): void {
  const before = snapshot(target === 'mask' ? layer.maskCanvas! : layer.canvas);
  if (target === 'mask') {
    const img = layer.maskCtx!.createImageData(w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = rgba[0];
      img.data[i + 1] = rgba[1];
      img.data[i + 2] = rgba[2];
      img.data[i + 3] = rgba[3];
    }
    layer.maskCtx!.putImageData(img, x, y);
    layer.invalidateRenderCache();
  } else {
    paintRect(layer, x, y, w, h, rgba);
  }
  layer.markPixelsDirty(x, y, w, h, target);
  manager.pushState('Brush Tool', [layer], layer.id, layer.width, layer.height, {
    beforePixels: new Map([[layer.id, { canvas: before, target }]]),
  });
}

describe('History pixel patches (per-stroke rect deltas)', () => {
  let manager: HistoryManager;
  let layer: Layer;

  beforeEach(() => {
    manager = new HistoryManager({ maxEntries: 25, maxMemoryBytes: 192 * 1024 * 1024 });
    layer = new Layer({ name: 'paint', width: 128, height: 128 });
    // A document always starts with a baseline entry; the first snapshot has no
    // predecessor, so it copies the layer in full.
    manager.pushState('Open', [layer], layer.id, 128, 128);
  });

  it('stores one rectangle instead of the whole layer', () => {
    stroke(manager, layer, 10, 10, 8, 8, [255, 0, 0, 255]);

    const entry = manager.getEntries()[1];
    const patch = entry.patches?.get(layer.id);
    expect(patch).toBeDefined();
    expect({ x: patch!.x, y: patch!.y, width: patch!.width, height: patch!.height }).toEqual({
      x: 10,
      y: 10,
      width: 8,
      height: 8,
    });
    expect(patch!.target).toBe('layer');

    // 8×8 rectangle gives 8*8*4 bytes for each side, far below a 128×128 layer.
    expect(entry.estimatedBytes).toBe(8 * 8 * 4 * 2);

    // The baseline canvas plus the two rect sides, not two full layers.
    const fullLayerBytes = 128 * 128 * 4;
    expect(manager.getTotalMemoryBytes()).toBe(fullLayerBytes + 8 * 8 * 4 * 2);
  });

  it('undoes and redoes the stroke exactly', () => {
    stroke(manager, layer, 10, 10, 8, 8, [255, 0, 0, 255]);

    const undone = manager.undo()!;
    const undoneLayer = undone.layers[0];
    expect(readPixel(undoneLayer.ctx, 12, 12)).toEqual([0, 0, 0, 0]);
    expect(readPixel(undoneLayer.ctx, 40, 40)).toEqual([0, 0, 0, 0]);

    const redone = manager.redo()!;
    expect(readPixel(redone.layers[0].ctx, 12, 12)).toEqual([255, 0, 0, 255]);
    // Inside the stroke, and still transparent right next to it.
    expect(readPixel(redone.layers[0].ctx, 17, 17)).toEqual([255, 0, 0, 255]);
    expect(readPixel(redone.layers[0].ctx, 19, 19)).toEqual([0, 0, 0, 0]);
  });

  it('keeps every step exact across several strokes', () => {
    stroke(manager, layer, 0, 0, 4, 4, [255, 0, 0, 255]);
    stroke(manager, layer, 20, 20, 4, 4, [0, 255, 0, 255]);
    stroke(manager, layer, 40, 40, 4, 4, [0, 0, 255, 255]);

    // Walk all the way back: only the baseline pixels survive.
    const first = manager.jumpTo(0)!;
    expect(readPixel(first.layers[0].ctx, 1, 1)).toEqual([0, 0, 0, 0]);
    expect(readPixel(first.layers[0].ctx, 21, 21)).toEqual([0, 0, 0, 0]);
    expect(readPixel(first.layers[0].ctx, 41, 41)).toEqual([0, 0, 0, 0]);

    // …and forward again, one entry at a time.
    const second = manager.jumpTo(1)!;
    expect(readPixel(second.layers[0].ctx, 1, 1)).toEqual([255, 0, 0, 255]);
    expect(readPixel(second.layers[0].ctx, 21, 21)).toEqual([0, 0, 0, 0]);

    const third = manager.jumpTo(2)!;
    expect(readPixel(third.layers[0].ctx, 1, 1)).toEqual([255, 0, 0, 255]);
    expect(readPixel(third.layers[0].ctx, 21, 21)).toEqual([0, 255, 0, 255]);
    expect(readPixel(third.layers[0].ctx, 41, 41)).toEqual([0, 0, 0, 0]);

    const fourth = manager.jumpTo(3)!;
    expect(readPixel(fourth.layers[0].ctx, 41, 41)).toEqual([0, 0, 255, 255]);
  });

  it('stays exact when a non-paint step sits between strokes', () => {
    stroke(manager, layer, 0, 0, 4, 4, [255, 0, 0, 255]);
    // An untracked edit (filter, transform, …) copies the layer in full.
    paintRect(layer, 60, 60, 4, 4, [9, 9, 9, 255]);
    manager.pushState('Filter: Invert', [layer], layer.id, 128, 128);
    stroke(manager, layer, 20, 20, 4, 4, [0, 255, 0, 255]);

    expect(manager.getEntries()[2].patches).toBeUndefined();
    expect(manager.getEntries()[3].patches?.size).toBe(1);

    const undoLast = manager.undo()!;
    expect(readPixel(undoLast.layers[0].ctx, 21, 21)).toEqual([0, 0, 0, 0]);
    expect(readPixel(undoLast.layers[0].ctx, 61, 61)).toEqual([9, 9, 9, 255]);

    const undoFilter = manager.undo()!;
    expect(readPixel(undoFilter.layers[0].ctx, 61, 61)).toEqual([0, 0, 0, 0]);
    expect(readPixel(undoFilter.layers[0].ctx, 1, 1)).toEqual([255, 0, 0, 255]);
  });

  it('falls back to a full copy when the tool did not track its pixels', () => {
    paintRect(layer, 5, 5, 4, 4, [1, 2, 3, 255]);
    manager.pushState('Untracked', [layer], layer.id, 128, 128);

    const entry = manager.getEntries()[1];
    expect(entry.patches).toBeUndefined();
    expect(entry.estimatedBytes).toBe(128 * 128 * 4);

    const undone = manager.undo()!;
    expect(readPixel(undone.layers[0].ctx, 6, 6)).toEqual([0, 0, 0, 0]);
  });

  it('patches the mask, not the pixels, when the mask is the edit target', () => {
    layer.addMask(true);
    manager.pushState('Add Mask', [layer], layer.id, 128, 128);

    stroke(manager, layer, 8, 8, 4, 4, [0, 0, 0, 255], 'mask');

    const patch = manager.getEntries()[2].patches?.get(layer.id);
    expect(patch?.target).toBe('mask');

    const undone = manager.undo()!;
    const restored = undone.layers[0];
    expect(readPixel(restored.maskCtx!, 9, 9)).toEqual([255, 255, 255, 255]);
    expect(readPixel(restored.ctx, 9, 9)).toEqual([0, 0, 0, 0]);

    const redone = manager.redo()!;
    expect(readPixel(redone.layers[0].maskCtx!, 9, 9)).toEqual([0, 0, 0, 255]);
    // The layer pixels were never touched by the mask stroke.
    expect(readPixel(redone.layers[0].ctx, 9, 9)).toEqual([0, 0, 0, 0]);
  });

  it('keeps patches usable after the oldest entry is evicted', () => {
    const small = new HistoryManager({ maxEntries: 3, maxMemoryBytes: 192 * 1024 * 1024 });
    small.pushState('Open', [layer], layer.id, 128, 128);
    stroke(small, layer, 0, 0, 4, 4, [255, 0, 0, 255]);
    stroke(small, layer, 20, 20, 4, 4, [0, 255, 0, 255]);
    stroke(small, layer, 40, 40, 4, 4, [0, 0, 255, 255]);

    // maxEntries 3 drops the baseline; the surviving patch entry is baked into
    // a full copy so the rest of the chain still resolves.
    expect(small.getEntries().length).toBe(3);
    const current = small.jumpTo(small.getCurrentIndex())!;
    expect(readPixel(current.layers[0].ctx, 41, 41)).toEqual([0, 0, 255, 255]);
    expect(readPixel(current.layers[0].ctx, 21, 21)).toEqual([0, 255, 0, 255]);

    const oldest = small.jumpTo(0)!;
    // The first surviving entry describes the state after the first stroke only.
    expect(readPixel(oldest.layers[0].ctx, 1, 1)).toEqual([255, 0, 0, 255]);
    expect(readPixel(oldest.layers[0].ctx, 21, 21)).toEqual([0, 0, 0, 0]);
    expect(readPixel(oldest.layers[0].ctx, 41, 41)).toEqual([0, 0, 0, 0]);
  });

  it('drops the tracked region after a push so it cannot leak into the next step', () => {
    stroke(manager, layer, 10, 10, 8, 8, [255, 0, 0, 255]);
    expect(layer.dirtyRegion).toBeNull();

    // A property-only edit after the stroke must not be stored as a patch.
    layer.setOpacity(0.5);
    manager.pushState('Opacity', [layer], layer.id, 128, 128);
    expect(manager.getEntries()[2].patches).toBeUndefined();
  });
});

describe('Painting tools report their footprint', () => {
  it('a brush dab marks the dab rectangle', () => {
    const layer = new Layer({ name: 'brush', width: 64, height: 64 });
    const brush = new BrushTool({ size: 10, hardness: 1 });
    brush.onPointerDown(20, 20, layer);

    expect(layer.dirtyRegion).not.toBeNull();
    const rect = layer.dirtyRegion!;
    expect(rect.target).toBe('layer');
    expect(rect.x).toBeLessThanOrEqual(15);
    expect(rect.y).toBeLessThanOrEqual(15);
    expect(rect.x + rect.width).toBeGreaterThanOrEqual(25);
    expect(rect.y + rect.height).toBeGreaterThanOrEqual(25);
  });

  it('an eraser stroke widens the tracked region along the segment', () => {
    const layer = new Layer({ name: 'eraser', width: 64, height: 64 });
    const eraser = new EraserTool({ size: 6, hardness: 1 });
    eraser.onPointerDown(10, 10, layer);
    eraser.onPointerMove(40, 10, layer);
    // Like the brush, the last half segment is drawn on release.
    eraser.onPointerUp(layer);

    const rect = layer.dirtyRegion!;
    expect(rect.x).toBeLessThanOrEqual(8);
    expect(rect.x + rect.width).toBeGreaterThanOrEqual(42);
    // The band stays thin vertically rather than covering the canvas.
    expect(rect.height).toBeLessThan(20);
  });

  it('erasing a mask marks the mask target', () => {
    const layer = new Layer({ name: 'masked', width: 64, height: 64 });
    layer.addMask(true);
    expect(layer.editingTarget).toBe('mask');

    const eraser = new EraserTool({ size: 8, hardness: 1 });
    eraser.onPointerDown(30, 30, layer);

    expect(layer.dirtyRegion?.target).toBe('mask');
  });
});

describe('Store wiring for patched strokes', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  it('pushHistory stores a patch when the caller passes the pre-stroke canvas', () => {
    useEditorStore.getState().initDocument({ width: 32, height: 32, name: 'Doc' });
    const layer = useEditorStore.getState().layers[0];
    paintRect(layer, 2, 2, 4, 4, [10, 20, 30, 255]);
    useEditorStore.getState().pushHistory('Baseline');

    const before = snapshot(layer.canvas);
    paintRect(layer, 12, 12, 4, 4, [200, 0, 0, 255]);
    layer.markPixelsDirty(12, 12, 4, 4);
    useEditorStore.getState().pushHistory('Brush Tool', { beforeCanvas: before });

    const entries = useEditorStore.getState().historyEntries;
    const patch = entries[entries.length - 1].patches?.get(layer.id);
    expect(patch).toBeDefined();
    expect(patch!.width).toBe(4);

    useEditorStore.getState().undo();
    const undone = useEditorStore.getState().layers[0];
    // The document layer starts white, and the stroke is rolled back to that.
    expect(readPixel(undone.ctx, 13, 13)).toEqual([255, 255, 255, 255]);
    expect(readPixel(undone.ctx, 3, 3)).toEqual([10, 20, 30, 255]);

    useEditorStore.getState().redo();
    expect(readPixel(useEditorStore.getState().layers[0].ctx, 13, 13)).toEqual([200, 0, 0, 255]);
  });

  it('a push without the snapshot keeps the full-copy behaviour', () => {
    useEditorStore.getState().initDocument({ width: 32, height: 32, name: 'Doc' });
    const layer = useEditorStore.getState().layers[0];
    paintRect(layer, 2, 2, 4, 4, [1, 1, 1, 255]);
    useEditorStore.getState().pushHistory('Untracked');

    const entries = useEditorStore.getState().historyEntries;
    expect(entries[entries.length - 1].patches).toBeUndefined();
  });
});
