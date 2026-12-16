import { describe, it, expect } from 'vitest';
import { aspectLabel } from '../../src/utils/aspectLabel';

describe('aspectLabel', () => {
  it('names common ratios', () => {
    expect(aspectLabel(1080, 1080)).toBe('1:1');
    expect(aspectLabel(1080, 1920)).toBe('9:16');
    expect(aspectLabel(1920, 1080)).toBe('16:9');
    expect(aspectLabel(1500, 500)).toBe('3:1');
    expect(aspectLabel(2550, 3300)).toBe('17:22');
  });

  it('gives no label when the ratio has no short name', () => {
    expect(aspectLabel(2480, 3508)).toBeNull();
    expect(aspectLabel(1170, 2532)).toBeNull();
  });

  it('rejects sizes that are not positive whole numbers', () => {
    expect(aspectLabel(0, 100)).toBeNull();
    expect(aspectLabel(-4, 3)).toBeNull();
    expect(aspectLabel(1.5, 1)).toBeNull();
  });
});
