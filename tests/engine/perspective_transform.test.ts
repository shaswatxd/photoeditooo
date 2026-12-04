import { describe, expect, it } from 'vitest';
import {
  applyMatrix,
  isConvexQuad,
  quadToUnitSquare,
  rectQuad,
  warpPixels,
  type Quad,
} from '../../src/core/transform/perspective';

/** 2×2: red, green / blue, white. */
const source = new Uint8ClampedArray([
  255, 0, 0, 255, 0, 255, 0, 255,
  0, 0, 255, 255, 255, 255, 255, 255,
]);

describe('perspective warp', () => {
  it('leaves pixels exactly as they were for an unchanged rectangle', () => {
    const result = warpPixels(source, 2, 2, rectQuad(2, 2));
    expect(result).toMatchObject({ x: 0, y: 0, width: 2, height: 2 });
    expect(Array.from(result.data)).toEqual(Array.from(source));
  });

  it('mirrors when the left and right corners swap', () => {
    const mirrored: Quad = [{ x: 2, y: 0 }, { x: 0, y: 0 }, { x: 0, y: 2 }, { x: 2, y: 2 }];
    const { data } = warpPixels(source, 2, 2, mirrored);
    expect(Array.from(data.slice(0, 4))).toEqual([0, 255, 0, 255]);
  });

  it('maps every corner of a trapezoid back to a corner of the image', () => {
    const quad: Quad = [{ x: 20, y: 0 }, { x: 80, y: 0 }, { x: 100, y: 60 }, { x: 0, y: 60 }];
    const inverse = quadToUnitSquare(quad);
    const expected = rectQuad(1, 1);
    quad.forEach((corner, i) => {
      const unit = applyMatrix(inverse, corner.x, corner.y);
      expect(unit.x).toBeCloseTo(expected[i].x);
      expect(unit.y).toBeCloseTo(expected[i].y);
    });
  });

  it('is transparent outside the quad and offsets by its bounds', () => {
    const opaque = new Uint8ClampedArray(10 * 10 * 4).fill(255);
    const result = warpPixels(opaque, 10, 10, [
      { x: 8, y: -4 },
      { x: 12, y: -4 },
      { x: 20, y: 16 },
      { x: 0, y: 16 },
    ]);
    expect(result).toMatchObject({ x: 0, y: -4, width: 20, height: 20 });
    expect(result.data[3]).toBe(0);
    expect(result.data[(18 * 20 + 10) * 4 + 3]).toBe(255);
  });

  it('rejects crossed or collapsed corners', () => {
    expect(isConvexQuad(rectQuad(4, 4))).toBe(true);
    expect(isConvexQuad([{ x: 0, y: 0 }, { x: 4, y: 4 }, { x: 4, y: 0 }, { x: 0, y: 4 }])).toBe(false);
    expect(isConvexQuad([{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 8, y: 0 }, { x: 0, y: 4 }])).toBe(false);
  });
});
