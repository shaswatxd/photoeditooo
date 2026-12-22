import { describe, expect, it } from 'vitest';
import { mlsRigid, warpImage } from '../../src/core/filters/puppetWarp';

const close = (a: { x: number; y: number }, b: { x: number; y: number }, eps = 1e-6) => {
  expect(a.x).toBeCloseTo(b.x, 4);
  expect(a.y).toBeCloseTo(b.y, 4);
  void eps;
};

describe('mlsRigid', () => {
  const pins = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 0, y: 10 }];

  it('leaves points alone when no pin moves', () => {
    close(mlsRigid(pins, pins, 3, 7), { x: 3, y: 7 });
  });

  it('moves pins exactly and translates with one pin', () => {
    const moved = [{ x: 5, y: 5 }, { x: 15, y: 5 }, { x: 5, y: 15 }];
    close(mlsRigid(pins, moved, 10, 0), { x: 15, y: 5 });
    close(mlsRigid([{ x: 1, y: 1 }], [{ x: 4, y: -2 }], 9, 9), { x: 12, y: 6 });
  });

  it('turns the picture when all pins turn, keeping distances', () => {
    // 90° turn around the origin.
    const turned = pins.map((p) => ({ x: -p.y, y: p.x }));
    close(mlsRigid(pins, turned, 4, 2), { x: -2, y: 4 });
  });
});

describe('warpImage', () => {
  const w = 16;
  const h = 16;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < w * h; i++) data.set([(i % w) * 16, 0, 0, 255], i * 4);
  const img = { data, width: w, height: h, colorSpace: 'srgb' } as ImageData;

  it('returns the same picture when pins stay', () => {
    const pins = [{ x: 2, y: 2 }, { x: 12, y: 12 }];
    const out = warpImage(img, pins, pins, 4);
    expect(out[(8 * w + 8) * 4]).toBe(data[(8 * w + 8) * 4]);
  });

  it('shifts the picture with one dragged pin and leaves the edge empty', () => {
    const out = warpImage(img, [{ x: 8, y: 8 }], [{ x: 11, y: 8 }], 4);
    // Pixel at x=11 now shows what was at x=8.
    expect(out[(8 * w + 11) * 4]).toBe(8 * 16);
    // Left edge came from outside the picture.
    expect(out[(8 * w + 0) * 4 + 3]).toBe(0);
  });
});

describe('edgePins', () => {
  it('pins the corners and edges of the frame', async () => {
    const { edgePins } = await import('../../src/core/filters/puppetWarp');
    const pins = edgePins(300, 200);
    expect(pins).toContainEqual({ x: 0, y: 0 });
    expect(pins).toContainEqual({ x: 300, y: 200 });
    expect(pins).toContainEqual({ x: 0, y: 100 });
    expect(pins.every((p) => p.x === 0 || p.x === 300 || p.y === 0 || p.y === 200)).toBe(true);
  });
});
