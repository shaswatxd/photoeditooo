import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { Convolution } from '../../src/core/filters/Convolution';

describe('Photopea & Photoshop Parity Feature Suite', () => {
  beforeEach(() => {
    useEditorStore.getState().initDocument({
      name: 'ParityTest',
      width: 100,
      height: 100,
      fillWhite: true,
    });
  });

  it('resampleDocument scales document dimensions and layers proportionally', () => {
    const store = useEditorStore.getState();
    expect(store.document.width).toBe(100);
    expect(store.document.height).toBe(100);
    expect(store.layers[0].width).toBe(100);

    store.resampleDocument(200, 150);

    const updated = useEditorStore.getState();
    expect(updated.document.width).toBe(200);
    expect(updated.document.height).toBe(150);
    expect(updated.layers[0].width).toBe(200);
    expect(updated.layers[0].height).toBe(150);
  });

  it('trimDocument crops transparent canvas borders', () => {
    // Initialize blank transparent document
    useEditorStore.getState().initDocument({
      name: 'TrimTest',
      width: 100,
      height: 100,
      fillWhite: false,
    });

    const store = useEditorStore.getState();
    const layer = store.layers[0];
    layer.clear();

    // Draw opaque 20x20 rect in the middle: x=40..59, y=30..49
    layer.ctx.fillStyle = '#ff0000';
    layer.ctx.fillRect(40, 30, 20, 20);

    store.trimDocument('transparent');

    const updated = useEditorStore.getState();
    // Trimmed width should be 20, height should be 20
    expect(updated.document.width).toBe(20);
    expect(updated.document.height).toBe(20);
  });

  it('layer arrange moves layers forward, backward, to front, and to back', () => {
    const store = useEditorStore.getState();
    const l1 = store.layers[0];
    const l2 = store.addLayer('Layer 2');
    const l3 = store.addLayer('Layer 3');

    // Current order: [l1, l2, l3]
    expect(useEditorStore.getState().layers.map((l) => l.id)).toEqual([l1.id, l2.id, l3.id]);

    // Send l3 backward (to index 1)
    store.sendBackward(l3.id);
    expect(useEditorStore.getState().layers.map((l) => l.id)).toEqual([l1.id, l3.id, l2.id]);

    // Send l3 to back (to index 0)
    store.sendToBack(l3.id);
    expect(useEditorStore.getState().layers.map((l) => l.id)).toEqual([l3.id, l1.id, l2.id]);

    // Bring l3 forward (to index 1)
    store.bringForward(l3.id);
    expect(useEditorStore.getState().layers.map((l) => l.id)).toEqual([l1.id, l3.id, l2.id]);

    // Bring l1 to front (to index 2)
    store.bringToFront(l1.id);
    expect(useEditorStore.getState().layers.map((l) => l.id)).toEqual([l3.id, l2.id, l1.id]);
  });

  it('mergeVisibleLayers composites all visible layers into a single layer', () => {
    const store = useEditorStore.getState();
    store.addLayer('Layer 2');
    const l3 = store.addLayer('Layer 3');
    l3.visible = false; // l3 is hidden

    expect(useEditorStore.getState().layers.length).toBe(3);

    store.mergeVisibleLayers();

    const afterMerge = useEditorStore.getState();
    // 2 visible layers merged into 1 + 1 hidden layer = 2 layers total
    expect(afterMerge.layers.length).toBe(2);
    expect(afterMerge.layers.some((l) => l.name === 'Merged Layers')).toBe(true);
    expect(afterMerge.layers.some((l) => l.id === l3.id && !l.visible)).toBe(true);
  });

  it('flattenImage collapses all layers into one opaque background layer', () => {
    const store = useEditorStore.getState();
    store.addLayer('Layer 2');
    store.addLayer('Layer 3');
    expect(useEditorStore.getState().layers.length).toBe(3);

    store.flattenImage();

    const flattened = useEditorStore.getState();
    expect(flattened.layers.length).toBe(1);
    expect(flattened.layers[0].name).toBe('Background');
  });

  it('copy and paste layer styles transfers styles across layers', () => {
    const store = useEditorStore.getState();
    const l1 = store.layers[0];
    store.setLayerStyles(l1.id, {
      dropShadow: {
        enabled: true,
        color: '#000000',
        blur: 10,
        offsetX: 5,
        offsetY: 5,
        opacity: 0.8,
      },
      stroke: {
        enabled: true,
        size: 3,
        color: '#ff00ff',
        opacity: 1,
      },
    });

    const l2 = store.addLayer('Target Layer');
    expect(l2.styles?.stroke).toBeUndefined();

    // Copy styles from l1
    store.copyLayerStyles(l1.id);
    expect(useEditorStore.getState().copiedLayerStyles?.stroke?.color).toBe('#ff00ff');

    // Paste styles to l2
    store.pasteLayerStyles(l2.id);
    const updatedL2 = useEditorStore.getState().layers.find((l) => l.id === l2.id);
    expect(updatedL2?.styles?.stroke?.enabled).toBe(true);
    expect(updatedL2?.styles?.stroke?.color).toBe('#ff00ff');
    expect(updatedL2?.styles?.dropShadow?.blur).toBe(10);

    // Clear styles
    store.clearLayerStyles(l2.id);
    const clearedL2 = useEditorStore.getState().layers.find((l) => l.id === l2.id);
    expect(clearedL2?.styles?.stroke).toBeUndefined();
  });

  it('Convolution filters (Motion Blur, Ripple, Twirl, Halftone, Clouds) execute without throwing', () => {
    const w = 30;
    const h = 30;
    const data = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < data.length; i += 4) {
      data[i] = 50;
      data[i + 1] = 150;
      data[i + 2] = 200;
      data[i + 3] = 255;
    }
    const imgData = { width: w, height: h, data } as ImageData;

    expect(() => Convolution.applyMotionBlur(imgData, 45, 8)).not.toThrow();
    expect(() => Convolution.applyRipple(imgData, 4, 15)).not.toThrow();
    expect(() => Convolution.applyTwirl(imgData, 45)).not.toThrow();
    expect(() => Convolution.applyHalftone(imgData, 6)).not.toThrow();
    expect(() => Convolution.applyClouds(imgData)).not.toThrow();

    // Verify clouds produced procedural data
    let hasNonZero = false;
    for (let i = 0; i < imgData.data.length; i += 4) {
      if (imgData.data[i] > 0) hasNonZero = true;
    }
    expect(hasNonZero).toBe(true);
  });
});
