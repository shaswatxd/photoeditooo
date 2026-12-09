import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

const entries = () => useEditorStore.getState().history.getEntries().map((e) => e.description);
const last = () => entries()[entries().length - 1];

function paintSolidLayer(layerIndex: number, r: number, g: number, b: number) {
  const layer = useEditorStore.getState().layers[layerIndex];
  const img = layer.ctx.getImageData(0, 0, layer.width, layer.height);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = r;
    img.data[i + 1] = g;
    img.data[i + 2] = b;
    img.data[i + 3] = 255;
  }
  layer.ctx.putImageData(img, 0, 0);
  layer.invalidateRenderCache();
}

describe('multi-layer selection rules', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
    useEditorStore.getState().initDocument({ width: 80, height: 60, name: 'MultiSel' });
    useEditorStore.getState().addLayer('Layer 2');
    useEditorStore.getState().addLayer('Layer 3');
    useEditorStore.getState().addLayer('Layer 4');
  });

  it('keeps activeLayerId inside selectedLayerIds and plain click resets selection', () => {
    const s = useEditorStore.getState();
    expect(s.selectedLayerIds).toEqual([s.activeLayerId]);

    const [l0, l1, l2, l3] = s.layers;
    s.selectLayer(l1.id, 'toggle');
    expect(useEditorStore.getState().selectedLayerIds).toEqual([l3.id, l1.id]);
    expect(useEditorStore.getState().activeLayerId).toBe(l1.id);

    // Plain click resets selection to [id]
    useEditorStore.getState().selectLayer(l0.id);
    expect(useEditorStore.getState().selectedLayerIds).toEqual([l0.id]);
    expect(useEditorStore.getState().activeLayerId).toBe(l0.id);
    expect(l2.id).toBeTruthy();
  });

  it('Ctrl/Cmd toggle never deselects the last layer and promotes remaining when active is deselected', () => {
    const s = useEditorStore.getState();
    const [l0, l1] = s.layers;

    s.selectLayer(l0.id, 'single');
    // Cannot deselect the last selected layer
    useEditorStore.getState().selectLayer(l0.id, 'toggle');
    expect(useEditorStore.getState().selectedLayerIds).toEqual([l0.id]);
    expect(useEditorStore.getState().activeLayerId).toBe(l0.id);

    // Add l1, then toggle l1 off -> activeLayerId falls back to l0
    useEditorStore.getState().selectLayer(l1.id, 'toggle');
    expect(useEditorStore.getState().selectedLayerIds).toEqual([l0.id, l1.id]);
    expect(useEditorStore.getState().activeLayerId).toBe(l1.id);

    useEditorStore.getState().selectLayer(l1.id, 'toggle');
    expect(useEditorStore.getState().selectedLayerIds).toEqual([l0.id]);
    expect(useEditorStore.getState().activeLayerId).toBe(l0.id);
  });

  it('Shift+click selects a contiguous range from the active layer', () => {
    const s = useEditorStore.getState();
    const [l0, l1, l2, l3] = s.layers;

    s.selectLayer(l1.id, 'single');
    useEditorStore.getState().selectLayer(l3.id, 'range');
    expect(useEditorStore.getState().selectedLayerIds).toEqual([l1.id, l2.id, l3.id]);
    expect(useEditorStore.getState().activeLayerId).toBe(l3.id);

    // Reverse range
    useEditorStore.getState().selectLayer(l0.id, 'range');
    expect(useEditorStore.getState().selectedLayerIds).toEqual([l0.id, l1.id, l2.id, l3.id]);
    expect(useEditorStore.getState().activeLayerId).toBe(l0.id);
  });

  it('prunes deleted ids from selectedLayerIds', () => {
    const s = useEditorStore.getState();
    const [l0, l1, l2] = s.layers;
    s.selectLayer(l0.id, 'single');
    useEditorStore.getState().selectLayer(l1.id, 'toggle');
    useEditorStore.getState().selectLayer(l2.id, 'toggle');

    useEditorStore.getState().deleteLayer(l1.id);
    const after = useEditorStore.getState();
    expect(after.selectedLayerIds).not.toContain(l1.id);
    expect(after.selectedLayerIds).toContain(after.activeLayerId);
  });

  it('syncs and restores selectedLayerIds across document tab switches', () => {
    const firstDocId = useEditorStore.getState().activeDocumentId!;
    const [l0, l1] = useEditorStore.getState().layers;
    useEditorStore.getState().selectLayer(l0.id, 'single');
    useEditorStore.getState().selectLayer(l1.id, 'toggle');

    useEditorStore.getState().createNewDocumentTab({ width: 50, height: 50, name: 'Tab2' });
    expect(useEditorStore.getState().selectedLayerIds).toHaveLength(1);

    useEditorStore.getState().switchDocument(firstDocId);
    expect(useEditorStore.getState().selectedLayerIds).toEqual([l0.id, l1.id]);
  });
});

describe('multi-layer bulk actions and single-step undo/redo', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
    useEditorStore.getState().initDocument({ width: 40, height: 40, name: 'Bulk' });
    useEditorStore.getState().addLayer('Layer 2');
    useEditorStore.getState().addLayer('Layer 3');
    useEditorStore.getState().addLayer('Layer 4');
  });

  it('bulk delete removes all selected layers in ONE history step and undo/redo restores them', () => {
    const [l0, l1, l2, l3] = useEditorStore.getState().layers;
    useEditorStore.getState().selectLayer(l1.id, 'single');
    useEditorStore.getState().selectLayer(l3.id, 'toggle');

    const beforeCount = entries().length;
    useEditorStore.getState().deleteSelectedLayers();

    expect(entries().length).toBe(beforeCount + 1);
    expect(last()).toBe('Delete 2 layers');
    expect(useEditorStore.getState().layers.map((l) => l.id)).toEqual([l0.id, l2.id]);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().layers.map((l) => l.id)).toEqual([l0.id, l1.id, l2.id, l3.id]);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().layers.map((l) => l.id)).toEqual([l0.id, l2.id]);
  });

  it('bulk merge keeps the bottom-most selected layer position and is one undoable step', () => {
    paintSolidLayer(1, 200, 10, 10);
    paintSolidLayer(3, 10, 40, 220);

    const [l0, l1, l2, l3] = useEditorStore.getState().layers;
    useEditorStore.getState().selectLayer(l1.id, 'single');
    useEditorStore.getState().selectLayer(l3.id, 'toggle');

    const beforeCount = entries().length;
    useEditorStore.getState().mergeSelectedLayers();

    const after = useEditorStore.getState();
    expect(entries().length).toBe(beforeCount + 1);
    expect(last()).toBe('Merge 2 layers');
    // l0 at 0, merged layer at index 1 (bottom-most selected l1's position), l2 at 2
    expect(after.layers).toHaveLength(3);
    expect(after.layers[0].id).toBe(l0.id);
    expect(after.layers[2].id).toBe(l2.id);
    expect(after.activeLayerId).toBe(after.layers[1].id);
    expect(after.selectedLayerIds).toEqual([after.layers[1].id]);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().layers.map((l) => l.id)).toEqual([l0.id, l1.id, l2.id, l3.id]);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().layers).toHaveLength(3);
  });

  it('bulk duplicate and bulk visibility toggle are each one undoable step', () => {
    const [, l1, l2] = useEditorStore.getState().layers;
    useEditorStore.getState().selectLayer(l1.id, 'single');
    useEditorStore.getState().selectLayer(l2.id, 'toggle');

    const beforeDup = entries().length;
    useEditorStore.getState().duplicateSelectedLayers();
    expect(entries().length).toBe(beforeDup + 1);
    expect(useEditorStore.getState().layers).toHaveLength(6);
    expect(useEditorStore.getState().selectedLayerIds).toHaveLength(2);

    const beforeVis = entries().length;
    useEditorStore.getState().toggleSelectedLayersVisibility(false);
    expect(entries().length).toBe(beforeVis + 1);
    const hiddenCount = useEditorStore
      .getState()
      .layers.filter((l) => useEditorStore.getState().selectedLayerIds.includes(l.id) && !l.visible).length;
    expect(hiddenCount).toBe(2);

    useEditorStore.getState().undo();
    const restoredVisible = useEditorStore
      .getState()
      .layers.filter((l) => useEditorStore.getState().selectedLayerIds.includes(l.id) && l.visible).length;
    expect(restoredVisible).toBe(2);
  });
});
