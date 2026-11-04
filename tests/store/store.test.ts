import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

describe('useEditorStore', () => {
  beforeEach(() => {
    // Reset store state
    useEditorStore.getState().initDocument({
      name: 'Test Project',
      width: 800,
      height: 600,
    });
  });

  it('should initialize with default document and background layer', () => {
    const state = useEditorStore.getState();
    expect(state.document.name).toBe('Test Project');
    expect(state.document.width).toBe(800);
    expect(state.document.height).toBe(600);
    expect(state.layers.length).toBe(1);
    expect(state.layers[0].name).toBe('Background');
    expect(state.activeLayerId).toBe(state.layers[0].id);
  });

  it('should add, select, and remove layers', () => {
    const store = useEditorStore.getState();
    store.addLayer('New Layer');

    const updated = useEditorStore.getState();
    expect(updated.layers.length).toBe(2);
    expect(updated.layers[1].name).toBe('New Layer');
    expect(updated.activeLayerId).toBe(updated.layers[1].id);

    // Duplicate layer
    store.duplicateLayer(updated.layers[1].id);
    expect(useEditorStore.getState().layers.length).toBe(3);

    // Delete layer
    store.deleteLayer(updated.layers[1].id);
    expect(useEditorStore.getState().layers.length).toBe(2);
  });

  it('should reorder layers and maintain history', () => {
    const store = useEditorStore.getState();
    store.addLayer('Layer 1');
    store.addLayer('Layer 2');

    // Currently: [Background, Layer 1, Layer 2]
    expect(useEditorStore.getState().layers[1].name).toBe('Layer 1');
    expect(useEditorStore.getState().layers[2].name).toBe('Layer 2');

    // Move Layer 2 down to index 1
    store.reorderLayers(2, 1);
    expect(useEditorStore.getState().layers[1].name).toBe('Layer 2');
    expect(useEditorStore.getState().layers[2].name).toBe('Layer 1');
  });

  it('should switch active tool and update tool options', () => {
    const store = useEditorStore.getState();
    store.setActiveTool('brush');
    expect(useEditorStore.getState().activeTool).toBe('brush');

    store.setToolOptions({ brushSize: 45, brushOpacity: 0.8 });
    expect(useEditorStore.getState().toolOptions.brushSize).toBe(45);
    expect(useEditorStore.getState().toolOptions.brushOpacity).toBe(0.8);
  });

  it('should manage foreground and background colors', () => {
    const store = useEditorStore.getState();
    store.setForegroundColor('#ff5500');
    store.setBackgroundColor('#0055ff');

    expect(useEditorStore.getState().foregroundColor).toBe('#ff5500');
    expect(useEditorStore.getState().backgroundColor).toBe('#0055ff');

    store.swapColors();
    expect(useEditorStore.getState().foregroundColor).toBe('#0055ff');
    expect(useEditorStore.getState().backgroundColor).toBe('#ff5500');
  });

  it('should handle undo and redo through store actions', () => {
    const store = useEditorStore.getState();
    store.addLayer('Action 1');
    store.addLayer('Action 2');

    expect(useEditorStore.getState().layers.length).toBe(3);

    store.undo();
    expect(useEditorStore.getState().layers.length).toBe(2);

    store.redo();
    expect(useEditorStore.getState().layers.length).toBe(3);
  });

  it('should manage document lifecycle (welcome screen, sample project, and closing)', () => {
    const store = useEditorStore.getState();

    // Close document
    store.closeDocument();
    expect(useEditorStore.getState().hasDocument).toBe(false);
    expect(useEditorStore.getState().isWelcomeScreen).toBe(true);
    expect(useEditorStore.getState().layers.length).toBe(0);
    expect(useEditorStore.getState().activeTool).toBe('move');

    // Load sample project
    store.loadSampleProject();
    expect(useEditorStore.getState().hasDocument).toBe(true);
    expect(useEditorStore.getState().isWelcomeScreen).toBe(false);
    expect(useEditorStore.getState().layers.length).toBeGreaterThanOrEqual(1);
    expect(useEditorStore.getState().activeTool).toBe('move');

    // Toggle welcome screen
    store.setWelcomeScreen(true);
    expect(useEditorStore.getState().isWelcomeScreen).toBe(true);
    store.setWelcomeScreen(false);
    expect(useEditorStore.getState().isWelcomeScreen).toBe(false);
  });
});
