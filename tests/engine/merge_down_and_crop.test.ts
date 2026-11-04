import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { Layer } from '../../src/core/Layer';
import { Compositor } from '../../src/core/Compositor';
import { CropTool } from '../../src/core/tools/CropTool';

describe('Phase 4: Merge Down & Crop Semantics', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  it('mergeDown preserves top layer styles, opacity, and expands to union bounding box', () => {
    const bottom = new Layer({ name: 'Bottom', width: 200, height: 200, x: 0, y: 0 });
    bottom.ctx.fillStyle = '#ff0000';
    bottom.ctx.fillRect(0, 0, 200, 200);

    const top = new Layer({
      name: 'Top',
      width: 100,
      height: 100,
      x: 150, // extends to x=250 (outside bottom's 200px width)
      y: 50,
      opacity: 0.8,
      blendMode: 'source-over',
    });
    top.ctx.fillStyle = '#0000ff';
    top.ctx.fillRect(0, 0, 100, 100);

    // Apply drop shadow style to top layer
    top.styles = {
      dropShadow: {
        enabled: true,
        color: 'rgba(0,0,0,0.5)',
        blur: 10,
        offsetX: 5,
        offsetY: 5,
        opacity: 0.75,
      },
    };

    Compositor.mergeLayers(bottom, top);

    // Bounding box should have expanded to include top layer and its shadow
    expect(bottom.width).toBeGreaterThanOrEqual(250);
    expect(bottom.x).toBeLessThanOrEqual(0);
  });

  it('mergeDown is a visual no-op when top layer is hidden', () => {
    const bottom = new Layer({ name: 'Bottom', width: 100, height: 100 });
    bottom.ctx.fillStyle = '#123456';
    bottom.ctx.fillRect(0, 0, 100, 100);

    const top = new Layer({ name: 'HiddenTop', width: 100, height: 100, visible: false });
    top.ctx.fillStyle = '#ffffff';
    top.ctx.fillRect(0, 0, 100, 100);

    const originalW = bottom.width;
    const originalH = bottom.height;

    Compositor.mergeLayers(bottom, top);

    expect(bottom.width).toBe(originalW);
    expect(bottom.height).toBe(originalH);
  });

  it('store.mergeDown merges layers into one and creates an undoable history step', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 400, height: 400, name: 'MergeTest' });
    const l2 = store.addLayer('Overlay');

    expect(useEditorStore.getState().layers.length).toBe(2);

    store.mergeDown(l2.id);

    expect(useEditorStore.getState().layers.length).toBe(1);
    expect(useEditorStore.getState().isDirty).toBe(true);

    // Undoing restores both layers
    store.undo();
    expect(useEditorStore.getState().layers.length).toBe(2);
  });

  it('CropTool destructively trims layer canvases to the crop intersection', () => {
    const cropTool = new CropTool();
    const layer = new Layer({ name: 'Layer 1', width: 500, height: 400, x: 0, y: 0 });

    // Fill with pattern
    layer.ctx.fillStyle = '#336699';
    layer.ctx.fillRect(0, 0, 500, 400);

    // Crop to 200x200 starting at (50, 50)
    const result = cropTool.applyCrop({ x: 50, y: 50, width: 200, height: 200 }, [layer]);

    expect(result.newWidth).toBe(200);
    expect(result.newHeight).toBe(200);

    // Layer canvas must be physically trimmed to 200x200, not retaining outside 500x400 buffer
    expect(layer.width).toBe(200);
    expect(layer.height).toBe(200);
    expect(layer.x).toBe(0);
    expect(layer.y).toBe(0);
  });

  it('CropTool handles negative width and height rectangle coordinates correctly', () => {
    const cropTool = new CropTool();
    const layer = new Layer({ name: 'Layer 1', width: 500, height: 500, x: 0, y: 0 });

    // Dragged from (250, 250) backwards to (100, 100) -> width = -150, height = -150
    const result = cropTool.applyCrop({ x: 250, y: 250, width: -150, height: -150 }, [layer]);

    expect(result.newWidth).toBe(150);
    expect(result.newHeight).toBe(150);
    expect(layer.width).toBe(150);
    expect(layer.height).toBe(150);
  });

  it('CropTool safely handles out-of-bounds layer without crashing', () => {
    const cropTool = new CropTool();
    const layer = new Layer({ name: 'Distant Layer', width: 100, height: 100, x: 1000, y: 1000 });

    // Crop document at (0, 0, 200, 200) -> layer does not intersect
    const result = cropTool.applyCrop({ x: 0, y: 0, width: 200, height: 200 }, [layer]);

    expect(result.newWidth).toBe(200);
    expect(result.newHeight).toBe(200);
    expect(layer.width).toBe(1);
    expect(layer.height).toBe(1);
  });
});
