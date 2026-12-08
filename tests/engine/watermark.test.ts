import { describe, expect, it, vi } from 'vitest';
import {
  computeAnchorPoint,
  DEFAULT_WATERMARK_OPTIONS,
  renderWatermark,
} from '../../src/core/watermark';

function makeMockCtx() {
  return {
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    rotate: vi.fn(),
    fillText: vi.fn(),
    drawImage: vi.fn(),
    globalAlpha: 1,
    shadowColor: '',
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    font: '',
    fillStyle: '',
    textAlign: 'left',
    textBaseline: 'top',
  } as unknown as CanvasRenderingContext2D;
}

describe('Watermark renderer', () => {
  it('computes accurate anchor points for corners and center', () => {
    const tl = computeAnchorPoint(1000, 500, 'top-left', 20);
    expect(tl).toEqual({ x: 20, y: 20, align: 'left', baseline: 'top' });

    const br = computeAnchorPoint(1000, 500, 'bottom-right', 20);
    expect(br).toEqual({ x: 980, y: 480, align: 'right', baseline: 'bottom' });

    const c = computeAnchorPoint(1000, 500, 'center', 20);
    expect(c).toEqual({ x: 500, y: 250, align: 'center', baseline: 'middle' });
  });

  it('draws a single text stamp when tiled is false', () => {
    const ctx = makeMockCtx();
    renderWatermark(ctx, 800, 600, { ...DEFAULT_WATERMARK_OPTIONS, tiled: false, text: '© Brand' });
    expect(ctx.fillText).toHaveBeenCalledTimes(1);
    expect(ctx.fillText).toHaveBeenCalledWith('© Brand', 0, 0);
  });

  it('draws multiple repeating stamps across the canvas when tiled is true', () => {
    const ctx = makeMockCtx();
    renderWatermark(ctx, 800, 600, {
      ...DEFAULT_WATERMARK_OPTIONS,
      tiled: true,
      tileGapPct: 25,
      text: 'DRAFT',
    });
    expect((ctx.fillText as ReturnType<typeof vi.fn>).mock.calls.length).toBeGreaterThan(15);
  });

  it('draws logo image when kind is image', () => {
    const ctx = makeMockCtx();
    const fakeLogo = { width: 200, height: 100 } as unknown as HTMLImageElement;
    renderWatermark(
      ctx,
      800,
      600,
      { ...DEFAULT_WATERMARK_OPTIONS, kind: 'image', tiled: false, logoScalePct: 20 },
      fakeLogo
    );
    expect(ctx.drawImage).toHaveBeenCalledTimes(1);
  });
});
