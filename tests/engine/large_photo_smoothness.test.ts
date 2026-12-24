import { describe, expect, it } from 'vitest';
import type { Layer } from '../../src/core/Layer';
import { DodgeBurnTool } from '../../src/core/tools/DodgeBurnTool';
import { HealingBrushTool } from '../../src/core/tools/HealingBrushTool';
import { HistoryBrushTool } from '../../src/core/tools/HistoryBrushTool';

/** An in-memory layer that counts how often its pixels are read back. */
function memoryLayer(width: number, height: number, color: (x: number, y: number) => number[]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) data.set(color(x, y), (y * width + x) * 4);
  const stats = { reads: 0, largest: 0 };
  const ctx = {
    getImageData: (sx: number, sy: number, w: number, h: number) => {
      stats.reads++;
      stats.largest = Math.max(stats.largest, w * h);
      const out = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) out.set(data.subarray(((sy + y) * width + sx) * 4, ((sy + y) * width + sx + w) * 4), y * w * 4);
      return { data: out, width: w, height: h };
    },
    putImageData: (img: ImageData, dx: number, dy: number) => {
      for (let y = 0; y < img.height; y++)
        data.set(img.data.subarray(y * img.width * 4, (y + 1) * img.width * 4), ((dy + y) * width + dx) * 4);
    },
  };
  const layer = { width, height, x: 0, y: 0, visible: true, canvas: { getContext: () => ctx }, ctx, invalidateRegionEdit() {}, markPixelsDirty() {} };
  return { layer: layer as unknown as Layer, data, stats };
}

const gray = () => [120, 120, 120, 255];

describe('tools stay quick on large photos', () => {
  it('dodge reads the layer once per move and changes the same pixels as single dabs', () => {
    const a = memoryLayer(300, 60, gray);
    const b = memoryLayer(300, 60, gray);
    const stroke = new DodgeBurnTool({ size: 20 });
    stroke.onPointerDown(30, 30, a.layer);
    a.stats.reads = 0;
    stroke.onPointerMove(230, 30, a.layer);
    expect(a.stats.reads).toBe(1);

    const dabs = new DodgeBurnTool({ size: 20 });
    for (let i = 0; i <= 40; i++) dabs.applyAt(30 + i * 5, 30, b.layer);
    expect(Buffer.from(a.data).equals(Buffer.from(b.data))).toBe(true);
  });

  it('the history brush reads only what is under the brush, and leaves no gaps', () => {
    const old = memoryLayer(400, 100, () => [200, 10, 10, 255]);
    const now = memoryLayer(400, 100, gray);
    const before = memoryLayer(400, 100, gray);
    const tool = new HistoryBrushTool();
    tool.options = { size: 10, opacity: 1, hardness: 1 };
    tool.setSource(old.layer);
    tool.setStrokeBase(before.layer.canvas);
    tool.onPointerDown(20, 50, now.layer);
    tool.onPointerMove(380, 50, now.layer);
    expect(old.stats.largest).toBeLessThan(400 * 20);
    for (let x = 20; x <= 380; x++) expect(now.data[(50 * 400 + x) * 4]).toBe(200);
    expect(now.data[(20 * 400 + 200) * 4]).toBe(120);
  });

  it('a long healing stroke is healed in pieces, all of it, the same with or without pauses', async () => {
    const scratch = (x: number, y: number) =>
      x > 40 && x < 460 && Math.abs(y - 100) < 3 ? [255, 0, 0, 255] : x % 8 < 4 ? [40, 40, 40, 255] : [210, 210, 210, 255];
    const run = () => {
      const m = memoryLayer(500, 200, scratch);
      const tool = new HealingBrushTool({ size: 12 });
      tool.onPointerDown(38, 100, m.layer);
      for (let x = 60; x <= 462; x += 20) tool.onPointerMove(x, 100, m.layer);
      return { m, tool };
    };
    const sync = run();
    expect(sync.tool.isLongStroke()).toBe(true);
    sync.tool.onPointerUp(sync.m.layer);
    let red = 0;
    for (let i = 0; i < sync.m.data.length; i += 4) if (sync.m.data[i] > sync.m.data[i + 1] + 40) red++;
    expect(red).toBe(0);

    const paused = run();
    const steps: number[] = [];
    await paused.tool.finishLongStroke(paused.m.layer, (done) => steps.push(done));
    expect(steps.length).toBeGreaterThan(1);
    expect(Buffer.from(paused.m.data).equals(Buffer.from(sync.m.data))).toBe(true);
  }, 20000);
});
