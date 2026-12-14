import { beforeEach, describe, expect, it, vi } from 'vitest';
import { takeToolTip } from '../../src/components/common/firstTimeTips';

describe('first-time tool tips', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    });
  });

  it('shows a tool tip once, then never again', () => {
    expect(takeToolTip('brush')).toMatch(/Texture/);
    expect(takeToolTip('brush')).toBeNull();
    expect(takeToolTip('remove-object')).toMatch(/Brush/);
  });

  it('has no tip for other tools', () => {
    expect(takeToolTip('move')).toBeNull();
  });
});
