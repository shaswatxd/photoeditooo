import { describe, it, expect } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { TransformTool } from '../../src/core/tools/TransformTool';
import { Layer } from '../../src/core/Layer';

describe('Ruler Guides & Smart Snapping Engine', () => {
  it('should support adding, removing, and clearing guides in the editor store', () => {
    const store = useEditorStore.getState();
    store.clearGuides();
    expect(store.guides.length).toBe(0);

    store.addGuide({ type: 'h', pos: 150 });
    store.addGuide({ type: 'v', pos: 300 });

    const currentGuides = useEditorStore.getState().guides;
    expect(currentGuides.length).toBe(2);
    expect(currentGuides[0].type).toBe('h');
    expect(currentGuides[0].pos).toBe(150);
    expect(currentGuides[1].type).toBe('v');
    expect(currentGuides[1].pos).toBe(300);

    // Remove first guide
    store.removeGuide(currentGuides[0].id);
    expect(useEditorStore.getState().guides.length).toBe(1);

    // Clear all guides
    store.clearGuides();
    expect(useEditorStore.getState().guides.length).toBe(0);
  });

  it('should snap layer to canvas left boundary (0) when within threshold', () => {
    const layer = new Layer({ name: 'Test', width: 100, height: 100 });
    layer.setPosition(50, 50);

    const transformTool = new TransformTool({
      enabled: true,
      docWidth: 1000,
      docHeight: 800,
      threshold: 8,
    });

    transformTool.onPointerDown(50, 50, layer);
    // Move to 5px (which is within 8px of 0)
    transformTool.onPointerMove(5, 50, layer);
    transformTool.onPointerUp(layer);

    expect(layer.x).toBe(0); // Magnetically snapped to 0
  });

  it('should snap layer to custom vertical guide position', () => {
    const layer = new Layer({ name: 'Test', width: 100, height: 100 });
    layer.setPosition(200, 200);

    const transformTool = new TransformTool({
      enabled: true,
      docWidth: 1000,
      docHeight: 800,
      guides: [{ id: 'g1', type: 'v', pos: 350 }],
      threshold: 10,
    });

    transformTool.onPointerDown(200, 200, layer);
    // Move layer to x = 345 (within 10px of guide at 350)
    transformTool.onPointerMove(345, 200, layer);
    transformTool.onPointerUp(layer);

    expect(layer.x).toBe(350); // Magnetically snapped to guide
  });

  it('should snap layer to sibling layer and emit smart guide lines', () => {
    const layer = new Layer({ name: 'Active', width: 100, height: 100 });
    layer.setPosition(100, 100);

    const sibling = { x: 300, y: 300, width: 100, height: 100 };

    const transformTool = new TransformTool({
      enabled: true,
      docWidth: 1000,
      docHeight: 1000,
      siblingLayers: [sibling],
      threshold: 8,
    });

    transformTool.onPointerDown(100, 100, layer);
    // Move layer to x = 295 (within 8px of sibling.x = 300)
    transformTool.onPointerMove(295, 100, layer);

    expect(layer.x).toBe(300); // Snapped to sibling left edge
    expect(transformTool.activeGuides.length).toBeGreaterThan(0);
    expect(transformTool.activeGuides.some((g) => g.type === 'v' && g.pos === 300)).toBe(true);

    transformTool.onPointerUp(layer);
    expect(transformTool.activeGuides.length).toBe(0); // Cleared on release
  });
});
