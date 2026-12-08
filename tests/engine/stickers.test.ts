import { describe, expect, it } from 'vitest';
import { buildStickerSvg, VECTOR_STICKERS } from '../../src/core/stickers';

describe('Vector Stickers, Arrows & Badges', () => {
  it('provides stickers across arrows, badges, callouts, and icons', () => {
    const categories = new Set(VECTOR_STICKERS.map((s) => s.category));
    expect(categories.has('arrows')).toBe(true);
    expect(categories.has('badges')).toBe(true);
    expect(categories.has('callouts')).toBe(true);
    expect(categories.has('icons')).toBe(true);
    expect(VECTOR_STICKERS.length).toBeGreaterThanOrEqual(16);
  });

  it('generates valid SVG markup with custom fill, stroke, and dimensions', () => {
    const svg = buildStickerSvg(VECTOR_STICKERS[0], '#ff0055', '#ffffff', 5, 256);
    expect(svg).toContain('width="256"');
    expect(svg).toContain('height="256"');
    expect(svg).toContain('fill="#ff0055"');
    expect(svg).toContain('stroke="#ffffff"');
    expect(svg).toContain('stroke-width="5"');
  });
});
