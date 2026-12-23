import { describe, expect, it } from 'vitest';
import { cropRatio, dragCropBox, drawCropBox, fullCropBox, hitTestCropBox, reshapeCropBox } from '../../src/core/cropBox';
import { SelectionMask } from '../../src/core/SelectionMask';

const bounds = { width: 400, height: 300 };
const box = { x: 100, y: 100, width: 200, height: 100 };

describe('crop box', () => {
  it('finds corners, whole edges and the middle', () => {
    expect(hitTestCropBox(box, { x: 102, y: 98 }, 8)).toBe('nw');
    expect(hitTestCropBox(box, { x: 250, y: 203 }, 8)).toBe('s');
    expect(hitTestCropBox(box, { x: 200, y: 150 }, 8)).toBe('move');
    expect(hitTestCropBox(box, { x: 80, y: 150 }, 8)).toBeNull();
    // A finger-sized grab area still leaves room to move a small box.
    expect(hitTestCropBox({ x: 0, y: 0, width: 20, height: 20 }, { x: 10, y: 10 }, 40)).toBe('move');
  });

  it('resizes from a corner or an edge and stays on the picture', () => {
    expect(dragCropBox(box, 'nw', -20, 30, null, bounds)).toEqual({ x: 80, y: 130, width: 220, height: 70 });
    expect(dragCropBox(box, 'e', 999, 50, null, bounds)).toEqual({ x: 100, y: 100, width: 300, height: 100 });
    expect(dragCropBox(box, 'move', 999, -999, null, bounds)).toEqual({ x: 200, y: 0, width: 200, height: 100 });
    // Dragged past the other side, it stops instead of flipping.
    expect(dragCropBox(box, 'w', 999, 0, null, bounds)).toEqual({ x: 296, y: 100, width: 4, height: 100 });
  });

  it('keeps a fixed ratio from every handle, even against the edge of the picture', () => {
    const start = { x: 100, y: 100, width: 100, height: 100 };
    for (const handle of ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'] as const) {
      for (const [dx, dy] of [[-30, 17], [500, 500], [-500, -500], [12, -40]]) {
        const next = dragCropBox(start, handle, dx, dy, 1, bounds);
        expect(Math.abs(next.width - next.height)).toBeLessThanOrEqual(1);
        expect(next.x).toBeGreaterThanOrEqual(0);
        expect(next.y).toBeGreaterThanOrEqual(0);
        expect(next.x + next.width).toBeLessThanOrEqual(400);
        expect(next.y + next.height).toBeLessThanOrEqual(300);
      }
    }
    // The corner opposite the one dragged does not move.
    const grown = dragCropBox(start, 'nw', -50, -10, 1, bounds);
    expect([grown.x + grown.width, grown.y + grown.height]).toEqual([200, 200]);
  });

  it('draws in any direction and reshapes to a new ratio', () => {
    expect(drawCropBox({ x: 300, y: 250 }, { x: 200, y: 200 }, null, bounds)).toEqual({ x: 200, y: 200, width: 100, height: 50 });
    expect(drawCropBox({ x: 300, y: 250 }, { x: 900, y: 900 }, 1, bounds)).toEqual({ x: 300, y: 250, width: 50, height: 50 });
    expect(reshapeCropBox(fullCropBox(bounds), 1, bounds)).toEqual({ x: 50, y: 0, width: 300, height: 300 });
    expect(cropRatio('original', bounds)).toBeCloseTo(4 / 3);
    expect(cropRatio('9:16', bounds)).toBeCloseTo(9 / 16);
    expect(cropRatio('free', bounds)).toBeNull();
  });
});

describe('moving a selection', () => {
  it('moves shapes and pixel masks by whole pixels without changing them', () => {
    const rect = new SelectionMask();
    rect.setRect(10, 10, 20, 20);
    rect.moveBy(5.4, -3, 100, 100);
    expect(rect.rect).toEqual({ x: 15, y: 7, width: 20, height: 20 });

    const data = new Uint8Array(100 * 100);
    for (const [x, y] of [[20, 20], [21, 20], [20, 21], [25, 28]]) data[y * 100 + x] = 255;
    const mask = new SelectionMask();
    mask.syncFromMaskData(data, 100, 100);
    mask.moveBy(7, -4, 100, 100);
    const moved = mask.getMaskData(100, 100);
    expect(moved.reduce((n, v) => n + (v ? 1 : 0), 0)).toBe(4);
    for (const [x, y] of [[27, 16], [28, 16], [27, 17], [32, 24]]) expect(moved[y * 100 + x]).toBe(255);
  });

  it('never leaves the document completely', () => {
    const rect = new SelectionMask();
    rect.setRect(10, 10, 20, 20);
    rect.moveBy(900, 900, 100, 100);
    expect(rect.rect).toEqual({ x: 99, y: 99, width: 20, height: 20 });
  });
});
