import { describe, it, expect, beforeEach } from 'vitest';
import { SelectionMask } from '../../src/core/SelectionMask';
import { maskOutline, maskRuns, maskTightBounds, remapMask } from '../../src/core/selectionShape';
import { useEditorStore } from '../../src/store/useEditorStore';

/** A 6×5 mask with an L shape:
 *  ......
 *  .##...
 *  .##...
 *  .####.
 *  ......
 */
function lShape(): Uint8Array {
  const w = 6;
  const m = new Uint8Array(w * 5);
  for (const [x, y] of [[1, 1], [2, 1], [1, 2], [2, 2], [1, 3], [2, 3], [3, 3], [4, 3]]) m[y * w + x] = 255;
  return m;
}

describe('pixel mask shape helpers', () => {
  it('finds the tight bounds of the selected pixels', () => {
    expect(maskTightBounds(lShape(), 6, 5)).toEqual({ x: 1, y: 1, width: 4, height: 3 });
    expect(maskTightBounds(new Uint8Array(30), 6, 5)).toBeNull();
  });

  it('lists one run per row stretch', () => {
    expect(Array.from(maskRuns(lShape(), 6, 5))).toEqual([1, 1, 2, 1, 2, 2, 1, 3, 4]);
  });

  it('traces the outline along pixel edges with merged straight stretches', () => {
    const seg = maskOutline(lShape(), 6, 5);
    let length = 0;
    for (let i = 0; i < seg.length; i += 4) length += Math.abs(seg[i + 2] - seg[i]) + Math.abs(seg[i + 3] - seg[i + 1]);
    // Perimeter of the L: 4 + 1 + 2 + 2 + 1 + 3 (top, steps, right, bottom, left).
    expect(length).toBe(14);
    // Six straight edges, each one segment.
    expect(seg.length / 4).toBe(6);
  });

  it('counts a 0/1 mask the same as a 0/255 mask', () => {
    const binary = lShape().map((v) => (v ? 1 : 0));
    expect(Array.from(maskRuns(binary, 6, 5))).toEqual(Array.from(maskRuns(lShape(), 6, 5)));
  });

  it('remaps a mask into a scaled box, nearest pixel', () => {
    const out = remapMask(lShape(), 6, 5, { x: 1, y: 1, width: 4, height: 3 }, { x: 0, y: 0, width: 8, height: 6 }, 8, 6);
    // Top-left 2×2 of the L becomes 4×4; its right part stays empty on top.
    expect(out[0]).toBe(255);
    expect(out[3]).toBe(255);
    expect(out[4]).toBe(0);
    expect(out[5 * 8 + 7]).toBe(255);
  });
});

describe('SelectionMask with a pixel mask', () => {
  function subjectSelection(): SelectionMask {
    const docW = 6;
    const docH = 5;
    const sel = new SelectionMask();
    sel.syncFromMaskData(lShape(), docW, docH);
    return sel;
  }

  it('reports the bounds of the selected pixels, not of the whole document', () => {
    const sel = subjectSelection();
    expect(sel.rect).toEqual({ x: 0, y: 0, width: 6, height: 5 });
    expect(sel.getBounds()).toEqual({ x: 1, y: 1, width: 4, height: 3 });
  });

  it('gives an outline in document coordinates, offset by the mask rect', () => {
    const sel = new SelectionMask();
    sel.setMask({ x: 10, y: 20, width: 6, height: 5 }, lShape(), null as unknown as HTMLCanvasElement);
    const seg = sel.getMaskOutline();
    let minX = Infinity;
    let minY = Infinity;
    for (let i = 0; i < seg.length; i += 2) {
      minX = Math.min(minX, seg[i]);
      minY = Math.min(minY, seg[i + 1]);
    }
    expect(minX).toBe(11);
    expect(minY).toBe(21);
    expect(sel.getBounds()).toEqual({ x: 11, y: 21, width: 4, height: 3 });
  });

  it('clips to the selected pixels, one rect per run', () => {
    const sel = subjectSelection();
    const rects: number[][] = [];
    let clipped = false;
    const ctx = {
      beginPath() {},
      rect(x: number, y: number, w: number, h: number) {
        rects.push([x, y, w, h]);
      },
      clip() {
        clipped = true;
      },
    } as unknown as CanvasRenderingContext2D;
    sel.applyClip(ctx, 1, 0);
    expect(clipped).toBe(true);
    expect(rects).toEqual([
      [0, 1, 2, 1],
      [0, 2, 2, 1],
      [0, 3, 4, 1],
    ]);
  });

  it('keeps an ellipse an ellipse and a mask its shape when mapped to a new box', () => {
    const ellipse = new SelectionMask();
    ellipse.setEllipse(10, 10, 20, 10);
    ellipse.mapToRect({ x: 5, y: 5, width: 40, height: 20 }, 100, 100, 200, 200);
    expect(ellipse.type).toBe('ellipse');
    expect(ellipse.rect).toEqual({ x: 5, y: 5, width: 40, height: 20 });

    const sel = subjectSelection();
    sel.mapToRect({ x: 2, y: 2, width: 8, height: 6 }, 6, 5, 12, 10);
    expect(sel.type).toBe('mask');
    expect(sel.getBounds()).toEqual({ x: 2, y: 2, width: 8, height: 6 });
    // The notch at the top right of the L is still empty.
    expect(sel.isInside(8, 2)).toBe(false);
    expect(sel.isInside(2, 2)).toBe(true);
    expect(sel.isInside(9, 7)).toBe(true);
  });

  it('maps lasso points into the new box', () => {
    const lasso = new SelectionMask();
    lasso.setLasso([
      { x: 0, y: 0 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
    ]);
    lasso.mapToRect({ x: 0, y: 0, width: 20, height: 20 }, 100, 100);
    expect(lasso.points).toEqual([
      { x: 0, y: 0 },
      { x: 20, y: 0 },
      { x: 0, y: 20 },
    ]);
  });
});

describe('editing with a pixel mask selection', () => {
  beforeEach(() => {
    useEditorStore.getState().initDocument({ name: 'Mask', width: 6, height: 5, fillWhite: true });
  });

  function mockLayerPixels() {
    const store = useEditorStore.getState();
    const layer = store.layers.find((l) => l.id === store.activeLayerId)!;
    const buffer = new Uint8ClampedArray(layer.width * layer.height * 4);
    for (let i = 0; i < buffer.length; i += 4) {
      buffer[i] = 0;
      buffer[i + 1] = 0;
      buffer[i + 2] = 255;
      buffer[i + 3] = 255;
    }
    layer.ctx.getImageData = () => ({ width: layer.width, height: layer.height, data: buffer }) as ImageData;
    layer.ctx.putImageData = () => {};
    return { layer, buffer };
  }

  it('deletes only the selected pixels, and feathered pixels in part', () => {
    const { layer, buffer } = mockLayerPixels();
    const mask = lShape();
    mask[1 * 6 + 3] = 128; // half-selected pixel next to the L
    useEditorStore.getState().selectionMask.syncFromMaskData(mask, 6, 5);

    useEditorStore.getState().clearSelectionContent();

    const alphaAt = (x: number, y: number) => buffer[(y * layer.width + x) * 4 + 3];
    expect(alphaAt(1, 1)).toBe(0);
    expect(alphaAt(4, 3)).toBe(0);
    expect(alphaAt(0, 0)).toBe(255);
    expect(alphaAt(4, 1)).toBe(255);
    expect(alphaAt(3, 1)).toBe(127);
  });

  it('fills only the selected pixels, at full strength for a 0/1 mask', () => {
    const { layer, buffer } = mockLayerPixels();
    const mask = lShape().map((v) => (v ? 1 : 0));
    useEditorStore.getState().selectionMask.setMask({ x: 0, y: 0, width: 6, height: 5 }, mask, null as unknown as HTMLCanvasElement);

    useEditorStore.getState().fillSelectionContent('#ff0000');

    const px = (x: number, y: number) => Array.from(buffer.slice((y * layer.width + x) * 4, (y * layer.width + x) * 4 + 4));
    expect(px(2, 2)).toEqual([255, 0, 0, 255]);
    expect(px(5, 4)).toEqual([0, 0, 255, 255]);
  });

  it('keeps a subject-shaped selection when the image is resized', () => {
    useEditorStore.getState().selectionMask.syncFromMaskData(lShape(), 6, 5);
    useEditorStore.getState().resampleDocument(12, 10);

    const sel = useEditorStore.getState().selectionMask;
    expect(sel.type).toBe('mask');
    expect(sel.getBounds()).toEqual({ x: 2, y: 2, width: 8, height: 6 });
    expect(sel.isInside(8, 2)).toBe(false);
  });

  it('keeps an ellipse selection an ellipse when the image is resized', () => {
    useEditorStore.getState().selectionMask.setEllipse(1, 1, 4, 2);
    useEditorStore.getState().resampleDocument(12, 10);

    const sel = useEditorStore.getState().selectionMask;
    expect(sel.type).toBe('ellipse');
    expect(sel.rect).toEqual({ x: 2, y: 2, width: 8, height: 4 });
  });
});
