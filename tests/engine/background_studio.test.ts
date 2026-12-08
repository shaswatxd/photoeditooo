import { describe, expect, it, vi } from 'vitest';
import {
  computeCoverRect,
  DEFAULT_STUDIO_OPTIONS,
  renderStudioBackdrop,
} from '../../src/core/backgroundStudio';

function makeMockCtx() {
  const grad = { addColorStop: vi.fn() };
  return {
    save: vi.fn(),
    restore: vi.fn(),
    fillRect: vi.fn(),
    drawImage: vi.fn(),
    createLinearGradient: vi.fn(() => grad),
    fillStyle: '',
    filter: 'none',
    _grad: grad,
  };
}

describe('Background Studio renderer', () => {
  it('computes centered cover-fit rectangles without distortion', () => {
    // 200x100 landscape image into 100x100 square canvas -> scale=1, w=200, h=100, x=-50, y=0
    expect(computeCoverRect(200, 100, 100, 100)).toEqual({ x: -50, y: 0, w: 200, h: 100 });
    // 100x200 portrait image into 100x100 square canvas -> scale=1, w=100, h=200, x=0, y=-50
    expect(computeCoverRect(100, 200, 100, 100)).toEqual({ x: 0, y: -50, w: 100, h: 200 });
  });

  it('renders a studio gradient backdrop', () => {
    const ctx = makeMockCtx();
    renderStudioBackdrop(ctx as unknown as CanvasRenderingContext2D, 800, 600, {
      ...DEFAULT_STUDIO_OPTIONS,
      kind: 'gradient',
      gradientFrom: '#112233',
      gradientTo: '#445566',
    });
    expect(ctx.createLinearGradient).toHaveBeenCalledTimes(1);
    expect(ctx._grad.addColorStop).toHaveBeenCalledWith(0, '#112233');
    expect(ctx._grad.addColorStop).toHaveBeenCalledWith(1, '#445566');
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 800, 600);
  });

  it('renders a solid color backdrop', () => {
    const ctx = makeMockCtx();
    renderStudioBackdrop(ctx as unknown as CanvasRenderingContext2D, 400, 300, {
      ...DEFAULT_STUDIO_OPTIONS,
      kind: 'solid',
      solidColor: '#abcdef',
    });
    expect(ctx.fillStyle).toBe('#abcdef');
    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 400, 300);
  });

  it('renders a blurred custom photo backdrop with bleed padding', () => {
    const ctx = makeMockCtx();
    const img = { width: 1000, height: 500 } as unknown as HTMLImageElement;
    renderStudioBackdrop(
      ctx as unknown as CanvasRenderingContext2D,
      500,
      500,
      { ...DEFAULT_STUDIO_OPTIONS, kind: 'image', imageBlurPx: 10 },
      img
    );
    expect(ctx.filter).toBe('blur(10px)');
    expect(ctx.drawImage).toHaveBeenCalledTimes(1);
  });
});
