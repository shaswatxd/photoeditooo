import { describe, expect, it } from 'vitest';
import { AI_UPSCALE_MAX_PIXELS, canAiUpscale, halveImage, planTiles } from '../../src/core/ai/AiUpscale';

describe('AI upscale tiles', () => {
  it('cover every source pixel exactly once', () => {
    const w = 300;
    const h = 141;
    const hits = new Uint8Array(w * h);
    for (const t of planTiles(w, h)) {
      for (let y = t.y; y < t.y + t.height; y++) for (let x = t.x; x < t.x + t.width; x++) hits[y * w + x]++;
    }
    expect(hits.every((v) => v === 1)).toBe(true);
  });

  it('pad each core with context but stay inside the image', () => {
    for (const t of planTiles(300, 141, 128, 10)) {
      expect(t.px).toBeGreaterThanOrEqual(0);
      expect(t.py).toBeGreaterThanOrEqual(0);
      expect(t.px + t.pw).toBeLessThanOrEqual(300);
      expect(t.py + t.ph).toBeLessThanOrEqual(141);
      expect(t.px).toBeLessThanOrEqual(t.x);
      expect(t.px + t.pw).toBeGreaterThanOrEqual(t.x + t.width);
      if (t.x > 0) expect(t.x - t.px).toBe(10);
    }
  });
});

describe('halveImage', () => {
  it('averages 2×2 blocks and ignores colour under see-through pixels', () => {
    const data = new Uint8ClampedArray(2 * 2 * 4);
    // Three opaque red pixels and one transparent green one.
    for (let i = 0; i < 3; i++) data.set([200, 0, 0, 255], i * 4);
    data.set([0, 255, 0, 0], 12);
    const out = halveImage({ data, width: 2, height: 2, colorSpace: 'srgb' } as ImageData);
    expect(out.width).toBe(1);
    expect(Array.from(out.data)).toEqual([200, 0, 0, 191]);
  });
});

describe('canAiUpscale', () => {
  it('limits the source size and skips low-memory devices', () => {
    expect(canAiUpscale(1000, 1000, {})).toBe(true);
    expect(canAiUpscale(AI_UPSCALE_MAX_PIXELS + 1, 1, {})).toBe(false);
    expect(canAiUpscale(500, 500, { deviceMemory: 2 })).toBe(false);
  });
});
