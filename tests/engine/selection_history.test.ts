import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

describe('Selection history in HistoryManager', () => {
  beforeEach(() => {
    useEditorStore.getState().initDocument({ name: 'sel-hist', width: 100, height: 100 });
  });

  it('undoes and redoes rectangular selection creation and clearing', () => {
    const store = useEditorStore.getState();
    expect(store.selectionMask.hasSelection()).toBe(false);

    store.selectionMask.setRect(10, 20, 30, 40);
    store.pushHistory('Rectangular Selection');

    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(true);
    expect(useEditorStore.getState().selectionMask.rect).toEqual({ x: 10, y: 20, width: 30, height: 40 });

    useEditorStore.getState().selectionMask.clear();
    useEditorStore.getState().pushHistory('Deselect');
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(false);

    // Undo Deselect -> restores rect selection
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(true);
    expect(useEditorStore.getState().selectionMask.rect).toEqual({ x: 10, y: 20, width: 30, height: 40 });

    // Undo Rectangular Selection -> restores empty initial state
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(false);

    // Redo -> restores rect selection again
    useEditorStore.getState().redo();
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(true);
    expect(useEditorStore.getState().selectionMask.rect).toEqual({ x: 10, y: 20, width: 30, height: 40 });
  });

  it('restores raster selection masks across jumpToHistory', () => {
    const store = useEditorStore.getState();
    const mask = new Uint8Array(100 * 100);
    mask[50 * 100 + 50] = 255;
    store.selectionMask.syncFromMaskData(mask, 100, 100);
    store.pushHistory('Magic Wand');

    const idxWithMask = useEditorStore.getState().historyEntries.length - 1;

    useEditorStore.getState().selectionMask.clear();
    useEditorStore.getState().pushHistory('Deselect');
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(false);

    useEditorStore.getState().jumpToHistory(idxWithMask);
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(true);
    expect(useEditorStore.getState().selectionMask.maskData?.[50 * 100 + 50]).toBe(255);
  });
});
