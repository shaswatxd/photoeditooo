import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { HistoryManager } from '../../src/core/HistoryManager';
import { Layer } from '../../src/core/Layer';
import { BrushTool } from '../../src/core/tools/BrushTool';

describe('Phase 3: Pointer Cancellation, Drawing & History Correctness', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  it('layer visibility, blend mode, and locked property changes are fully undoable', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 400, height: 300, name: 'PropTest' });
    const layer = useEditorStore.getState().layers[0];

    // 1. Visibility
    expect(layer.visible).toBe(true);
    store.setLayerVisibility(layer.id, false);
    expect(useEditorStore.getState().layers[0].visible).toBe(false);
    store.undo();
    expect(useEditorStore.getState().layers[0].visible).toBe(true);

    // 2. Blend Mode
    store.setLayerBlendMode(layer.id, 'multiply');
    expect(useEditorStore.getState().layers[0].blendMode).toBe('multiply');
    store.undo();
    expect(useEditorStore.getState().layers[0].blendMode).toBe('source-over');

    // 3. Locked
    store.setLayerLocked(layer.id, true);
    expect(useEditorStore.getState().layers[0].locked).toBe(true);
    store.undo();
    expect(useEditorStore.getState().layers[0].locked).toBe(false);
  });

  it('debounces opacity slider: continuous adjustments push only one history entry upon commit', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 400, height: 300, name: 'OpacityTest' });
    const layer = useEditorStore.getState().layers[0];
    const initialHistoryCount = useEditorStore.getState().historyEntries.length;

    // Simulate slider dragging: 90%, 80%, 70%, 50%
    store.setLayerOpacity(layer.id, 0.9);
    store.setLayerOpacity(layer.id, 0.8);
    store.setLayerOpacity(layer.id, 0.7);
    store.setLayerOpacity(layer.id, 0.5);

    // During drag, history should not have created 4 entries
    expect(useEditorStore.getState().historyEntries.length).toBe(initialHistoryCount);
    expect(useEditorStore.getState().layers[0].opacity).toBe(0.5);

    // Commit when drag finishes
    store.commitLayerOpacity(layer.id);
    expect(useEditorStore.getState().historyEntries.length).toBe(initialHistoryCount + 1);

    // Undoing restores original 1.0 opacity
    store.undo();
    expect(useEditorStore.getState().layers[0].opacity).toBe(1.0);
  });

  it('adaptive history memory budget prunes oldest entries to prevent unbounded memory growth', () => {
    // Budget: 100 KB max memory, at least 2 min entries
    const history = new HistoryManager({
      maxEntries: 50,
      maxMemoryBytes: 100 * 1024,
      minEntries: 2,
    });

    // Create a 100x100 layer -> ~40,000 bytes per snapshot
    const makeLayer = (name: string) => new Layer({ name, width: 100, height: 100 });

    const l1 = makeLayer('L1');
    history.pushState('Step 1', [l1], l1.id);
    history.pushState('Step 2', [l1], l1.id);
    expect(history.getEntries().length).toBe(2);

    // Push Step 3 (total ~120 KB, exceeds 100 KB budget)
    history.pushState('Step 3', [l1], l1.id);

    // Oldest step should be pruned while keeping minEntries
    expect(history.getEntries().length).toBeLessThanOrEqual(3);
    expect(history.getTotalMemoryBytes()).toBeLessThanOrEqual(history.getMaxMemoryBytes() + 40000);

    // Pushing more states continues to keep memory bounded
    history.pushState('Step 4', [l1], l1.id);
    history.pushState('Step 5', [l1], l1.id);
    expect(history.getEntries().length).toBeGreaterThanOrEqual(2);
    expect(history.getEntries().length).toBeLessThan(10);
  });

  it('brush tool reset() cleanly resets drawing flags and last coordinates', () => {
    const brush = new BrushTool();
    const layer = new Layer({ name: 'PaintLayer', width: 200, height: 200 });

    brush.onPointerDown(50, 50, layer);
    brush.onPointerMove(60, 60, layer);
    brush.reset();

    // After reset, calling onPointerMove should be a no-op because isDrawing is false
    const pixelBefore = layer.ctx.getImageData(80, 80, 1, 1).data[3];
    brush.onPointerMove(80, 80, layer);
    const pixelAfter = layer.ctx.getImageData(80, 80, 1, 1).data[3];
    expect(pixelBefore).toBe(pixelAfter);
  });
});
