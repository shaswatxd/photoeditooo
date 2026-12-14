import { describe, expect, it } from 'vitest';
import { growMask, strokeMask } from '../../src/core/removalMask';

function slowGrow(mask: Uint8Array, w: number, h: number, g: number) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let dy = -g; dy <= g; dy++)
        for (let dx = -g; dx <= g; dx++) {
          const nx = x + dx, ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && mask[ny * w + nx] > 128) out[y * w + x] = 255;
        }
  return out;
}

describe('remove object masks', () => {
  it('grows like a plain square dilation, at the edges too', () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (const [w, h, g] of [[30, 20, 0], [30, 20, 3], [17, 23, 5], [40, 40, 12]]) {
      const mask = new Uint8Array(w * h);
      for (let i = 0; i < 12; i++) mask[Math.floor(rand() * w * h)] = 255;
      mask[0] = 255;
      mask[w * h - 1] = 255;
      expect(Array.from(growMask(mask, w, h, g)!)).toEqual(Array.from(slowGrow(mask, w, h, g)));
    }
  });

  it('returns null for an empty mask', () => {
    expect(growMask(new Uint8Array(100), 10, 10, 4)).toBeNull();
  });

  it('paints a gap-free stroke of the given radius', () => {
    const m = strokeMask([{ x: 5, y: 10 }, { x: 45, y: 10 }], 3, 50, 20);
    for (let x = 5; x < 45; x++) expect(m[10 * 50 + x]).toBe(255);
    expect(m[10 * 50 + 49]).toBe(0);
    expect(m[2 * 50 + 20]).toBe(0);
    expect(m[8 * 50 + 20]).toBe(255);
  });
});

import { SelectionMask } from '../../src/core/SelectionMask';

describe('lasso rasterising', () => {
  it('matches the per-pixel inside test exactly', () => {
    const shapes = [
      [{ x: 3.2, y: 2.7 }, { x: 40.5, y: 8.1 }, { x: 22, y: 35.9 }],
      [{ x: 5, y: 5 }, { x: 35, y: 5 }, { x: 35, y: 30 }, { x: 20, y: 12 }, { x: 5, y: 30 }],
      // Self-crossing bow tie, and one running off the canvas.
      [{ x: 2, y: 2 }, { x: 38, y: 30 }, { x: 38, y: 2 }, { x: 2, y: 30 }],
      [{ x: -10, y: 10 }, { x: 60, y: -5 }, { x: 30, y: 50 }],
    ];
    for (const pts of shapes) {
      const sm = new SelectionMask();
      sm.setLasso(pts);
      const fast = sm.getMaskData(40, 32);
      for (let y = 0; y < 32; y++)
        for (let x = 0; x < 40; x++) expect([x, y, fast[y * 40 + x]]).toEqual([x, y, sm.isInside(x, y) ? 255 : 0]);
    }
  });
});
