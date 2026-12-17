import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

function openWidePicture(): void {
  useEditorStore.getState().initDocument({ name: 'Wide', width: 200, height: 100, fillWhite: true });
}

describe('resizing the canvas to a social media size', () => {
  beforeEach(openWidePicture);

  it('"Fill, crop edges" scales the picture to cover the canvas, centred', () => {
    useEditorStore.getState().fitDocumentToSize(100, 100, 'fill', 'Resize canvas to Square');
    const st = useEditorStore.getState();
    expect(st.document.width).toBe(100);
    expect(st.document.height).toBe(100);
    const layer = st.layers[0];
    expect(layer.width).toBe(200);
    expect(layer.height).toBe(100);
    expect(layer.x).toBe(-50);
    expect(layer.y).toBe(0);
    // The picture's middle lands on the canvas's middle.
    expect(layer.x + layer.width / 2).toBe(50);
  });

  it('"Show all, add borders" scales the picture to fit inside, centred', () => {
    useEditorStore.getState().fitDocumentToSize(100, 100, 'fit', 'Resize canvas to Square');
    const layer = useEditorStore.getState().layers[0];
    expect(layer.width).toBe(100);
    expect(layer.height).toBe(50);
    expect(layer.x).toBe(0);
    expect(layer.y).toBe(25);
  });

  it('can be undone in one step', () => {
    useEditorStore.getState().fitDocumentToSize(100, 100, 'fill', 'Resize canvas to Square');
    useEditorStore.getState().undo();
    const st = useEditorStore.getState();
    expect(st.document.width).toBe(200);
    expect(st.document.height).toBe(100);
    expect(st.layers[0].width).toBe(200);
    expect(st.layers[0].x).toBe(0);
  });

  it('fits the view again when undo or redo changes the canvas size', () => {
    const store = useEditorStore.getState();
    store.fitToScreen();
    const wideFit = { zoom: useEditorStore.getState().zoom, pan: useEditorStore.getState().pan };

    store.fitDocumentToSize(1000, 1500, 'fill', 'Resize canvas to Pinterest pin');
    const tallFit = { zoom: useEditorStore.getState().zoom, pan: useEditorStore.getState().pan };
    expect(tallFit.zoom).not.toBe(wideFit.zoom);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().zoom).toBe(wideFit.zoom);
    expect(useEditorStore.getState().pan).toEqual(wideFit.pan);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().zoom).toBe(tallFit.zoom);
    expect(useEditorStore.getState().pan).toEqual(tallFit.pan);

    useEditorStore.getState().jumpToHistory(0);
    expect(useEditorStore.getState().zoom).toBe(wideFit.zoom);
  });

  it('keeps the view as it is when undo leaves the canvas size alone', () => {
    const store = useEditorStore.getState();
    store.addLayer('Notes');
    const steps = useEditorStore.getState().historyEntries.length;
    expect(steps).toBeGreaterThan(1);
    useEditorStore.getState().setZoom(0.37);
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().layers.some((l) => l.name === 'Notes')).toBe(false);
    expect(useEditorStore.getState().zoom).toBe(0.37);
  });
});
