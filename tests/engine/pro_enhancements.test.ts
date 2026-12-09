import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { BrushTool } from '../../src/core/tools/BrushTool';
import { TransformTool } from '../../src/core/tools/TransformTool';
import { useEditorStore } from '../../src/store/useEditorStore';

describe('Pro Feature Enhancements & Zero-Lag Engine Extensions', () => {
  it('BrushTool supports quad and radial-6 mandala symmetry and tip presets', () => {
    const layer = new Layer({ name: 'SymmetryLayer', width: 200, height: 200 });
    const brush = new BrushTool({
      size: 10,
      color: '#ff0055',
      opacity: 1,
      hardness: 0.9,
      symmetry: 'quad',
      preset: 'splatter',
      docWidth: 200,
      docHeight: 200,
    });

    brush.onPointerDown(20, 30, layer);
    brush.onPointerMove(40, 50, layer);
    brush.onPointerUp(layer);

    const dirty = layer.dirtyRegion;
    expect(dirty).not.toBeNull();
    // Quad symmetry from (20,30) to (180,170) should span across both halves of the 200x200 layer
    expect(dirty!.width).toBeGreaterThan(120);
    expect(dirty!.height).toBeGreaterThan(100);
    layer.clearDirtyRegion();

    // Test radial-6 mandala symmetry with calligraphy preset
    brush.options.symmetry = 'radial-6';
    brush.options.preset = 'calligraphy';
    brush.onPointerDown(50, 50, layer);
    brush.onPointerMove(60, 55, layer);
    brush.onPointerUp(layer);
    expect(layer.dirtyRegion).not.toBeNull();
  });

  it('useEditorStore supports setLayerPosition, flipLayer, and rotateLayer90', () => {
    const store = useEditorStore.getState();
    store.initDocument({ name: 'TestDoc', width: 300, height: 200, fillWhite: true });

    const layer = useEditorStore.getState().addLayer('TestItem');
    expect(layer.width).toBe(300);
    expect(layer.height).toBe(200);

    useEditorStore.getState().setLayerPosition(layer.id, 25, 45, true);
    expect(layer.x).toBe(25);
    expect(layer.y).toBe(45);

    const vBefore = layer.contentVersion;
    useEditorStore.getState().flipLayer('horizontal', layer.id);
    expect(layer.contentVersion).toBeGreaterThan(vBefore);

    useEditorStore.getState().rotateLayer90(true, layer.id);
    expect(layer.width).toBe(200);
    expect(layer.height).toBe(300);
  });

  it('TransformTool emits Figma-style pixel distance measurements to sibling layers', () => {
    const active = new Layer({ name: 'Active', width: 80, height: 80 });
    active.setPosition(150, 100);

    const sibling = { x: 20, y: 100, width: 80, height: 80 };
    const tool = new TransformTool({
      enabled: true,
      docWidth: 800,
      docHeight: 600,
      siblingLayers: [sibling],
      threshold: 8,
    });

    tool.onPointerDown(150, 100, active);
    tool.onPointerMove(160, 100, active);

    const gapGuide = tool.activeGuides.find((g) => g.measureLabel === '60 px');
    expect(gapGuide).toBeDefined();
    expect(gapGuide?.measureFrom).toBe(100);
    expect(gapGuide?.measureTo).toBe(160);
  });
});
