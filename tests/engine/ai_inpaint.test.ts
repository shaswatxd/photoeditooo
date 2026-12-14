import { describe, expect, it } from 'vitest';
import { canRunAiInpaint, cropAroundHole, fillColorShift, holeFingerprint, modelMask } from '../../src/core/ai/AiInpaint';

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

  it('shifts the fill colour to match the photo around the hole', () => {
    const w = 20, h = 20;
    const hole = holeAt(w, h, 8, 8, 4);
    const original = new Uint8ClampedArray(w * h * 4).fill(100);
    const fill = new Uint8ClampedArray(w * h * 4).fill(90);
    expect(fillColorShift(original, fill, hole, w, h)).toEqual([10, 10, 10]);
    // Only the ring counts: far pixels and the hole itself are ignored.
    original.fill(0, 0, 4);
    original.fill(255, (9 * w + 9) * 4, (9 * w + 9) * 4 + 4);
    expect(fillColorShift(original, fill, hole, w, h)).toEqual([10, 10, 10]);
  });

  it('limits the colour shift and leaves a hole with no ring alone', () => {
    const w = 10, h = 10;
    const original = new Uint8ClampedArray(w * h * 4).fill(250);
    const fill = new Uint8ClampedArray(w * h * 4).fill(0);
    expect(fillColorShift(original, fill, holeAt(w, h, 4, 4, 2), w, h)).toEqual([40, 40, 40]);
    expect(fillColorShift(original, fill, new Uint8Array(w * h).fill(1), w, h)).toEqual([0, 0, 0]);
  });

  it('gives the same fingerprint from just the hole box', () => {
    const w = 9, h = 7;
    const hole = holeAt(w, h, 2, 3, 3);
    const data = new Uint8ClampedArray(w * h * 4).map((_, i) => (i * 37) % 251);
    const box = { x: 2, y: 3, width: 3, height: 3 };
    const boxData = new Uint8ClampedArray(box.width * box.height * 4);
    for (let y = 0; y < box.height; y++)
      boxData.set(data.subarray(((box.y + y) * w + box.x) * 4, ((box.y + y) * w + box.x + box.width) * 4), y * box.width * 4);
    expect(holeFingerprint(boxData, hole, w, box)).toBe(holeFingerprint(data, hole));
  });

  it('offers AI only on devices with enough memory and cores', () => {
    expect(canRunAiInpaint({ deviceMemory: 8, hardwareConcurrency: 8 })).toBe(true);
    expect(canRunAiInpaint({ deviceMemory: 4, hardwareConcurrency: 4 })).toBe(true);
    expect(canRunAiInpaint({ deviceMemory: 2, hardwareConcurrency: 8 })).toBe(false);
    expect(canRunAiInpaint({ deviceMemory: 8, hardwareConcurrency: 2 })).toBe(false);
    // Safari and Firefox do not report memory: judged by cores.
    expect(canRunAiInpaint({ hardwareConcurrency: 6 })).toBe(true);
    // Nothing reported: allowed.
    expect(canRunAiInpaint({})).toBe(true);
  });
});
