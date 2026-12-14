import { describe, expect, it } from 'vitest';
import { cropAroundHole, holeFingerprint, modelMask } from '../../src/core/ai/AiInpaint';

function holeAt(width: number, height: number, x0: number, y0: number, size: number): Uint8Array {
  const hole = new Uint8Array(width * height);
  for (let y = y0; y < y0 + size; y++) hole.fill(1, y * width + x0, y * width + x0 + size);
  return hole;
}

describe('AI inpaint preparation', () => {
  it('takes a 512 px crop around a small hole and keeps it inside the image', () => {
    expect(cropAroundHole(holeAt(2000, 1000, 10, 10, 20), 2000, 1000)).toEqual({ x: 0, y: 0, width: 512, height: 512 });
    expect(cropAroundHole(holeAt(300, 200, 100, 100, 20), 300, 200)).toEqual({ x: 0, y: 0, width: 300, height: 200 });
    expect(cropAroundHole(new Uint8Array(100), 10, 10)).toBeNull();
  });

  it('marks hole pixels 0 and keeps the rest 255, also when the crop is scaled', () => {
    const hole = holeAt(1024, 1024, 0, 0, 1);
    const mask = modelMask(hole, 1024, { x: 0, y: 0, width: 1024, height: 1024 });
    expect(mask[0]).toBe(0);
    expect(mask[1]).toBe(255);
  });

  it('fingerprints only the hole pixels', () => {
    const hole = holeAt(4, 4, 1, 1, 2);
    const data = new Uint8ClampedArray(64);
    const before = holeFingerprint(data, hole);
    data[0] = 9;
    expect(holeFingerprint(data, hole)).toBe(before);
    data[5 * 4] = 9;
    expect(holeFingerprint(data, hole)).not.toBe(before);
  });
});
