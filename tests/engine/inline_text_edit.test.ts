import { describe, expect, it } from 'vitest';
import { computeInlineTextPosition } from '../../src/components/viewport/InlineTextEditor';

describe('Live On-Canvas Inline Text Editor', () => {
  it('maps document coordinates and font size into viewport pixel coordinates', () => {
    const pos = computeInlineTextPosition(100, 200, 40, 50, 30, 1.5, 1200, 800);
    expect(pos.left).toBe(200); // 50 + 100 * 1.5
    expect(pos.top).toBe(330);  // 30 + 200 * 1.5
    expect(pos.fontSizePx).toBe(60); // 40 * 1.5
  });

  it('clamps overlay coordinates inside the visible viewport bounds', () => {
    const pos = computeInlineTextPosition(-500, -300, 6, 0, 0, 1, 800, 600);
    expect(pos.left).toBe(12);
    expect(pos.top).toBe(44);
    expect(pos.fontSizePx).toBe(12);
  });
});
