import { describe, it, expect, beforeEach } from 'vitest';
import { PenTool } from '../../src/core/tools/PenTool';
import { Layer } from '../../src/core/Layer';
import { useEditorStore } from '../../src/store/useEditorStore';

describe('Pen Tool & Vector Paths Engine', () => {
  let layer: Layer;

  beforeEach(() => {
    layer = new Layer({ name: 'Vector Test', width: 200, height: 200 });
    const store = useEditorStore.getState();
    store.initDocument({ width: 200, height: 200 });
  });

  it('places anchor points and pulls bezier handles', () => {
    const pen = new PenTool();
    pen.onPointerDown(20, 20, layer);
    expect(pen.anchors.length).toBe(1);
    expect(pen.anchors[0].x).toBe(20);
    expect(pen.anchors[0].y).toBe(20);

    pen.onPointerMove(40, 30, layer);
    expect(pen.anchors[0].cp2).toEqual({ x: 40, y: 30 });
    expect(pen.anchors[0].cp1).toEqual({ x: 0, y: 10 });

    pen.onPointerUp(layer);
    expect(pen.isDraggingHandle).toBe(false);

    pen.onPointerDown(100, 50, layer);
    expect(pen.anchors.length).toBe(2);
    expect(pen.closed).toBe(false);
  });

  it('closes path when clicking near initial anchor', () => {
    const pen = new PenTool();
    pen.onPointerDown(10, 10, layer);
    pen.onPointerUp(layer);

    pen.onPointerDown(100, 10, layer);
    pen.onPointerUp(layer);

    pen.onPointerDown(50, 80, layer);
    pen.onPointerUp(layer);

    // Click near (10, 10)
    pen.onPointerDown(12, 11, layer);
    expect(pen.closed).toBe(true);
  });

  it('rasterizes closed vector path to a SelectionMask', () => {
    const anchors = [
      { x: 10, y: 10 },
      { x: 100, y: 10 },
      { x: 100, y: 100 },
      { x: 10, y: 100 },
    ];
    const mask = PenTool.pathToSelection(anchors, true, 200, 200);
    expect(mask).not.toBeNull();
    expect(mask?.hasSelection()).toBe(true);
    expect(mask?.type).toBe('mask');
  });

  it('fills and strokes vector path onto target layer', () => {
    const anchors = [
      { x: 20, y: 20 },
      { x: 80, y: 20 },
      { x: 80, y: 80 },
      { x: 20, y: 80 },
    ];

    let fillCalled = false;
    let strokeCalled = false;
    layer.ctx.fill = () => { fillCalled = true; };
    layer.ctx.stroke = () => { strokeCalled = true; };

    PenTool.fillPath(anchors, true, layer, '#ff0000');
    expect(fillCalled).toBe(true);

    PenTool.strokePath(anchors, true, layer, '#00ff00', 4);
    expect(strokeCalled).toBe(true);
  });

  it('converts rectangular selection into Work Path in store', () => {
    const store = useEditorStore.getState();
    store.selectionMask.setRect(25, 25, 50, 50);

    store.makeWorkPathFromSelection();

    const state = useEditorStore.getState();
    expect(state.paths.length).toBeGreaterThan(0);
    const workPath = state.paths.find((p) => p.name === 'Work Path');
    expect(workPath).toBeDefined();
    expect(workPath?.anchors.length).toBe(4);
    expect(workPath?.closed).toBe(true);
    expect(state.rightSidebarTab).toBe('paths');
  });
});
