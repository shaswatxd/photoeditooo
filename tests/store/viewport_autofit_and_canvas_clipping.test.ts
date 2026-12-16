import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { Layer } from '../../src/core/Layer';

describe('Auto-Fit on Screen & Canvas Clipping', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  it('fitToScreen automatically scales down high-resolution images to fit viewport with centered pan', () => {
    const store = useEditorStore.getState();
    const layer = new Layer({ name: 'Photo', width: 3000, height: 4000 });

    store.openDocumentSafe({
      name: 'large_photo.jpg',
      width: 3000,
      height: 4000,
      layers: [layer],
    });

    // Simulate mobile viewport: 390px x 700px
    store.fitToScreen(390, 700);

    const state = useEditorStore.getState();
    // 390 - 32 = 358. 358 / 3000 = ~0.119
    // 700 - 32 = 668. 668 / 4000 = ~0.167
    expect(state.zoom).toBeLessThan(0.15);
    expect(state.zoom).toBeGreaterThan(0.05);

    // Document is centered
    const expectedWidthOnScreen = 3000 * state.zoom;
    expect(state.pan.x).toBeCloseTo((390 - expectedWidthOnScreen) / 2, 0);
  });

  it('refits the view after a crop so the cropped image is centred', () => {
    const store = useEditorStore.getState();
    store.openDocumentSafe({
      name: 'big.jpg',
      width: 3000,
      height: 4000,
      layers: [new Layer({ name: 'Photo', width: 3000, height: 4000 })],
    });
    useEditorStore.setState({ zoom: 0.1, pan: { x: 0, y: 0 } });

    useEditorStore.getState().executeCrop({ x: 100, y: 100, width: 200, height: 200 });

    const state = useEditorStore.getState();
    expect(state.document.width).toBe(200);
    expect(state.zoom).toBe(1);
    expect(state.pan.x).toBeGreaterThan(0);
    expect(state.pan.y).toBeGreaterThan(0);
  });

  it('fitToScreen preserves 100% (1.0) zoom for small documents that already fit', () => {
    const store = useEditorStore.getState();
    const layer = new Layer({ name: 'Icon', width: 200, height: 200 });

    store.openDocumentSafe({
      name: 'small_icon.png',
      width: 200,
      height: 200,
      layers: [layer],
    });

    // Desktop viewport: 1200 x 800
    store.fitToScreen(1200, 800);

    const state = useEditorStore.getState();
    // Should be capped at 1.0 (not zoomed to 400%)
    expect(state.zoom).toBe(1.0);
    expect(state.pan.x).toBe((1200 - 200 * 1.0) / 2);
    expect(state.pan.y).toBe((800 - 200 * 1.0) / 2);
  });

  it('openDocumentSafe initializes document with calculated fit zoom rather than fixed 100%', () => {
    const store = useEditorStore.getState();
    const layer = new Layer({ name: 'Marksheet', width: 2400, height: 3200 });

    store.openDocumentSafe({
      name: 'marksheet.jpg',
      width: 2400,
      height: 3200,
      layers: [layer],
    });

    const state = useEditorStore.getState();
    // Should NOT be hardcoded 1.0 for huge image
    expect(state.zoom).toBeLessThan(1.0);
    expect(state.pan.x).toBeDefined();
    expect(state.pan.y).toBeDefined();
  });
});
