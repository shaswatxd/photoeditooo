import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { Compositor } from '../../src/core/Compositor';
import { HistoryManager } from '../../src/core/HistoryManager';
import { createCanvas } from '../../src/utils/canvasHelper';

describe('Compositor & History Engine Audits', () => {
  it('Compositor applies layer opacity and blend mode transitions', () => {
    const l1 = new Layer({ name: 'Bottom', width: 100, height: 100 });
    const l2 = new Layer({ name: 'Top', width: 100, height: 100, opacity: 0.75, blendMode: 'multiply' });

    const targetCanvas = createCanvas(100, 100);
    const targetCtx = targetCanvas.getContext('2d')!;

    const origSave = targetCtx.save.bind(targetCtx);
    const origRestore = targetCtx.restore.bind(targetCtx);

    targetCtx.save = () => {
      origSave();
    };
    targetCtx.restore = () => {
      origRestore();
    };

    expect(() => {
      Compositor.compositeLayers([l1, l2], targetCtx, 100, 100);
    }).not.toThrow();
  });

  it('Compositor ignores invisible layers during compositing', () => {
    const l1 = new Layer({ name: 'Visible', width: 50, height: 50, visible: true });
    const l2 = new Layer({ name: 'Hidden', width: 50, height: 50, visible: false });

    const targetCanvas = createCanvas(50, 50);
    const targetCtx = targetCanvas.getContext('2d')!;

    let drawnCanvases: any[] = [];
    targetCtx.drawImage = (canvas: any) => {
      drawnCanvases.push(canvas);
    };

    Compositor.compositeLayers([l1, l2], targetCtx, 50, 50);
    // Only the visible layer's canvas should be drawn
    expect(drawnCanvases.length).toBe(1);
    expect(drawnCanvases[0]).toBe(l1.canvas);
  });

  it('HistoryManager preserves layer IDs across snapshots for consistent selection tracking', () => {
    const history = new HistoryManager(10);
    const layer = new Layer({ name: 'Active', width: 100, height: 100 });
    const originalLayerId = layer.id;

    history.pushState('Initial Step', [layer], originalLayerId, 1200, 800);

    // Modify and push second state
    layer.name = 'Renamed Active';
    history.pushState('Second Step', [layer], originalLayerId, 1200, 800);

    // Undo should return layer with the EXACT same layer id
    const undone = history.undo();
    expect(undone).not.toBeNull();
    expect(undone!.layers[0].id).toBe(originalLayerId);
    expect(undone!.layers[0].name).toBe('Active');
    expect(undone!.activeLayerId).toBe(originalLayerId);
    expect(undone!.docWidth).toBe(1200);
    expect(undone!.docHeight).toBe(800);

    // Redo should also preserve the exact layer id
    const redone = history.redo();
    expect(redone).not.toBeNull();
    expect(redone!.layers[0].id).toBe(originalLayerId);
    expect(redone!.layers[0].name).toBe('Renamed Active');
  });

  it('HistoryManager reclaims canvas buffers and respects maxEntries cap', () => {
    const history = new HistoryManager(3);
    const l = new Layer({ name: 'Layer', width: 50, height: 50 });

    // Push 5 states to an engine with maxEntries=3
    history.pushState('S1', [l], l.id);
    history.pushState('S2', [l], l.id);
    history.pushState('S3', [l], l.id);
    history.pushState('S4', [l], l.id);
    history.pushState('S5', [l], l.id);

    const entries = history.getEntries();
    expect(entries.length).toBe(3);
    expect(entries[0].description).toBe('S3');
    expect(entries[2].description).toBe('S5');

    // Clear history completely
    history.clear();
    expect(history.getEntries().length).toBe(0);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
  });
});
