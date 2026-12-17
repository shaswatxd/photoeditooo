import { describe, it, expect, afterEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { setViewportElement } from '../../src/core/viewportSize';

/** A stand-in for the element the document is drawn in, with a fixed size. */
function fakeViewport(width: number, height: number): HTMLElement {
  return { getBoundingClientRect: () => ({ width, height, top: 0, left: 0, right: width, bottom: height }) } as unknown as HTMLElement;
}

function expectFitted(viewW: number, viewH: number): void {
  const st = useEditorStore.getState();
  const zoom = Math.min((viewW - 32) / st.document.width, (viewH - 32) / st.document.height, 1);
  expect(st.zoom).toBeCloseTo(zoom, 6);
  // Centred in the real view, not in a guess from the window size.
  expect(st.pan.x).toBe(Math.round((viewW - st.document.width * zoom) / 2));
  expect(st.pan.y).toBe(Math.round((viewH - st.document.height * zoom) / 2));
}

describe('Fit after a size change measures the real view', () => {
  afterEach(() => setViewportElement(null));

  it('fits a new canvas size into the view on screen', () => {
    setViewportElement(fakeViewport(1058, 783));
    useEditorStore.getState().initDocument({ name: 'Poster', width: 1600, height: 1064, fillWhite: true });
    useEditorStore.getState().resizeCanvas(2000, 1064, { x: 0, y: 0.5 });
    expectFitted(1058, 783);
  });

  it('fits again on undo, the same way View > Fit on screen does', () => {
    setViewportElement(fakeViewport(1058, 783));
    useEditorStore.getState().initDocument({ name: 'Poster', width: 1600, height: 1064, fillWhite: true });
    useEditorStore.getState().resizeCanvas(2000, 1064, { x: 0, y: 0.5 });
    useEditorStore.getState().undo();
    expect(useEditorStore.getState().document.width).toBe(1600);
    expectFitted(1058, 783);
  });

  it('follows the view when the side panels make it narrower', () => {
    setViewportElement(fakeViewport(700, 783));
    useEditorStore.getState().initDocument({ name: 'Poster', width: 1600, height: 1064, fillWhite: true });
    useEditorStore.getState().resampleDocument(800, 532);
    expectFitted(700, 783);
  });
});
