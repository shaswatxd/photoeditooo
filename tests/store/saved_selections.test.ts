import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

/**
 * Saved selections are the channels model: capture the current selection as a
 * document-sized mask and recall it later. These were previously a placeholder
 * command that only printed a toast.
 */
describe('Saved selections (selection channels)', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  function seedDocumentAndSelection() {
    const store = useEditorStore.getState();
    store.initDocument({ width: 100, height: 80, name: 'Channels' });
    const state = useEditorStore.getState();
    state.selectionMask.setRect(10, 10, 20, 20);
    useEditorStore.setState({ selectionMask: state.selectionMask });
    return state.selectionMask;
  }

  it('captures the current selection as a document-sized mask', () => {
    const mask = seedDocumentAndSelection();
    const saved = useEditorStore.getState().saveSelection('Box');

    expect(saved).toBe(true);
    const selections = useEditorStore.getState().savedSelections;
    expect(selections.length).toBe(1);
    expect(selections[0].name).toBe('Box');
    expect(selections[0].width).toBe(100);
    expect(selections[0].height).toBe(80);
    expect(selections[0].mask.length).toBe(100 * 80);

    // Inside the marquee is opaque, outside is empty.
    expect(selections[0].mask[15 * 100 + 15]).toBe(255);
    expect(selections[0].mask[60 * 100 + 60]).toBe(0);
    expect(mask.hasSelection()).toBe(true);
  });

  it('restores a saved selection after the live selection is cleared', () => {
    seedDocumentAndSelection();
    useEditorStore.getState().saveSelection('Box');
    const id = useEditorStore.getState().savedSelections[0].id;

    useEditorStore.getState().selectionMask.clear();
    useEditorStore.setState({ selectionMask: useEditorStore.getState().selectionMask });
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(false);

    expect(useEditorStore.getState().loadSelection(id)).toBe(true);

    const restored = useEditorStore.getState().selectionMask;
    expect(restored.hasSelection()).toBe(true);
    expect(restored.isInside(15, 15)).toBe(true);
    expect(restored.isInside(60, 60)).toBe(false);
  });

  it('names unnamed selections sequentially', () => {
    seedDocumentAndSelection();
    useEditorStore.getState().saveSelection();
    useEditorStore.getState().saveSelection();

    expect(useEditorStore.getState().savedSelections.map((s) => s.name)).toEqual([
      'Selection 1',
      'Selection 2',
    ]);
  });

  it('refuses to save when nothing is selected', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 40, height: 40, name: 'Empty' });

    expect(useEditorStore.getState().saveSelection('Nothing')).toBe(false);
    expect(useEditorStore.getState().savedSelections.length).toBe(0);
  });

  it('refuses to load a selection captured at another document size', () => {
    seedDocumentAndSelection();
    useEditorStore.getState().saveSelection('Box');
    const id = useEditorStore.getState().savedSelections[0].id;

    const document = useEditorStore.getState().document;
    useEditorStore.setState({ document: { ...document, width: 50, height: 40 } });

    expect(useEditorStore.getState().loadSelection(id)).toBe(false);
  });

  it('deletes a saved selection and clears the list on document close', () => {
    seedDocumentAndSelection();
    useEditorStore.getState().saveSelection('Box');
    const id = useEditorStore.getState().savedSelections[0].id;

    useEditorStore.getState().deleteSavedSelection(id);
    expect(useEditorStore.getState().savedSelections.length).toBe(0);

    useEditorStore.getState().saveSelection('Again');
    expect(useEditorStore.getState().savedSelections.length).toBe(1);

    useEditorStore.getState().closeDocument();
    expect(useEditorStore.getState().savedSelections.length).toBe(0);
  });
});
