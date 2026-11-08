import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { Layer } from '../../src/core/Layer';

describe('Before / After Split System', () => {
  beforeEach(() => {
    useEditorStore.setState({
      hasDocument: true,
      document: {
        id: 'doc_ba',
        name: 'Photo.jpg',
        width: 100,
        height: 80,
        zoom: 1,
        pan: { x: 0, y: 0 },
        activeLayerId: '',
      },
      layers: [],
      beforeAfterMode: 'off',
      beforeSnapshot: null,
      beforeAfterSplit: 0.5,
    });
  });

  it('captures beforeSnapshot matching document dimensions', () => {
    const store = useEditorStore.getState();
    const l1 = new Layer({ name: 'Base', width: 100, height: 80 });
    l1.ctx.fillStyle = '#ff0000';
    l1.ctx.fillRect(0, 0, 100, 80);

    useEditorStore.setState({ layers: [l1], activeLayerId: l1.id });
    store.captureBeforeSnapshot();

    const snapshot = useEditorStore.getState().beforeSnapshot;
    expect(snapshot).not.toBeNull();
    expect(snapshot?.width).toBe(100);
    expect(snapshot?.height).toBe(80);

    const sCtx = snapshot?.getContext('2d');
    const pixel = sCtx?.getImageData(10, 10, 1, 1).data;
    expect(pixel?.[0]).toBe(255); // Red
    expect(pixel?.[3]).toBe(255); // Full alpha
  });

  it('toggles beforeAfterMode and automatically captures baseline snapshot', () => {
    const store = useEditorStore.getState();
    const l1 = new Layer({ name: 'Base', width: 100, height: 80 });
    useEditorStore.setState({ layers: [l1], activeLayerId: l1.id });

    expect(useEditorStore.getState().beforeAfterMode).toBe('off');
    expect(useEditorStore.getState().beforeSnapshot).toBeNull();

    // Toggle on
    store.toggleBeforeAfter();
    expect(useEditorStore.getState().beforeAfterMode).toBe('split');
    expect(useEditorStore.getState().beforeSnapshot).not.toBeNull();

    // Toggle off
    store.toggleBeforeAfter();
    expect(useEditorStore.getState().beforeAfterMode).toBe('off');
  });

  it('clamps beforeAfterSplit between 0.01 and 0.99', () => {
    const store = useEditorStore.getState();

    store.setBeforeAfterSplit(0.25);
    expect(useEditorStore.getState().beforeAfterSplit).toBe(0.25);

    // Negative value should be clamped to 0.01
    store.setBeforeAfterSplit(-0.5);
    expect(useEditorStore.getState().beforeAfterSplit).toBe(0.01);

    // Greater than 1 should be clamped to 0.99
    store.setBeforeAfterSplit(1.5);
    expect(useEditorStore.getState().beforeAfterSplit).toBe(0.99);
  });

  it('preserves before snapshot when subsequent layer edits are made', () => {
    const store = useEditorStore.getState();
    const l1 = new Layer({ name: 'Photo', width: 50, height: 50 });
    const imgData = l1.ctx.getImageData(0, 0, 50, 50);
    imgData.data[0] = 100;
    imgData.data[1] = 150;
    imgData.data[2] = 200;
    imgData.data[3] = 255;
    l1.ctx.putImageData(imgData, 0, 0);

    useEditorStore.setState({
      document: {
        id: 'doc_edit',
        name: 'Edit.png',
        width: 50,
        height: 50,
        zoom: 1,
        pan: { x: 0, y: 0 },
        activeLayerId: l1.id,
      },
      layers: [l1],
      activeLayerId: l1.id,
    });

    store.captureBeforeSnapshot();
    const beforeSnap = useEditorStore.getState().beforeSnapshot;
    expect(beforeSnap).not.toBeNull();

    // Make an edit on the active layer
    const modifiedData = l1.ctx.getImageData(0, 0, 50, 50);
    modifiedData.data[0] = 222;
    modifiedData.data[1] = 11;
    modifiedData.data[2] = 33;
    l1.ctx.putImageData(modifiedData, 0, 0);

    // Verify before snapshot still has original pixels (preserved!)
    const snapPixel = beforeSnap?.getContext('2d')?.getImageData(0, 0, 1, 1).data;
    expect(snapPixel?.[0]).toBe(100);
    expect(snapPixel?.[1]).toBe(150);
    expect(snapPixel?.[2]).toBe(200);
  });

  it('resets beforeSnapshot and mode upon resetDocumentState', () => {
    const store = useEditorStore.getState();
    const l1 = new Layer({ name: 'Base', width: 50, height: 50 });
    useEditorStore.setState({ layers: [l1], activeLayerId: l1.id });

    store.toggleBeforeAfter('split');
    expect(useEditorStore.getState().beforeAfterMode).toBe('split');
    expect(useEditorStore.getState().beforeSnapshot).not.toBeNull();

    store.resetDocumentState();
    expect(useEditorStore.getState().beforeAfterMode).toBe('off');
    expect(useEditorStore.getState().beforeSnapshot).toBeNull();
    expect(useEditorStore.getState().beforeAfterSplit).toBe(0.5);
  });
});
