import { describe, it, expect } from 'vitest';
import { SelectionMask } from '../../src/core/SelectionMask';
import { createCanvas } from '../../src/utils/canvasHelper';

function countSelected(mask: SelectionMask, w: number, h: number): number {
  const data = mask.getMaskData(w, h);
  let count = 0;
  for (let i = 0; i < data.length; i++) {
    if (data[i] > 127) count++;
  }
  return count;
}

function boundsOf(mask: SelectionMask, w: number, h: number) {
  const data = mask.getMaskData(w, h);
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[y * w + x] > 127) {
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }
  return { minX, minY, maxX, maxY };
}

/** A 1-pixel seed mask in the centre of a square document. */
function singlePixelMask(docW: number, docH: number): SelectionMask {
  const mask = new SelectionMask();
  const cx = Math.floor(docW / 2);
  const cy = Math.floor(docH / 2);
  const cell = createCanvas(1, 1);
  mask.setMask({ x: cx, y: cy, width: 1, height: 1 }, new Uint8Array([255]), cell);
  return mask;
}

describe('Selection morphology and combine modes', () => {
  it('expands a single pixel into an exact Euclidean disk', () => {
    const mask = singlePixelMask(41, 41);
    mask.expand(3, 41, 41);

    // Integer offsets with dx^2 + dy^2 <= 9 => 29 pixels
    expect(countSelected(mask, 41, 41)).toBe(29);
    expect(mask.isInside(20, 20)).toBe(true);
    expect(mask.isInside(23, 20)).toBe(true); // 3 px to the right
    expect(mask.isInside(24, 20)).toBe(false); // 4 px away
    expect(mask.isInside(22, 22)).toBe(true); // diagonal inside radius
    expect(mask.isInside(23, 23)).toBe(false); // corner outside radius
  });

  it('contracts a single pixel away instead of leaving a phantom selection', () => {
    const mask = singlePixelMask(21, 21);
    mask.contract(1, 21, 21);
    expect(mask.hasSelection()).toBe(false);
    expect(countSelected(mask, 21, 21)).toBe(0);
  });

  it('preserves lasso topology when expanding (no bounding-box takeover)', () => {
    const docW = 120;
    const docH = 120;
    const mask = new SelectionMask();
    // Right triangle inside the document
    mask.setLasso([
      { x: 20, y: 20 },
      { x: 80, y: 20 },
      { x: 20, y: 80 },
    ]);

    const beforeArea = countSelected(mask, docW, docH);
    mask.expand(6, docW, docH);
    const afterArea = countSelected(mask, docW, docH);

    expect(afterArea).toBeGreaterThan(beforeArea);
    // The bottom-right corner of the old bounding box stays unselected
    expect(mask.isInside(85, 85)).toBe(false);
    // A point just outside the hypotenuse becomes selected, far ones do not
    expect(mask.isInside(58, 44)).toBe(true);
    expect(mask.isInside(60, 50)).toBe(false);
  });

  it('contracts an irregular selection without converting it to a rectangle', () => {
    const docW = 100;
    const docH = 100;
    const mask = new SelectionMask();
    mask.setLasso([
      { x: 20, y: 20 },
      { x: 80, y: 20 },
      { x: 80, y: 80 },
      { x: 20, y: 80 },
    ]);
    mask.contract(10, docW, docH);

    const bounds = boundsOf(mask, docW, docH);
    expect(bounds.minX).toBeGreaterThanOrEqual(29);
    expect(bounds.maxX).toBeLessThanOrEqual(71);
    // The outer rim is gone, the centre survives
    expect(mask.isInside(25, 25)).toBe(false);
    expect(mask.isInside(50, 50)).toBe(true);
  });

  it('clamps analytic rectangular expansion to the document bounds', () => {
    const mask = new SelectionMask();
    mask.setRect(2, 2, 10, 10);
    mask.expand(20, 50, 50);
    const bounds = boundsOf(mask, 50, 50);
    expect(bounds.minX).toBe(0);
    expect(bounds.minY).toBe(0);
    expect(bounds.maxX).toBe(32);
    expect(bounds.maxY).toBe(32);

    // Expanding past the document edge is clamped, never wrapped
    const edge = new SelectionMask();
    edge.setRect(40, 40, 8, 8);
    edge.expand(40, 50, 50);
    expect(boundsOf(edge, 50, 50).maxX).toBe(49);
  });

  it('builds a border band that excludes the interior', () => {
    const mask = new SelectionMask();
    mask.setRect(20, 20, 20, 20);
    mask.border(4, 60, 60);

    expect(mask.isInside(30, 30)).toBe(false); // interior cleared
    expect(mask.isInside(20, 30)).toBe(true); // on the edge
    const band = countSelected(mask, 60, 60);
    expect(band).toBeGreaterThan(0);
    expect(band).toBeLessThan(20 * 20);
  });

  it('removes single-pixel spikes when smoothing', () => {
    const docW = 30;
    const docH = 30;
    const mask = new SelectionMask();
    mask.setRect(10, 10, 8, 8);
    mask.expand(1, docW, docH); // rasterize into a mask buffer
    // Inject an isolated spike diagonal to the selection
    const data = mask.getMaskData(docW, docH);
    data[5 * docW + 5] = 255;
    data[6 * docW + 5] = 255;
    mask.syncFromMaskData(data, docW, docH);

    expect(mask.isInside(5, 5)).toBe(true);
    mask.smooth(2, docW, docH);
    expect(mask.isInside(5, 5)).toBe(false);
    expect(mask.isInside(13, 13)).toBe(true);
  });

  it('adds, subtracts and intersects selections with exact pixel accounting', () => {
    const docW = 40;
    const docH = 40;
    const base = new SelectionMask();
    base.setRect(5, 5, 20, 20);

    const draft = new SelectionMask();
    draft.setRect(15, 15, 20, 20);

    const union = new SelectionMask();
    union.setRect(5, 5, 20, 20);
    union.combine(draft, 'add', docW, docH);
    // Selection bounds are inclusive in this engine (x <= right), so a 20x20
    // marquee covers 21x21 pixels and the 10x10 overlap covers 11x11.
    expect(countSelected(union, docW, docH)).toBe(21 * 21 + 21 * 21 - 11 * 11);

    const difference = new SelectionMask();
    difference.setRect(5, 5, 20, 20);
    difference.combine(draft, 'subtract', docW, docH);
    expect(countSelected(difference, docW, docH)).toBe(21 * 21 - 11 * 11);
    expect(difference.isInside(20, 20)).toBe(false);

    const overlap = new SelectionMask();
    overlap.setRect(5, 5, 20, 20);
    overlap.combine(draft, 'intersect', docW, docH);
    expect(countSelected(overlap, docW, docH)).toBe(11 * 11);
    expect(overlap.isInside(25, 25)).toBe(true);
  });

  it('replaces cleanly in new mode and keeps the draft geometry', () => {
    const target = new SelectionMask();
    target.setRect(0, 0, 40, 40);

    const draft = new SelectionMask();
    draft.setEllipse(10, 10, 12, 12);

    target.combine(draft, 'new', 40, 40);
    expect(target.type).toBe('ellipse');
    expect(target.rect).toEqual({ x: 10, y: 10, width: 12, height: 12 });
  });

  it('ignores add/subtract when the incoming draft is empty', () => {
    const target = new SelectionMask();
    target.setRect(5, 5, 10, 10);
    const empty = new SelectionMask();

    target.combine(empty, 'subtract', 40, 40);
    expect(target.hasSelection()).toBe(true);
    expect(countSelected(target, 40, 40)).toBe(11 * 11);
  });
});
