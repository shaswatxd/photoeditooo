import { describe, expect, it } from 'vitest';
import { canRunDepth } from '../../src/core/ai/DepthEstimator';

describe('canRunDepth', () => {
  it('skips phones with under 4 GB and runs elsewhere', () => {
    expect(canRunDepth({ deviceMemory: 2 })).toBe(false);
    expect(canRunDepth({ deviceMemory: 4 })).toBe(true);
    expect(canRunDepth({})).toBe(true);
  });
});
