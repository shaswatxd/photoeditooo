import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

describe('Layer Alignment & Granular Locks Engine', () => {
  beforeEach(() => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 500, height: 400 });
  });

  it('aligns layer to left, center-h, right, top, center-v, bottom', () => {
    const store = useEditorStore.getState();
    const layer = store.addLayer('Align Layer');
    layer.resize(100, 50);
    layer.setPosition(10, 10);

    store.alignLayer('left');
    expect(layer.x).toBe(0);

    store.alignLayer('center-h');
    expect(layer.x).toBe(200); // (500 - 100) / 2

    store.alignLayer('right');
    expect(layer.x).toBe(400); // 500 - 100

    store.alignLayer('top');
    expect(layer.y).toBe(0);

    store.alignLayer('center-v');
    expect(layer.y).toBe(175); // (400 - 50) / 2

    store.alignLayer('bottom');
    expect(layer.y).toBe(350); // 400 - 50
  });

  it('respects lockPosition and skips movement', () => {
    const store = useEditorStore.getState();
    const layer = store.addLayer('Locked Position');
    layer.setPosition(50, 50);
    store.setLayerLockPosition(layer.id, true);

    store.alignLayer('left');
    expect(layer.x).toBe(50); // Position unchanged because locked
  });

  it('supports granular locks: transparent, pixels, position, all', () => {
    const store = useEditorStore.getState();
    const layer = store.addLayer('Multi Lock');

    store.setLayerLockTransparent(layer.id, true);
    expect(layer.lockTransparent).toBe(true);

    store.setLayerLockPixels(layer.id, true);
    expect(layer.lockPixels).toBe(true);

    store.setLayerLockPosition(layer.id, true);
    expect(layer.lockPosition).toBe(true);

    store.setLayerLocked(layer.id, true);
    expect(layer.locked).toBe(true);

    const cloned = layer.clone();
    expect(cloned.lockTransparent).toBe(true);
    expect(cloned.lockPixels).toBe(true);
    expect(cloned.lockPosition).toBe(true);
    expect(cloned.locked).toBe(true);
  });

  it('creates gradient fill layer with selected gradient type', () => {
    const store = useEditorStore.getState();
    store.setToolOptions({ gradientType: 'reflected' });
    const initialLayers = store.layers.length;

    store.createGradientFillLayer();
    const updatedLayers = useEditorStore.getState().layers;
    expect(updatedLayers.length).toBe(initialLayers + 1);
    expect(updatedLayers[updatedLayers.length - 1].name).toBe('Gradient Fill 1');
  });
});
