import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { Layer } from '../../src/core/Layer';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';

describe('Phase 8 & 7: Typography Engine & Vector Paths Parity', () => {
  beforeEach(() => {
    useEditorStore.setState({
      document: { id: 'doc_1', name: 'Test Doc', activeLayerId: '', width: 800, height: 600, zoom: 1, pan: { x: 0, y: 0 } },
      hasDocument: true,
      layers: [new Layer({ name: 'Background', width: 800, height: 600 })],
      activeLayerId: '',
      paths: [],
      activePathId: null,
      modalOpen: null,
    });
    const store = useEditorStore.getState();
    useEditorStore.setState({ activeLayerId: store.layers[0].id });
  });

  it('addTextLayer creates a persistent editable text layer with textData', () => {
    const store = useEditorStore.getState();
    const id = store.addTextLayer('Hello World', 50, 100, {
      fontSize: 48,
      fontFamily: 'Arial, sans-serif',
      color: '#ff0000',
      bold: true,
    });

    const state = useEditorStore.getState();
    const layer = state.layers.find((l) => l.id === id);

    expect(layer).toBeDefined();
    expect(layer?.type).toBe('text');
    expect(layer?.textData).toBeDefined();
    expect(layer?.textData?.text).toBe('Hello World');
    expect(layer?.textData?.fontSize).toBe(48);
    expect(layer?.textData?.bold).toBe(true);
    expect(layer?.x).toBe(50);
    expect(layer?.y).toBe(100);
  });

  it('updateTextLayer modifies textData and updates rendered layer', () => {
    const store = useEditorStore.getState();
    const id = store.addTextLayer('Initial Text', 10, 10);

    store.updateTextLayer(id, {
      text: 'Updated String',
      fontSize: 64,
      italic: true,
      align: 'center',
    });

    const state = useEditorStore.getState();
    const layer = state.layers.find((l) => l.id === id);

    expect(layer?.textData?.text).toBe('Updated String');
    expect(layer?.textData?.fontSize).toBe(64);
    expect(layer?.textData?.italic).toBe(true);
    expect(layer?.textData?.align).toBe('center');
  });

  it('rasterizeLayer converts text layer to standard raster layer and clears textData', () => {
    const store = useEditorStore.getState();
    const id = store.addTextLayer('Rasterize Me', 20, 20);

    let layer = useEditorStore.getState().layers.find((l) => l.id === id);
    expect(layer?.type).toBe('text');

    store.rasterizeLayer(id);

    layer = useEditorStore.getState().layers.find((l) => l.id === id);
    expect(layer?.type).toBe('raster');
    expect(layer?.textData).toBeUndefined();
  });

  it('ProjectSerializer preserves textData and text type during roundtrip', async () => {
    const textLayer = new Layer({
      name: 'Title Text',
      width: 800,
      height: 600,
      x: 30,
      y: 40,
      type: 'text',
      textData: {
        text: 'Serialized Title',
        fontSize: 40,
        fontFamily: 'Georgia, serif',
        color: '#00ffcc',
        bold: true,
        italic: false,
        align: 'left',
      },
    });

    const json = ProjectSerializer.serialize({
      name: 'Text Project',
      width: 800,
      height: 600,
      layers: [textLayer],
    });

    const deserialized = await ProjectSerializer.deserialize(json);
    expect(deserialized.layers.length).toBe(1);
    const restored = deserialized.layers[0];

    expect(restored.type).toBe('text');
    expect(restored.textData).toBeDefined();
    expect(restored.textData?.text).toBe('Serialized Title');
    expect(restored.textData?.fontSize).toBe(40);
    expect(restored.textData?.fontFamily).toBe('Georgia, serif');
    expect(restored.textData?.color).toBe('#00ffcc');
  });

  it('makeWorkPathFromSelection generates smooth Bézier anchors for ellipse selections', () => {
    const store = useEditorStore.getState();
    store.selectionMask.setEllipse(100, 100, 200, 100);

    store.makeWorkPathFromSelection();

    const state = useEditorStore.getState();
    expect(state.paths.length).toBe(1);
    const path = state.paths[0];

    expect(path.name).toBe('Work Path');
    expect(path.closed).toBe(true);
    expect(path.anchors.length).toBe(4);

    // Verify cubic Bézier handles exist for smooth curves
    const topAnchor = path.anchors[0];
    expect(topAnchor.cp1).toBeDefined();
    expect(topAnchor.cp2).toBeDefined();
    expect(topAnchor.cp1?.x).not.toBe(topAnchor.x);
  });

  it('makeWorkPathFromSelection generates smooth anchors for lasso polygon selections', () => {
    const store = useEditorStore.getState();
    store.selectionMask.setLasso([
      { x: 50, y: 50 },
      { x: 150, y: 50 },
      { x: 200, y: 150 },
      { x: 100, y: 200 },
      { x: 50, y: 100 },
    ]);

    store.makeWorkPathFromSelection();

    const state = useEditorStore.getState();
    expect(state.paths.length).toBe(1);
    const path = state.paths[0];

    expect(path.anchors.length).toBeGreaterThanOrEqual(4);
    expect(path.anchors[0].cp1).toBeDefined();
    expect(path.anchors[0].cp2).toBeDefined();
  });
});
