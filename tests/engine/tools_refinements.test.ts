import { describe, it, expect, vi } from 'vitest';
import { BrushTool } from '../../src/core/tools/BrushTool';
import { CloneStampTool } from '../../src/core/tools/CloneStampTool';
import { MagicWandTool } from '../../src/core/tools/MagicWandTool';
import { SelectionMask } from '../../src/core/SelectionMask';
import { Layer } from '../../src/core/Layer';

describe('Tools Refinements & Edge Cases Audit', () => {
  it('should interpolate soft brush dabs smoothly across fast pointer gestures', () => {
    const layer = new Layer({ name: 'Canvas', width: 200, height: 200 });
    const arcSpy = vi.spyOn(layer.ctx, 'arc');

    const brush = new BrushTool({
      size: 20,
      hardness: 0.5, // Soft brush
      color: '#ff0000',
      opacity: 1.0,
    });

    brush.onPointerDown(10, 10, layer);
    // Fast swipe from (10, 10) to (100, 10) - 90px distance
    brush.onPointerMove(100, 10, layer);
    brush.onPointerUp(layer);

    // Initial point + interpolated dabs along the 90px path
    expect(arcSpy).toHaveBeenCalled();
    expect(arcSpy.mock.calls.length).toBeGreaterThanOrEqual(10);
  });

  it('should clamp Clone Stamp source bounds without errors when sampling near edges', () => {
    const layer = new Layer({ name: 'Canvas', width: 100, height: 100 });
    layer.ctx.fillStyle = '#00ff00';
    layer.ctx.fillRect(0, 0, 100, 100);

    const cloneTool = new CloneStampTool({ size: 40 });
    // Set source right at top-left corner (0, 0)
    cloneTool.setSource(0, 0);

    cloneTool.onPointerDown(2, 2, layer);
    expect(() => {
      cloneTool.onPointerMove(10, 10, layer);
      cloneTool.onPointerUp(layer);
    }).not.toThrow();
  });

  it('should handle Magic Wand flood fill on large canvases without queue truncation', () => {
    const layer = new Layer({ name: 'Canvas', width: 200, height: 200 });
    layer.ctx.fillStyle = '#336699';
    layer.ctx.fillRect(0, 0, 200, 200);

    const wand = new MagicWandTool({ tolerance: 10, contiguous: true });
    const mask = new SelectionMask();

    const rect = wand.select(100, 100, layer, mask);
    expect(rect).not.toBeNull();
    expect(rect?.width).toBe(200);
    expect(rect?.height).toBe(200);
    expect(mask.hasSelection()).toBe(true);
  });
});
