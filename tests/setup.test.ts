import { describe, it, expect } from 'vitest';
import { Point, Rect, ToolType, BlendMode } from '../src/types/editor';

describe('Project Setup and Environment', () => {
  it('should verify basic test execution and math sanity', () => {
    const p: Point = { x: 10, y: 25 };
    const r: Rect = { x: 0, y: 0, width: 100, height: 200 };
    expect(p.x + p.y).toBe(35);
    expect(r.width * r.height).toBe(20000);
  });

  it('should define basic tool types and blend modes', () => {
    const tool: ToolType = 'brush';
    const blend: BlendMode = 'source-over';
    expect(tool).toBe('brush');
    expect(blend).toBe('source-over');
  });
});
