import { describe, it, expect } from 'vitest';
import { HistoryManager } from '../../src/core/HistoryManager';
import { Layer } from '../../src/core/Layer';

describe('HistoryManager (Undo / Redo)', () => {
  it('should initialize empty and allow pushing states', () => {
    const history = new HistoryManager(10);
    const layer = new Layer({ name: 'Base', width: 50, height: 50 });

    history.pushState('Initial Document', [layer], layer.id);

    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(false);
    expect(history.getEntries().length).toBe(1);
    expect(history.getEntries()[0].description).toBe('Initial Document');
  });

  it('should handle undo and redo transitions', () => {
    const history = new HistoryManager(10);
    const layer1 = new Layer({ name: 'Base', width: 50, height: 50 });

    history.pushState('Initial', [layer1], layer1.id);

    const layer2 = layer1.clone('Layer 2');
    history.pushState('Add Layer 2', [layer1, layer2], layer2.id);

    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);

    // Perform Undo
    const undoneState = history.undo();
    expect(undoneState).not.toBeNull();
    expect(undoneState?.layers.length).toBe(1);
    expect(undoneState?.activeLayerId).toBe(layer1.id);
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(true);

    // Perform Redo
    const redoneState = history.redo();
    expect(redoneState).not.toBeNull();
    expect(redoneState?.layers.length).toBe(2);
    expect(redoneState?.activeLayerId).toBe(layer2.id);
    expect(history.canUndo()).toBe(true);
    expect(history.canRedo()).toBe(false);
  });

  it('should discard future redo branch when a new state is pushed after undo', () => {
    const history = new HistoryManager(10);
    const layer = new Layer({ name: 'Base', width: 50, height: 50 });

    history.pushState('Step 1', [layer], layer.id);
    history.pushState('Step 2', [layer], layer.id);
    history.pushState('Step 3', [layer], layer.id);

    history.undo(); // back to Step 2
    expect(history.getEntries().length).toBe(3);
    expect(history.canRedo()).toBe(true);

    // Push new state
    history.pushState('Step 4 New', [layer], layer.id);
    expect(history.getEntries().length).toBe(3); // Step 1, Step 2, Step 4 New
    expect(history.canRedo()).toBe(false);
    expect(history.getEntries()[2].description).toBe('Step 4 New');
  });

  it('should limit stack to max capacity (e.g. 5)', () => {
    const history = new HistoryManager(5);
    const layer = new Layer({ name: 'Base', width: 50, height: 50 });

    for (let i = 1; i <= 8; i++) {
      history.pushState(`Action ${i}`, [layer], layer.id);
    }

    expect(history.getEntries().length).toBe(5);
    expect(history.getEntries()[0].description).toBe('Action 4');
    expect(history.getEntries()[4].description).toBe('Action 8');
  });

  it('should jump to a specific history index', () => {
    const history = new HistoryManager(10);
    const layer = new Layer({ name: 'Base', width: 50, height: 50 });

    history.pushState('State 0', [layer], layer.id);
    history.pushState('State 1', [layer], layer.id);
    history.pushState('State 2', [layer], layer.id);

    const jumped = history.jumpTo(0);
    expect(jumped?.description).toBe('State 0');
    expect(history.canUndo()).toBe(false);
    expect(history.canRedo()).toBe(true);
  });
});
