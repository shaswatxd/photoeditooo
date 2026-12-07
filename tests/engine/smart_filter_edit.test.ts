import { describe, it, expect, beforeEach } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { Compositor } from '../../src/core/Compositor';
import { useEditorStore } from '../../src/store/useEditorStore';
import { createCanvas } from '../../src/utils/canvasHelper';

/** Solid RGBA fill through real ImageData. */
function paintSolid(layer: Layer, r: number, g: number, b: number): void {
  const img = layer.ctx.createImageData(layer.width, layer.height);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = r;
    img.data[i + 1] = g;
    img.data[i + 2] = b;
    img.data[i + 3] = 255;
  }
  layer.ctx.putImageData(img, 0, 0);
  layer.invalidateRenderCache();
}

const compositePixel = (layer: Layer) => {
  const target = createCanvas(layer.width, layer.height);
  const ctx = target.getContext('2d')!;
  Compositor.compositeLayers([layer], ctx, layer.width, layer.height);
  return Array.from(ctx.getImageData(1, 1, 1, 1).data);
};

describe('Smart filter re-editing', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  it('replaces parameters in place and never stacks a second filter', () => {
    const layer = new Layer({ name: 'photo', width: 8, height: 8 });
    paintSolid(layer, 200, 40, 128);
    layer.addFilter({
      id: 'fx_1',
      filter: 'posterize',
      params: { posterizeLevels: 2 },
      enabled: true,
      name: 'Posterize',
    });

    const before = compositePixel(layer);
    expect(before.slice(0, 3)).toEqual([255, 0, 255]);

    layer.updateFilterParams('fx_1', { posterizeLevels: 8 });

    expect(layer.filters.length).toBe(1);
    expect(layer.filters[0]).toMatchObject({ id: 'fx_1', name: 'Posterize', enabled: true });
    expect(layer.filters[0].params.posterizeLevels).toBe(8);
    // A parameter change must invalidate the cached render.
    const after = compositePixel(layer);
    expect(after.slice(0, 3)).not.toEqual(before.slice(0, 3));
  });

  it('opens the gallery on an existing filter and returns the same entry', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 32, height: 32, name: 'Edit' });
    const layer = useEditorStore.getState().layers[0];
    paintSolid(layer, 200, 40, 128);
    store.pushHistory('Baseline');

    expect(useEditorStore.getState().addSmartFilter(layer.id, 'posterize', { posterizeLevels: 2 })).toBe(true);
    const filterId = useEditorStore.getState().layers[0].filters[0].id;

    useEditorStore.getState().editSmartFilter(layer.id, filterId);
    const opened = useEditorStore.getState();
    expect(opened.modalOpen).toBe('filter-gallery');
    expect(opened.smartFilterEdit).toEqual({ layerId: layer.id, filterId });

    // Closing the gallery drops the edit target.
    useEditorStore.getState().openModal(null);
    expect(useEditorStore.getState().smartFilterEdit).toBeNull();
  });

  it('updates through the store with one undo step', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 32, height: 32, name: 'Edit' });
    const layer = useEditorStore.getState().layers[0];
    paintSolid(layer, 200, 40, 128);
    store.pushHistory('Baseline');

    useEditorStore.getState().addSmartFilter(layer.id, 'posterize', { posterizeLevels: 2 });
    const filterId = useEditorStore.getState().layers[0].filters[0].id;

    useEditorStore.getState().updateSmartFilter(layer.id, filterId, { posterizeLevels: 8 });
    expect(useEditorStore.getState().layers[0].filters[0].params.posterizeLevels).toBe(8);
    const entries = useEditorStore.getState().historyEntries;
    expect(entries[entries.length - 1]?.description).toContain('Edit smart filter');

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().layers[0].filters[0].params.posterizeLevels).toBe(2);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().layers[0].filters[0].params.posterizeLevels).toBe(8);
  });

  it('refuses to edit a filter on a locked layer', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 32, height: 32, name: 'Locked' });
    const layer = useEditorStore.getState().layers[0];
    store.pushHistory('Baseline');
    useEditorStore.getState().addSmartFilter(layer.id, 'posterize', { posterizeLevels: 2 });
    const filterId = useEditorStore.getState().layers[0].filters[0].id;

    layer.setLocked(true);
    useEditorStore.getState().editSmartFilter(layer.id, filterId);
    expect(useEditorStore.getState().modalOpen).not.toBe('filter-gallery');

    useEditorStore.getState().updateSmartFilter(layer.id, filterId, { posterizeLevels: 8 });
    expect(useEditorStore.getState().layers[0].filters[0].params.posterizeLevels).toBe(2);
  });
});
