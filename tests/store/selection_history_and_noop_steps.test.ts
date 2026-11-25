import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

const entries = () => useEditorStore.getState().history.getEntries().map((e) => e.description);
const last = () => entries()[entries().length - 1];
const index = () => useEditorStore.getState().history.getCurrentIndex();

describe('selection changes are undoable steps', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
    useEditorStore.getState().initDocument({ width: 200, height: 100, name: 'Sel' });
  });

  it('a committed selection records one step, and undo removes it', () => {
    const s = useEditorStore.getState();
    s.selectionMask.setRect(10, 10, 50, 40);
    s.commitSelection('Rectangular Marquee');
    expect(last()).toBe('Rectangular Marquee');

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(false);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(true);
  });

  it('deselect is one undoable step that brings the selection back', () => {
    const s = useEditorStore.getState();
    s.selectionMask.setRect(10, 10, 50, 40);
    s.commitSelection('Rectangular Marquee');
    useEditorStore.getState().deselect();

    expect(last()).toBe('Deselect');
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(false);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(true);
  });

  it('deselect without a selection records nothing', () => {
    const before = entries().length;
    useEditorStore.getState().deselect();
    expect(entries().length).toBe(before);
  });
});

describe('steps that change nothing are not recorded', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
    useEditorStore.getState().initDocument({ width: 200, height: 100, name: 'NoOp' });
  });

  it('rewriting identical pixels (a dialog preview cancelled back) adds no step', () => {
    const s = useEditorStore.getState();
    const layer = s.layers.find((l) => l.id === s.activeLayerId)!;
    const before = entries().length;
    layer.ctx.putImageData(layer.ctx.getImageData(0, 0, layer.width, layer.height), 0, 0);
    s.pushHistory('Apply Levels');
    expect(entries().length).toBe(before);
  });

  it('pushHistory with no change adds no step but still marks the document dirty', () => {
    useEditorStore.setState({ isDirty: false });
    const before = entries().length;
    useEditorStore.getState().pushHistory('Levels');
    expect(entries().length).toBe(before);
    expect(useEditorStore.getState().isDirty).toBe(true);
  });

  it('a real pixel change is still recorded', () => {
    const s = useEditorStore.getState();
    const layer = s.layers.find((l) => l.id === s.activeLayerId)!;
    // putImageData: the Node canvas mock paints fillRect white regardless of fillStyle.
    const block = layer.ctx.getImageData(0, 0, 10, 10);
    block.data.fill(0);
    layer.ctx.putImageData(block, 0, 0);
    s.pushHistory('Fill');
    expect(last()).toBe('Fill');
  });

  it('a property-only change is still recorded', () => {
    const s = useEditorStore.getState();
    const layer = s.layers.find((l) => l.id === s.activeLayerId)!;
    layer.setOpacity(0.4);
    s.pushHistory('Opacity');
    expect(last()).toBe('Opacity');
  });

  it('a no-op after undo keeps the redo step available', () => {
    const s = useEditorStore.getState();
    const layer = s.layers.find((l) => l.id === s.activeLayerId)!;
    layer.setOpacity(0.4);
    s.pushHistory('Opacity');
    useEditorStore.getState().undo();
    const atUndo = index();

    useEditorStore.getState().pushHistory('OK in untouched dialog');
    expect(index()).toBe(atUndo);
    expect(useEditorStore.getState().history.canRedo()).toBe(true);
  });
});
