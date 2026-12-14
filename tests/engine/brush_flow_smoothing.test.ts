import { describe, expect, it, vi } from 'vitest';
import { BrushTool } from '../../src/core/tools/BrushTool';
import { Layer } from '../../src/core/Layer';

const stroke = (smoothing: number) => {
  const layer = new Layer({ name: 'L', width: 200, height: 100 });
  const marked = vi.spyOn(layer, 'markSegment');
  const brush = new BrushTool({ size: 10, hardness: 1, smoothing });
  brush.onPointerDown(10, 10, layer);
  brush.onPointerMove(110, 10, layer);
  return { layer, marked, brush, endX: () => marked.mock.calls[marked.mock.calls.length - 1][2] };
};

describe('brush smoothing and flow', () => {
  it('draws to the halfway point while drawing and to the pointer on release', () => {
    // Samples are joined by curves: the last half segment waits for the next sample.
    const { layer, brush, endX } = stroke(0);
    expect(endX()).toBe(60);
    brush.onPointerUp(layer);
    expect(endX()).toBe(110);
  });

  it('trails the pointer when smoothed and catches up on release', () => {
    const { layer, brush, endX } = stroke(0.5);
    // The smoothed point is 55% of the way (65); the curve reaches halfway to it.
    expect(endX()).toBeCloseTo(37.5);
    brush.onPointerUp(layer);
    expect(endX()).toBe(110);
  });

  it('does not catch up after a cancelled stroke', () => {
    const { layer, marked, brush } = stroke(0.5);
    const before = marked.mock.calls.length;
    brush.reset();
    brush.onPointerUp(layer);
    expect(marked).toHaveBeenCalledTimes(before);
  });

  it('stamps lighter dabs when flow is lowered', () => {
    const layer = new Layer({ name: 'L', width: 50, height: 50 });
    const alphas: number[] = [];
    vi.spyOn(layer.ctx, 'arc').mockImplementation(() => {
      alphas.push(layer.ctx.globalAlpha);
    });
    new BrushTool({ size: 10, hardness: 1, opacity: 0.8, flow: 0.25 }).onPointerDown(20, 20, layer);
    expect(alphas[0]).toBeCloseTo(0.2);
  });

  it('curves through samples instead of cornering at them', () => {
    const layer = new Layer({ name: 'L', width: 200, height: 200 });
    const curves: number[][] = [];
    const ctx = layer.ctx as unknown as { quadraticCurveTo?: (...a: number[]) => void };
    ctx.quadraticCurveTo = (...a: number[]) => void curves.push(a);
    const brush = new BrushTool({ size: 4, hardness: 1 });
    brush.onPointerDown(10, 100, layer);
    brush.onPointerMove(60, 50, layer);
    brush.onPointerMove(110, 100, layer);
    // Second curve: from the midpoint of the first leg, bending through the corner
    // sample (60, 50), to the midpoint of the second leg.
    expect(curves[1]).toEqual([60, 50, 85, 75]);
  });

  it('spaces dabs evenly across sample boundaries', () => {
    const layer = new Layer({ name: 'L', width: 300, height: 50 });
    const xs: number[] = [];
    vi.spyOn(layer.ctx, 'arc').mockImplementation((x: number) => void xs.push(x));
    const brush = new BrushTool({ size: 20, hardness: 0.5, spacing: 0.25 });
    brush.onPointerDown(10, 25, layer);
    for (let x = 17; x <= 207; x += 7) brush.onPointerMove(x, 25, layer);
    brush.onPointerUp(layer);
    const gaps = xs.slice(1).map((x, i) => x - xs[i]);
    for (const g of gaps) expect(g).toBeCloseTo(2.5, 1);
  });
});

import { clearOf } from '../../src/core/tools/BrushTool';

describe('soft brush edge colour', () => {
  it('fades the paint colour itself, not black', () => {
    expect(clearOf('#1f4fbf')).toBe('rgba(31, 79, 191, 0)');
    expect(clearOf('#abc')).toBe('rgba(170, 187, 204, 0)');
    expect(clearOf('rgb(12, 34, 56)')).toBe('rgba(12, 34, 56, 0)');
    expect(clearOf('red')).toBe('transparent');
  });
});

import { brushGrain } from '../../src/core/tools/BrushTool';
import { renderTexture } from '../../src/core/textures';

describe('brush texture grain', () => {
  it('repeats without a seam and keeps an even spread', () => {
    const n = 64;
    const src = new Uint8ClampedArray(n * n * 16);
    renderTexture(src, n * 2, n * 2, { kind: 'concrete', scale: 1, contrast: 1, seed: 7 });
    const g = brushGrain(src, n);
    // Step across the wrap (last column to first) vs an ordinary step inside.
    let wrap = 0, inside = 0;
    for (let y = 0; y < n; y++) {
      wrap += Math.abs(g[y * n + n - 1] - g[y * n]);
      inside += Math.abs(g[y * n + n / 2] - g[y * n + n / 2 + 1]);
    }
    expect(wrap).toBeLessThan(inside * 1.6);
    let mean = 0;
    for (const v of g) mean += v;
    expect(mean / g.length).toBeGreaterThan(0.4);
    expect(mean / g.length).toBeLessThan(0.6);
  });
});
