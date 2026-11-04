import { describe, it, expect } from 'vitest';
import { SelectionMask } from '../../src/core/SelectionMask';

describe('Selection Mask & Ray Casting Algorithm Audits', () => {
  it('correctly handles inverted/negative drag rectangular selection', () => {
    const mask = new SelectionMask();
    // Dragged from (100, 100) backwards to (20, 30) => width: -80, height: -70
    mask.setRect(100, 100, -80, -70);

    expect(mask.hasSelection()).toBe(true);
    expect(mask.rect).toEqual({ x: 20, y: 30, width: 80, height: 70 });
    expect(mask.isInside(50, 50)).toBe(true);
    expect(mask.isInside(15, 50)).toBe(false);
    expect(mask.isInside(50, 105)).toBe(false);
  });

  it('correctly tests ellipse containment using normalized coordinate space', () => {
    const mask = new SelectionMask();
    // Ellipse centered at (50, 50) with width 40 (rx = 20) and height 20 (ry = 10)
    mask.setEllipse(30, 40, 40, 20);

    expect(mask.type).toBe('ellipse');
    expect(mask.hasSelection()).toBe(true);

    // Center point should be inside
    expect(mask.isInside(50, 50)).toBe(true);

    // Points on major/minor axes endpoints:
    expect(mask.isInside(50, 40)).toBe(true); // top vertex (normY = -1 => sum = 1)
    expect(mask.isInside(50, 60)).toBe(true); // bottom vertex (normY = 1 => sum = 1)
    expect(mask.isInside(30, 50)).toBe(true); // left vertex (normX = -1 => sum = 1)
    expect(mask.isInside(70, 50)).toBe(true); // right vertex (normX = 1 => sum = 1)

    // Corner of bounding box (30, 40) is OUTSIDE the ellipse
    expect(mask.isInside(30, 40)).toBe(false);
    expect(mask.isInside(70, 60)).toBe(false);
  });

  it('performs odd-even ray casting point-in-polygon testing for lasso selections', () => {
    const mask = new SelectionMask();

    // Star/V-shaped polygon:
    // (0,0) -> (100,0) -> (100,100) -> (50,50) -> (0,100) -> (0,0)
    const points = [
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 50, y: 50 },
      { x: 0, y: 100 },
    ];

    mask.setLasso(points);
    expect(mask.type).toBe('lasso');
    expect(mask.hasSelection()).toBe(true);

    // Point in upper central region (50, 25) is clearly inside
    expect(mask.isInside(50, 25)).toBe(true);

    // Point in the indentation (50, 80) is outside the polygon
    expect(mask.isInside(50, 80)).toBe(false);

    // Points outside bounding box
    expect(mask.isInside(-10, 50)).toBe(false);
    expect(mask.isInside(150, 50)).toBe(false);
  });

  it('selectAll spans the full canvas bounds and allows clearing', () => {
    const mask = new SelectionMask();
    mask.selectAll(1920, 1080);

    expect(mask.hasSelection()).toBe(true);
    expect(mask.rect).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
    expect(mask.isInside(100, 100)).toBe(true);

    mask.clear();
    expect(mask.hasSelection()).toBe(false);
    // When no selection is active, isInside returns true by design (unmasked canvas)
    expect(mask.isInside(500, 500)).toBe(true);
  });
});
