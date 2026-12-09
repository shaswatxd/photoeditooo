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
  it('follows the pointer exactly without smoothing', () => {
    expect(stroke(0).endX()).toBe(110);
  });

  it('trails the pointer when smoothed and catches up on release', () => {
    const { layer, brush, endX } = stroke(0.5);
    expect(endX()).toBeCloseTo(65);
    brush.onPointerUp(layer);
    expect(endX()).toBe(110);
  });

  it('does not catch up after a cancelled stroke', () => {
    const { layer, marked, brush } = stroke(0.5);
    brush.reset();
    brush.onPointerUp(layer);
    expect(marked).toHaveBeenCalledTimes(1);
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
});
