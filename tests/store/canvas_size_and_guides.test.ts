import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

function openPicture(): void {
  useEditorStore.getState().initDocument({ name: 'Wide', width: 200, height: 100, fillWhite: true });
}

const guidePositions = () => useEditorStore.getState().guides.map((g) => `${g.type}${g.pos}`);

describe('Canvas size', () => {
  beforeEach(openPicture);

  it('adds space around the picture from the centre without stretching it', () => {
    const store = useEditorStore.getState();
    store.addLayer('Badge');
    const badge = useEditorStore.getState().layers.find((l) => l.name === 'Badge')!;
    badge.resize(20, 20);
    badge.x = 10;
    badge.y = 10;

    useEditorStore.getState().resizeCanvas(300, 150, { x: 0.5, y: 0.5 });
    const st = useEditorStore.getState();
    expect(st.document.width).toBe(300);
    expect(st.document.height).toBe(150);
    // The background still covers the canvas; the badge keeps its size and moves with the picture.
    const background = st.layers[0];
    expect([background.x, background.y, background.width, background.height]).toEqual([0, 0, 300, 150]);
    const moved = st.layers.find((l) => l.name === 'Badge')!;
    expect([moved.x, moved.y, moved.width, moved.height]).toEqual([60, 35, 20, 20]);
  });

  it('keeps guides on the picture, drops cut-off ones, and clears the selection', () => {
    const store = useEditorStore.getState();
    store.addGuide({ type: 'v', pos: 50 });
    store.addGuide({ type: 'v', pos: 150 });
    store.addGuide({ type: 'h', pos: 40 });
    store.selectionMask.setRect(10, 10, 30, 30);

    useEditorStore.getState().resizeCanvas(100, 100, { x: 0, y: 0 });
    expect(guidePositions()).toEqual(['v50', 'h40']);
    expect(useEditorStore.getState().selectionMask.hasSelection()).toBe(false);
  });

  it('undoes in one step, guides included', () => {
    useEditorStore.getState().addGuide({ type: 'v', pos: 100 });
    useEditorStore.getState().resizeCanvas(400, 100, { x: 1, y: 0.5 });
    expect(guidePositions()).toEqual(['v300']);

    useEditorStore.getState().undo();
    const st = useEditorStore.getState();
    expect(st.document.width).toBe(200);
    expect(st.layers[0].width).toBe(200);
    expect(guidePositions()).toEqual(['v100']);

    useEditorStore.getState().redo();
    expect(useEditorStore.getState().document.width).toBe(400);
    expect(guidePositions()).toEqual(['v300']);
  });

  it('does nothing when the size stays the same', () => {
    const steps = useEditorStore.getState().historyEntries.length;
    useEditorStore.getState().resizeCanvas(200, 100, { x: 0.5, y: 0.5 });
    expect(useEditorStore.getState().historyEntries.length).toBe(steps);
  });
});

describe('crop', () => {
  beforeEach(openPicture);

  it('moves guides with the picture and clears a selection that no longer lines up', () => {
    const store = useEditorStore.getState();
    store.addGuide({ type: 'v', pos: 150 });
    store.addGuide({ type: 'v', pos: 20 });
    store.selectionMask.setRect(120, 10, 40, 40);

    useEditorStore.getState().executeCrop({ x: 100, y: 0, width: 100, height: 100 });
    const st = useEditorStore.getState();
    expect(st.document.width).toBe(100);
    expect(guidePositions()).toEqual(['v50']);
    expect(st.selectionMask.hasSelection()).toBe(false);

    useEditorStore.getState().undo();
    expect(guidePositions()).toEqual(['v150', 'v20']);
  });
});

describe('guides after undoing a size change', () => {
  beforeEach(openPicture);

  it('Image size: undo puts scaled guides back', () => {
    useEditorStore.getState().addGuide({ type: 'v', pos: 100 });
    useEditorStore.getState().resampleDocument(400, 200);
    expect(guidePositions()).toEqual(['v200']);
    useEditorStore.getState().undo();
    expect(guidePositions()).toEqual(['v100']);
  });

  it('keeps a guide added after the resize when undoing something else', () => {
    useEditorStore.getState().resampleDocument(400, 200);
    useEditorStore.getState().addGuide({ type: 'h', pos: 30 });
    useEditorStore.getState().addLayer('Notes');
    useEditorStore.getState().undo();
    expect(guidePositions()).toEqual(['h30']);
  });
});
