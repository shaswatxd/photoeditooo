import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { createCanvas } from '../../src/utils/canvasHelper';

describe('Smart Objects (lossless non-destructive transforms)', () => {
  beforeEach(() => {
    useEditorStore.getState().initDocument({ width: 100, height: 80, name: 'SO Test', fillWhite: false });
  });

  it('converts a raster layer to a smart object, preserves source on clone, and rasterizes cleanly', () => {
    const store = useEditorStore.getState();
    const layer = store.layers[0];
    layer.ctx.fillStyle = '#ff0000';
    layer.ctx.fillRect(0, 0, 100, 80);

    store.convertToSmartObject(layer.id);
    expect(layer.type).toBe('smart-object');
    expect(layer.smartSourceCanvas).not.toBeNull();
    expect(layer.smartSourceCanvas?.width).toBe(100);
    expect(layer.smartSourceCanvas?.height).toBe(80);

    const copy = layer.clone();
    expect(copy.type).toBe('smart-object');
    expect(copy.smartSourceCanvas).not.toBeNull();
    expect(copy.smartSourceCanvas).not.toBe(layer.smartSourceCanvas);

    store.rasterizeLayer(layer.id);
    expect(layer.type).toBe('raster');
    expect(layer.smartSourceCanvas).toBeNull();
  });

  it('keeps smartSourceCanvas immutable across multiple Free Transform scale commits', () => {
    const store = useEditorStore.getState();
    const layer = store.layers[0];
    store.convertToSmartObject(layer.id);
    const originalSource = layer.smartSourceCanvas!;

    // Shrink to 25x20
    store.startTransform('layer');
    store.updateTransform({ scaleX: 0.25, scaleY: 0.25 });
    store.commitTransform();
    expect(layer.width).toBe(25);
    expect(layer.height).toBe(20);
    expect(layer.smartSourceCanvas).toBe(originalSource);
    expect(layer.smartSourceCanvas?.width).toBe(100);

    // Scale back up to 100x80 (from original 100x80 smartSourceCanvas)
    store.startTransform('layer');
    store.updateTransform({ scaleX: 4, scaleY: 4 });
    store.commitTransform();
    expect(layer.width).toBe(100);
    expect(layer.height).toBe(80);
    expect(layer.smartSourceCanvas).toBe(originalSource);
    expect(layer.smartSourceCanvas?.width).toBe(100);
    expect(layer.smartSourceCanvas?.height).toBe(80);
  });

  it('ignores convertToSmartObject for group and adjustment layers', () => {
    const store = useEditorStore.getState();
    const group = store.createLayerGroup('Group');
    store.convertToSmartObject(group.id);
    expect(group.type).toBe('group');

    const adj = store.addAdjustmentLayer('invert');
    store.convertToSmartObject(adj.id);
    expect(adj.type).toBe('adjustment');
  });

  it('resets a resized Smart Object to its original size and replaces contents cleanly', () => {
    const store = useEditorStore.getState();
    const layer = store.layers[0];
    store.convertToSmartObject(layer.id);

    store.startTransform('layer');
    store.updateTransform({ scaleX: 0.5, scaleY: 0.5 });
    store.commitTransform();
    expect(layer.width).toBe(50);
    expect(layer.height).toBe(40);

    store.resetSmartObjectSize(layer.id);
    expect(layer.width).toBe(100);
    expect(layer.height).toBe(80);

    const replacement = createCanvas(200, 120);
    const rCtx = replacement.getContext('2d');
    if (rCtx) {
      rCtx.fillStyle = '#00ff00';
      rCtx.fillRect(0, 0, 200, 120);
    }

    expect(layer.replaceSmartObjectContents(replacement)).toBe(true);
    expect(layer.smartSourceCanvas?.width).toBe(200);
    expect(layer.smartSourceCanvas?.height).toBe(120);
    expect(layer.width).toBe(100);
    expect(layer.height).toBe(80);
  });
});

describe('Alpha Channels (savedSelections backing)', () => {
  beforeEach(() => {
    useEditorStore.getState().initDocument({ width: 64, height: 64, name: 'Alpha Test' });
  });

  it('saves, loads, and deletes an alpha channel cleanly', () => {
    const store = useEditorStore.getState();
    store.selectionMask.setRect(8, 12, 20, 16);
    useEditorStore.setState({ selectionMask: store.selectionMask });

    expect(store.saveSelection('Subject Alpha')).toBe(true);
    const saved = useEditorStore.getState().savedSelections;
    expect(saved).toHaveLength(1);
    expect(saved[0].name).toBe('Subject Alpha');

    store.deselect();
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(false);

    expect(useEditorStore.getState().loadSelection(saved[0].id)).toBe(true);
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(true);

    useEditorStore.getState().deleteSavedSelection(saved[0].id);
    expect(useEditorStore.getState().savedSelections).toHaveLength(0);
  });
});
