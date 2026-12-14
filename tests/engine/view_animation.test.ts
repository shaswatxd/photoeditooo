import { beforeEach, describe, expect, it } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { wheelZoomFactor, zoomViewAt, zoomViewBy, MAX_VIEW_ZOOM } from '../../src/components/viewport/viewAnimation';

// No window in these tests: the helper applies the final view at once.
describe('view zoom', () => {
  beforeEach(() => useEditorStore.setState({ zoom: 0.5, pan: { x: 100, y: 50 } }));

  it('keeps the document point under the anchor in place', () => {
    const anchor = { x: 400, y: 300 };
    const before = useEditorStore.getState();
    const doc = { x: (anchor.x - before.pan.x) / before.zoom, y: (anchor.y - before.pan.y) / before.zoom };
    zoomViewAt(2, anchor);
    const after = useEditorStore.getState();
    expect(after.zoom).toBe(2);
    expect(after.pan.x + doc.x * after.zoom).toBeCloseTo(anchor.x);
    expect(after.pan.y + doc.y * after.zoom).toBeCloseTo(anchor.y);
    expect(after.document.zoom).toBe(2);
  });

  it('stays within the zoom limits', () => {
    zoomViewAt(1000, { x: 0, y: 0 });
    expect(useEditorStore.getState().zoom).toBe(MAX_VIEW_ZOOM);
    zoomViewBy(0.0001);
    expect(useEditorStore.getState().zoom).toBeGreaterThan(0);
  });

  it('zooms by wheel distance, matching the old mouse step', () => {
    expect(wheelZoomFactor(120)).toBeCloseTo(0.855, 2);
    expect(wheelZoomFactor(-120)).toBeCloseTo(1 / 0.855, 2);
    // A trackpad's small deltas give small steps instead of a full click each.
    expect(wheelZoomFactor(4)).toBeGreaterThan(0.99);
    expect(wheelZoomFactor(3, 1)).toBeCloseTo(wheelZoomFactor(48), 5);
  });
});
