import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { Layer } from '../../src/core/Layer';

describe('Phase 1: Document Lifecycle & Data-Loss Protection', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  it('resets selection mask and releases mask canvas when opening or creating new document', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 800, height: 600, name: 'Doc 1' });

    // Set an active selection
    store.selectionMask.setRect(10, 10, 100, 100);
    expect(store.selectionMask.hasSelection()).toBe(true);

    // Now open a new document
    store.initDocument({ width: 400, height: 300, name: 'Doc 2' });

    // Selection mask must be completely cleared and inactive
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(false);
    expect(useEditorStore.getState().selectionMask.rect).toBeNull();
  });

  it('resets free transform state and releases originalSnapshot canvas memory', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 800, height: 600, name: 'Doc 1' });

    // Start a transform
    store.startTransform();
    expect(useEditorStore.getState().transformState.active).toBe(true);
    expect(useEditorStore.getState().transformState.originalSnapshot).not.toBeNull();

    // Now switch/init new document
    store.initDocument({ width: 500, height: 500, name: 'Doc 2' });

    // Transform state must be reset
    expect(useEditorStore.getState().transformState.active).toBe(false);
    expect(useEditorStore.getState().transformState.originalSnapshot).toBeNull();
  });

  it('clears previous document guides and resets crop rect', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 800, height: 600, name: 'Doc 1' });

    store.addGuide({ type: 'h', pos: 150 });
    store.setCropRect({ x: 0, y: 0, width: 200, height: 200 });

    expect(useEditorStore.getState().guides.length).toBe(1);
    expect(useEditorStore.getState().cropRect).not.toBeNull();

    store.initDocument({ width: 400, height: 400, name: 'Doc 2' });

    expect(useEditorStore.getState().guides.length).toBe(0);
    expect(useEditorStore.getState().cropRect).toBeNull();
  });

  it('marks document dirty after changes and resets dirty on save/export', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 800, height: 600, name: 'Doc 1' });

    expect(useEditorStore.getState().isDirty).toBe(false);

    // Make an edit (push history)
    store.pushHistory('Brush stroke');
    expect(useEditorStore.getState().isDirty).toBe(true);

    // Set dirty false (as happens after save/export)
    store.setDirty(false);
    expect(useEditorStore.getState().isDirty).toBe(false);
  });

  it('triggers discard confirmation modal only when document is dirty', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 800, height: 600, name: 'Doc 1' });

    let actionExecuted = false;

    // 1. When clean, requestDiscardConfirmation executes callback immediately without modal
    store.requestDiscardConfirmation(() => {
      actionExecuted = true;
    });
    expect(actionExecuted).toBe(true);
    expect(useEditorStore.getState().discardConfirmation).toBeNull();

    // 2. When dirty, requestDiscardConfirmation opens confirmation dialog
    actionExecuted = false;
    store.pushHistory('Paint layer');
    expect(useEditorStore.getState().isDirty).toBe(true);

    store.requestDiscardConfirmation(() => {
      actionExecuted = true;
    });

    expect(actionExecuted).toBe(false);
    expect(useEditorStore.getState().discardConfirmation?.isOpen).toBe(true);

    // Confirming action invokes callback
    useEditorStore.getState().discardConfirmation?.onConfirm();
    expect(actionExecuted).toBe(true);
    expect(useEditorStore.getState().discardConfirmation).toBeNull();
  });

  it('safe document replacement via openDocumentSafe sets valid activeLayerId and syncs history', () => {
    const store = useEditorStore.getState();
    const layer1 = new Layer({ name: 'Base Layer', width: 600, height: 400 });
    const layer2 = new Layer({ name: 'Top Layer', width: 600, height: 400 });

    store.openDocumentSafe({
      name: 'Test Project',
      width: 600,
      height: 400,
      layers: [layer1, layer2],
      activeLayerId: layer2.id,
    });

    const state = useEditorStore.getState();
    expect(state.hasDocument).toBe(true);
    expect(state.document.name).toBe('Test Project');
    expect(state.document.width).toBe(600);
    expect(state.document.height).toBe(400);
    expect(state.layers.length).toBe(2);
    expect(state.activeLayerId).toBe(layer2.id);
    expect(state.isDirty).toBe(false);
    expect(state.historyEntries.length).toBe(1);
    expect(state.historyEntries[0].description).toBe('Open Test Project');
  });
});
