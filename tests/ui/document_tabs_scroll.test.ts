import { describe, it, expect } from 'vitest';
import { scrollTabIntoView } from '../../src/components/viewport/DocumentTabs';

function box(left: number, right: number) {
  return { left, right, top: 0, bottom: 20, width: right - left, height: 20, x: left, y: 0, toJSON: () => ({}) };
}

function strip(scrollLeft: number) {
  const calls: number[] = [];
  const el = {
    getBoundingClientRect: () => box(0, 300),
    scrollLeft,
    scrollTo: (opts: ScrollToOptions) => calls.push(opts.left ?? NaN),
  } as unknown as HTMLElement;
  return { el, calls };
}

function tab(left: number, right: number) {
  return { getBoundingClientRect: () => box(left, right) } as unknown as HTMLElement;
}

describe('document tab strip', () => {
  it('scrolls right to show a new tab past the right edge', () => {
    const { el, calls } = strip(100);
    scrollTabIntoView(el, tab(320, 420));
    expect(calls).toEqual([100 + 120 + 24]);
  });

  it('scrolls left to show a tab hidden on the left', () => {
    const { el, calls } = strip(200);
    scrollTabIntoView(el, tab(-50, 50));
    expect(calls).toEqual([200 - 50 - 24]);
  });

  it('leaves the strip alone when the tab is already visible', () => {
    const { el, calls } = strip(0);
    scrollTabIntoView(el, tab(40, 140));
    expect(calls).toEqual([]);
  });
});
