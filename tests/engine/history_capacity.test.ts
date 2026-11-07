import { describe, it, expect } from 'vitest';
import { HistoryManager } from '../../src/core/HistoryManager';
import { Layer } from '../../src/core/Layer';

function makeLayer() {
  return new Layer({ name: 'Base', width: 8, height: 8 });
}

describe('History capacity (Settings → Undo steps)', () => {
  it('trims the oldest snapshots and keeps the current position valid', () => {
    const manager = new HistoryManager(10);
    const layer = makeLayer();

    for (let i = 0; i < 8; i++) {
      manager.pushState(`step-${i}`, [layer], layer.id);
    }
    expect(manager.getEntries().length).toBe(8);
    expect(manager.getCurrentIndex()).toBe(7);

    manager.setMaxEntries(3);

    expect(manager.getEntries().length).toBe(3);
    expect(manager.getCurrentIndex()).toBe(2);
    expect(manager.getEntries().map((entry) => entry.description)).toEqual([
      'step-5',
      'step-6',
      'step-7',
    ]);

    const undone = manager.undo();
    expect(undone?.description).toBe('step-6');
    expect(manager.getCurrentIndex()).toBe(1);
  });

  it('releases memory accounting when entries with distinct pixels are trimmed', () => {
    const manager = new HistoryManager(20);
    const layer = makeLayer();
    for (let i = 0; i < 6; i++) {
      // Every edit bumps contentVersion, so each snapshot owns its own pixels.
      layer.invalidateRenderCache();
      manager.pushState(`s${i}`, [layer], layer.id);
    }

    const before = manager.getTotalMemoryBytes();
    manager.setMaxEntries(2);
    const after = manager.getTotalMemoryBytes();

    expect(after).toBeLessThan(before);
    expect(after).toBeGreaterThan(0);
  });

  it('shares pixel buffers when only layer properties change', () => {
    const manager = new HistoryManager(20);
    const layer = makeLayer();

    manager.pushState('open', [layer], layer.id);
    layer.setOpacity(0.5);
    manager.pushState('opacity', [layer], layer.id);
    layer.setVisible(false);
    manager.pushState('hide', [layer], layer.id);

    const entries = manager.getEntries();
    expect(entries.length).toBe(3);
    // Property edits reuse the previous snapshot's canvas instead of copying it.
    expect(entries[1].layers[0].canvas).toBe(entries[0].layers[0].canvas);
    expect(entries[2].layers[0].canvas).toBe(entries[0].layers[0].canvas);
    expect(entries[2].layers[0].visible).toBe(false);
    expect(manager.getTotalMemoryBytes()).toBe(8 * 8 * 4);
  });

  it('can raise the depth again without corrupting the stack', () => {
    const manager = new HistoryManager(4);
    const layer = makeLayer();
    for (let i = 0; i < 3; i++) manager.pushState(`s${i}`, [layer], layer.id);

    manager.setMaxEntries(2);
    manager.setMaxEntries(50);

    expect(manager.getMaxEntries()).toBe(50);
    expect(manager.getEntries().length).toBe(2);
    expect(manager.canUndo()).toBe(true);
  });

  it('never drops below one entry', () => {
    const manager = new HistoryManager(5);
    const layer = makeLayer();
    manager.pushState('only', [layer], layer.id);

    manager.setMaxEntries(0);

    expect(manager.getEntries().length).toBe(1);
    expect(manager.getMaxEntries()).toBe(1);
    expect(manager.canUndo()).toBe(false);
  });
});
