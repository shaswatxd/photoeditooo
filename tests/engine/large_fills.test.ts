import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { SelectionMask } from '../../src/core/SelectionMask';
import { MagicWandTool } from '../../src/core/tools/MagicWandTool';
import { PaintBucketTool } from '../../src/core/tools/PaintBucketTool';

// 2000 × 2500 = 5 megapixels: above both old queue caps (1 MP for the wand, 4 MP for the bucket).
const W = 2000;
const H = 2500;

function solidLayer(): { layer: Layer; buffer: Uint8ClampedArray } {
  const layer = new Layer({ name: 'Big', width: W, height: H });
  const buffer = new Uint8ClampedArray(W * H * 4).fill(255);
  layer.ctx.getImageData = (() => ({ data: buffer, width: W, height: H })) as never;
  layer.ctx.putImageData = (() => {}) as never;
  return { layer, buffer };
}

describe('flood fills on large photos', () => {
  it('magic wand selects a one-color area of 5 MP completely', () => {
    const { layer } = solidLayer();
    const box = new MagicWandTool({ tolerance: 10, contiguous: true }).select(0, 0, layer, new SelectionMask());
    expect(box).not.toBeNull();
    expect(box!.width).toBe(W);
    expect(box!.height).toBe(H);
  });

  it('paint bucket fills a one-color area of 5 MP completely', () => {
    const { layer, buffer } = solidLayer();
    const bucket = new PaintBucketTool({ color: '#ff0000', tolerance: 10 });
    bucket.fill(0, 0, layer);
    const last = (W * H - 1) * 4;
    expect([buffer[last], buffer[last + 1], buffer[last + 2]]).toEqual([255, 0, 0]);
  });
});
