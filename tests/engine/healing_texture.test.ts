import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { HealingBrushTool } from '../../src/core/tools/HealingBrushTool';

describe('spot healing keeps texture', () => {
  it('heals a scratch across stripes and the stripes continue through it', () => {
    const W = 120, H = 80;
    const buf = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = Math.floor(x / 4) % 2 ? 255 : 0;
        buf.set([v, v, v, 255], (y * W + x) * 4);
      }
    // A red scratch along a row.
    for (let x = 30; x < 90; x++) for (let y = 38; y < 42; y++) buf.set([255, 0, 0, 255], (y * W + x) * 4);

    const layer = new Layer({ name: 'L', width: W, height: H });
    layer.ctx.getImageData = ((sx: number, sy: number, sw: number, sh: number) => {
      const sub = new Uint8ClampedArray(sw * sh * 4);
      for (let y = 0; y < sh; y++) sub.set(buf.subarray(((sy + y) * W + sx) * 4, ((sy + y) * W + sx + sw) * 4), y * sw * 4);
      return { data: sub, width: sw, height: sh };
    }) as never;
    layer.ctx.putImageData = ((img: ImageData, dx: number, dy: number) => {
      for (let y = 0; y < img.height; y++)
        buf.set(img.data.subarray(y * img.width * 4, (y + 1) * img.width * 4), ((dy + y) * W + dx) * 4);
    }) as never;

    const points = [];
    for (let x = 30; x <= 90; x += 3) points.push({ x, y: 40 });
    new HealingBrushTool({ size: 10 }).applyHealingStroke(points, 5, layer);

    let crisp = 0, red = 0, n = 0;
    for (let x = 34; x < 86; x++)
      for (let y = 38; y < 42; y++) {
        const i = (y * W + x) * 4;
        if (buf[i] > 200 && buf[i + 1] < 60) red++;
        const v = buf[i + 1];
        if (v < 60 || v > 195) crisp++;
        n++;
      }
    expect(red).toBe(0);
    // The old healing blended to a gray smear here.
    expect(crisp / n).toBeGreaterThan(0.7);
  });
});
