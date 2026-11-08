import { describe, it, expect } from 'vitest';
import { SelectionMask } from '../../src/core/SelectionMask';
import { useEditorStore } from '../../src/store/useEditorStore';

describe('Photopea Selection Operations & Context Menu Parity', () => {
  it('should expand and contract selection bounds correctly', () => {
    const mask = new SelectionMask();
    mask.setRect(50, 50, 100, 100);

    mask.expand(10, 500, 500);
    expect(mask.rect).toEqual({ x: 40, y: 40, width: 120, height: 120 });

    mask.contract(15);
    expect(mask.rect).toEqual({ x: 55, y: 55, width: 90, height: 90 });
  });

  it('should invert selection mask accurately', () => {
    const mask = new SelectionMask();
    mask.setRect(0, 0, 50, 50);

    // Invert inside 100x100 document
    mask.invert(100, 100);
    expect(mask.type).toBe('mask');
    expect(mask.hasSelection()).toBe(true);

    // (25, 25) was originally inside, now it should be inverted (outside)
    expect(mask.isInside(25, 25)).toBe(false);
    // (75, 75) was originally outside, now it should be inside
    expect(mask.isInside(75, 75)).toBe(true);
  });

  it('should execute layerViaCopy creating new layer with only selected pixels', () => {
    const store = useEditorStore.getState();
    store.initDocument({ name: 'TestDoc', width: 200, height: 200 });

    const layer = store.addLayer('Base');
    store.selectLayer(layer.id);

    // Paint entire layer green
    layer.ctx.fillStyle = '#00ff00';
    layer.ctx.fillRect(0, 0, 200, 200);

    // Select region 20, 20 to 60, 60
    store.selectionMask.setRect(20, 20, 40, 40);

    store.layerViaCopy();

    const state = useEditorStore.getState();
    const newLayers = state.layers;
    expect(newLayers.length).toBeGreaterThan(1);
    const copiedLayer = newLayers[newLayers.length - 1];
    expect(copiedLayer.name).toContain('copy');
    // Tight bounding box to eliminate memory bloat & lag
    expect(copiedLayer.width).toBe(40);
    expect(copiedLayer.height).toBe(40);
    expect(copiedLayer.x).toBe(20);
    expect(copiedLayer.y).toBe(20);
    // Selection should be deselected so user can immediately transform/move cleanly
    expect(state.selectionMask.hasSelection()).toBe(false);
  });

  it('should execute layerViaCut erasing selected pixels from source layer', () => {
    const store = useEditorStore.getState();
    store.initDocument({ name: 'CutDoc', width: 100, height: 100 });

    const layer = store.addLayer('CutSource');
    store.selectLayer(layer.id);

    layer.ctx.fillStyle = '#ff0000';
    layer.ctx.fillRect(0, 0, 100, 100);

    store.selectionMask.setRect(10, 10, 30, 30);
    store.layerViaCut();

    const state = useEditorStore.getState();
    const cutLayer = state.layers.find((l) => l.name.includes('cut'));
    expect(cutLayer).toBeDefined();
    expect(cutLayer?.width).toBe(30);
    expect(cutLayer?.height).toBe(30);
    expect(cutLayer?.x).toBe(10);
    expect(cutLayer?.y).toBe(10);
    expect(state.selectionMask.hasSelection()).toBe(false);
  });

  it('should fill and stroke active selection', () => {
    const store = useEditorStore.getState();
    store.initDocument({ name: 'FillStrokeDoc', width: 100, height: 100 });

    const layer = store.addLayer('Paint');
    store.selectLayer(layer.id);

    store.selectionMask.setRect(10, 10, 40, 40);
    store.fillSelection('#123456');
    store.strokeSelection('#ffffff', 2);

    expect(store.historyEntries.length).toBeGreaterThan(0);
  });

  it('should generate a border selection band around selection boundaries', () => {
    const mask = new SelectionMask();
    mask.setRect(20, 20, 40, 40);

    mask.border(4, 100, 100);
    expect(mask.type).toBe('mask');
    expect(mask.hasSelection()).toBe(true);

    // Points deep inside (e.g. 40, 40) should be outside the border band
    expect(mask.isInside(40, 40)).toBe(false);
    // Points far outside (e.g. 5, 5) should be outside the border band
    expect(mask.isInside(5, 5)).toBe(false);
    // Boundary pixels (e.g. near 20, 30 or 60, 30) should be inside the border band
    expect(mask.isInside(20, 30)).toBe(true);
  });

  it('should feather selection mask values smoothly', () => {
    const mask = new SelectionMask();
    mask.setRect(20, 20, 40, 40);

    mask.feather(3, 100, 100);
    expect(mask.type).toBe('mask');
    expect(mask.hasSelection()).toBe(true);
    expect(mask.maskData).toBeDefined();
    // Center point (40, 40) should remain inside
    expect(mask.isInside(40, 40)).toBe(true);
  });

  it('should smooth selection mask removing jagged spikes', () => {
    const mask = new SelectionMask();
    mask.setRect(20, 20, 40, 40);

    mask.smooth(2, 100, 100);
    expect(mask.type).toBe('mask');
    expect(mask.hasSelection()).toBe(true);
    expect(mask.isInside(40, 40)).toBe(true);
  });

  it('should toggle Quick Mask Mode (Q), transferring between selection and mask canvas', () => {
    const store = useEditorStore.getState();
    store.initDocument({ name: 'QMDoc', width: 100, height: 100 });
    expect(store.quickMaskMode).toBe(false);

    // Set selection
    store.selectionMask.setRect(10, 10, 30, 30);
    expect(store.selectionMask.hasSelection()).toBe(true);

    // Enter Quick Mask Mode
    store.toggleQuickMask();
    const qmState = useEditorStore.getState();
    expect(qmState.quickMaskMode).toBe(true);
    expect(qmState.quickMaskCanvas).toBeDefined();

    // Exit Quick Mask Mode
    store.toggleQuickMask();
    const finalState = useEditorStore.getState();
    expect(finalState.quickMaskMode).toBe(false);
    expect(finalState.quickMaskCanvas).toBeNull();
    expect(finalState.selectionMask.hasSelection()).toBe(true);
  });

  it('should support color-range modal in editor store', () => {
    const store = useEditorStore.getState();
    store.openModal('color-range');
    expect(useEditorStore.getState().modalOpen).toBe('color-range');
    store.openModal(null);
    expect(useEditorStore.getState().modalOpen).toBeNull();
  });

  it('should trigger prompt modal for Modify selection operations and apply correctly', () => {
    const store = useEditorStore.getState();
    store.initDocument({ name: 'ModifyTest', width: 300, height: 300 });
    store.selectionMask.setRect(50, 50, 100, 100);

    // Test prompt modal open and confirm for Expand
    store.openPromptModal({
      title: 'Expand Selection',
      label: 'Expand by (pixels):',
      defaultValue: '5',
      confirmText: 'Expand',
      onConfirm: (val) => {
        const px = Math.max(1, Math.min(100, parseInt(val, 10) || 5));
        const cur = useEditorStore.getState();
        cur.selectionMask.expand(px, cur.document.width, cur.document.height);
        useEditorStore.setState({ selectionMask: cur.selectionMask });
        cur.pushHistory(`Expand Selection (${px}px)`);
      },
    });

    const modalState = useEditorStore.getState().promptModal;
    expect(modalState).toBeDefined();
    expect(modalState?.isOpen).toBe(true);
    expect(modalState?.title).toBe('Expand Selection');

    // Confirm expand by 10px
    modalState?.onConfirm('10');
    store.closePromptModal();

    const afterExpand = useEditorStore.getState();
    expect(afterExpand.promptModal).toBeNull();
    expect(afterExpand.selectionMask.rect).toEqual({ x: 40, y: 40, width: 120, height: 120 });
    expect(afterExpand.historyEntries.some((h) => h.description.includes('Expand Selection (10px)'))).toBe(true);
  });
});
