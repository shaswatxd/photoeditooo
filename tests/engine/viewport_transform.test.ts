import { describe, it, expect } from 'vitest';
import {
  clampZoom,
  computeFitZoom,
  docToScreen,
  screenToDoc,
  zoomAroundPoint,
  MIN_ZOOM,
  MAX_ZOOM,
} from '../../src/components/viewport/viewportTransform';

describe('viewportTransform pure geometry', () => {
  it('clamps zoom to valid bounds and handles non-finite input', () => {
    expect(clampZoom(0.001)).toBe(MIN_ZOOM);
    expect(clampZoom(100)).toBe(MAX_ZOOM);
    expect(clampZoom(2.5)).toBe(2.5);
    expect(clampZoom(Number.NaN)).toBe(1);
  });

  it('round-trips screenToDoc and docToScreen accurately', () => {
    const camera = { zoom: 1.5, panX: 40, panY: -25 };
    const docPt = screenToDoc(520, 310, 1000, 700, 800, 600, camera);
    const back = docToScreen(docPt.x, docPt.y, 1000, 700, 800, 600, camera);
    expect(back.x).toBeCloseTo(520, 6);
    expect(back.y).toBeCloseTo(310, 6);
  });

  it('computes fit zoom without exceeding 100% for small documents', () => {
    expect(computeFitZoom(1200, 800, 400, 300)).toBe(1);
    const largeFit = computeFitZoom(1000, 600, 2000, 1000, 50);
    expect(largeFit).toBeCloseTo(900 / 2000, 6);
  });

  it('preserves the document point under the focal cursor when zooming', () => {
    const start = { zoom: 1, panX: 0, panY: 0 };
    const focalX = 650;
    const focalY = 420;
    const beforeDoc = screenToDoc(focalX, focalY, 1000, 800, 500, 400, start);
    const next = zoomAroundPoint(start, 2.5, focalX, focalY, 1000, 800);
    const afterDoc = screenToDoc(focalX, focalY, 1000, 800, 500, 400, next);
    expect(afterDoc.x).toBeCloseTo(beforeDoc.x, 5);
    expect(afterDoc.y).toBeCloseTo(beforeDoc.y, 5);
  });
});
