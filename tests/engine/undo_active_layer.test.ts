import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

const store = () => useEditorStore.getState();

/** Document with Photo (bottom), Glow and Caption (top); Caption ends up active. */
function threeLayerDoc(): { photo: string; glow: string; caption: string } {
  store().initDocument({ name: 'undo-active', width: 40, height: 30 });
  const photo = store().layers[0].id;
  const glow = store().addLayer('Glow').id;
  const caption = store().addLayer('Caption').id;
  return { photo, glow, caption };
}

describe('Undo keeps the layer the user was working on', () => {
  beforeEach(() => {
    store().initDocument({ name: 'reset', width: 10, height: 10 });
  });

  it('undo after editing a layer picked in Layers keeps that layer active', () => {
    const { photo, caption } = threeLayerDoc();
    expect(store().activeLayerId).toBe(caption);

    store().selectLayer(photo);
    store().selectionMask.setRect(2, 2, 10, 10);
    store().pushHistory('Select subject');

    store().undo();
    expect(store().activeLayerId).toBe(photo);
    expect(store().selectedLayerIds).toEqual([photo]);

    store().redo();
    expect(store().activeLayerId).toBe(photo);
  });

  it('redo returns to the layer that was active at that step', () => {
    const { photo, glow } = threeLayerDoc();
    store().selectLayer(photo);
    store().pushHistory('Edit photo');

    // Back at the earlier step, the user picks another layer and then redoes.
    store().undo();
    store().selectLayer(glow);
    store().redo();
    expect(store().activeLayerId).toBe(photo);

    // Undo again lands on the layer picked at that earlier step.
    store().undo();
    expect(store().activeLayerId).toBe(glow);
  });

  it('undoing a delete selects the layer that came back', () => {
    const { photo } = threeLayerDoc();
    store().selectLayer(photo);
    store().deleteLayer(photo);
    expect(store().layers.some((l) => l.id === photo)).toBe(false);

    store().undo();
    expect(store().layers.some((l) => l.id === photo)).toBe(true);
    expect(store().activeLayerId).toBe(photo);
  });

  it('undoing a new layer falls back to the layer active before it', () => {
    const { glow } = threeLayerDoc();
    store().selectLayer(glow);
    const added = store().addLayer('Extra').id;
    expect(store().activeLayerId).toBe(added);

    store().undo();
    expect(store().layers.some((l) => l.id === added)).toBe(false);
    expect(store().activeLayerId).toBe(glow);
  });
});
