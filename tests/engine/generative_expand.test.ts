import { describe, expect, it } from 'vitest';
import { MAX_PER_SIDE, planExpand, windowGrid } from '../../src/core/ai/generativeExpand';

describe('planExpand', () => {
  it('adds the beta limit on every side for "all around"', () => {
    const p = planExpand(1000, 500, 'around');
    expect(p.width).toBe(1240);
    expect(p.height).toBe(620);
    expect(p.dx).toBe(120);
    expect(p.dy).toBe(60);
    expect(p.perSide).toBeCloseTo(MAX_PER_SIDE, 2);
  });

  it('gives the smallest canvas of a shape that holds the photo, and says how far it reaches', () => {
    const wide = planExpand(1500, 1000, '16:9');
    expect(wide.height).toBe(1000);
    expect(wide.width).toBe(1778);
    expect(wide.perSide).toBeCloseTo(139 / 1500, 2);
    const story = planExpand(1500, 1000, '9:16');
    expect(story.perSide).toBeGreaterThan(MAX_PER_SIDE);
  });

  it('never shrinks the photo', () => {
    for (const preset of ['around', '1:1', '4:5', '9:16', '16:9', '3:2'] as const) {
      const p = planExpand(800, 600, preset);
      expect(p.width).toBeGreaterThanOrEqual(800);
      expect(p.height).toBeGreaterThanOrEqual(600);
    }
  });
});

describe('windowGrid', () => {
  it('covers the canvas with windows inside it', () => {
    const boxes = windowGrid(1300, 700, 512, 256);
    for (const b of boxes) {
      expect(b.x + b.width).toBeLessThanOrEqual(1300);
      expect(b.y + b.height).toBeLessThanOrEqual(700);
    }
    expect(Math.max(...boxes.map((b) => b.x + b.width))).toBe(1300);
    expect(Math.max(...boxes.map((b) => b.y + b.height))).toBe(700);
  });
});
