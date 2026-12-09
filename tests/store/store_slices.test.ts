import { describe, it, expect } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { DEFAULT_DOCUMENT, DEFAULT_TOOL_OPTIONS, DEFAULT_TRANSFORM_STATE } from '../../src/store/slices/defaults';

describe('Editor store slice boundaries and defaults', () => {
  it('exports deterministic default document, tool options, and transform state', () => {
    expect(DEFAULT_DOCUMENT.width).toBe(1280);
    expect(DEFAULT_DOCUMENT.height).toBe(720);
    expect(DEFAULT_TOOL_OPTIONS.brushSize).toBeGreaterThan(0);
    expect(DEFAULT_TRANSFORM_STATE.active).toBe(false);
  });

  it('handles View/UI modal and context menu slice actions without mutating document state', () => {
    const store = useEditorStore.getState();
    const docIdBefore = store.document.id;

    store.openPromptModal({
      title: 'Rename',
      label: 'Layer name',
      defaultValue: 'Layer 1',
      onConfirm: () => {},
    });
    expect(useEditorStore.getState().promptModal?.isOpen).toBe(true);

    useEditorStore.getState().closePromptModal();
    expect(useEditorStore.getState().promptModal).toBeNull();

    useEditorStore.getState().openContextMenu({
      x: 100,
      y: 200,
      items: [{ label: 'Duplicate', onClick: () => {} }],
    });
    expect(useEditorStore.getState().contextMenu?.x).toBe(100);

    useEditorStore.getState().closeContextMenu();
    expect(useEditorStore.getState().contextMenu).toBeNull();
    expect(useEditorStore.getState().document.id).toBe(docIdBefore);
  });

  it('handles Tool and Color actions cleanly while keeping selectors stable', () => {
    const store = useEditorStore.getState();
    store.setActiveTool('brush');
    store.setToolOptions({ brushSize: 42 });
    store.setForegroundColor('#112233');
    store.setBackgroundColor('#445566');
    store.swapColors();

    const next = useEditorStore.getState();
    expect(next.activeTool).toBe('brush');
    expect(next.toolOptions.brushSize).toBe(42);
    expect(next.foregroundColor).toBe('#445566');
    expect(next.backgroundColor).toBe('#112233');
  });
});
