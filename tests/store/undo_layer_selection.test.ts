import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

describe('layer selection after undo', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
    useEditorStore.getState().initDocument({ width: 60, height: 40, name: 'UndoSel' });
    useEditorStore.getState().addLayer('Layer 2');
    useEditorStore.getState().addLayer('Layer 3');
  });

  it('selects only the restored layer when undo moves to another layer', () => {
    const [bottom, , top] = useEditorStore.getState().layers;
    expect(useEditorStore.getState().activeLayerId).toBe(top.id);

    // The step is recorded on the top layer; the bottom layer is picked after it,
    // so undo goes back to a step where the top layer was the active one.
    useEditorStore.getState().pushHistory('Edit top layer');
    useEditorStore.getState().selectLayer(bottom.id);
    useEditorStore.getState().undo();

    const s = useEditorStore.getState();
    expect(s.activeLayerId).toBe(top.id);
    expect(s.selectedLayerIds).toEqual([top.id]);
  });

  it('keeps the layer picked before an edit when that edit is undone', () => {
    const [bottom] = useEditorStore.getState().layers;
    useEditorStore.getState().selectLayer(bottom.id);
    useEditorStore.getState().pushHistory('Edit bottom layer');
    useEditorStore.getState().undo();

    const s = useEditorStore.getState();
    expect(s.activeLayerId).toBe(bottom.id);
    expect(s.selectedLayerIds).toEqual([bottom.id]);
  });

  it('keeps a multi-layer pick when the restored layer is part of it', () => {
    const [bottom, , top] = useEditorStore.getState().layers;
    useEditorStore.getState().selectLayer(bottom.id, 'toggle');
    expect(useEditorStore.getState().selectedLayerIds).toEqual([top.id, bottom.id]);

    useEditorStore.getState().pushHistory('Edit both layers');
    useEditorStore.getState().undo();

    expect(useEditorStore.getState().selectedLayerIds).toEqual([top.id, bottom.id]);
  });

  it('applies the same rule on redo', () => {
    const [bottom, , top] = useEditorStore.getState().layers;
    useEditorStore.getState().selectLayer(bottom.id);
    useEditorStore.getState().pushHistory('Edit bottom layer');
    useEditorStore.getState().undo();
    useEditorStore.getState().redo();

    const s = useEditorStore.getState();
    expect(s.activeLayerId).toBe(bottom.id);
    expect(s.selectedLayerIds).toEqual([bottom.id]);
    expect(top.id).not.toBe(bottom.id);
  });
});
