import { describe, it, expect } from 'vitest';
import { TouchTapGesture } from '../../src/core/tools/TouchTapGesture';

describe('multi-finger tap gestures', () => {
  it('a quick two-finger tap means undo', () => {
    const g = new TouchTapGesture();
    g.down(1, 100, 100, 0);
    g.down(2, 200, 100, 40);
    expect(g.up(1, 120)).toBeNull();
    expect(g.up(2, 140)).toBe('undo');
  });

  it('a quick three-finger tap means redo', () => {
    const g = new TouchTapGesture();
    g.down(1, 100, 100, 0);
    g.down(2, 150, 100, 20);
    g.down(3, 200, 100, 40);
    g.up(1, 120);
    g.up(2, 130);
    expect(g.up(3, 150)).toBe('redo');
  });

  it('a single-finger tap does nothing', () => {
    const g = new TouchTapGesture();
    g.down(1, 100, 100, 0);
    expect(g.up(1, 80)).toBeNull();
  });

  it('pinch-zoom and two-finger pan are not taps', () => {
    const g = new TouchTapGesture();
    g.down(1, 100, 100, 0);
    g.down(2, 200, 100, 30);
    g.move(2, 260, 100);
    g.up(1, 150);
    expect(g.up(2, 160)).toBeNull();
  });

  it('a slow press is not a tap', () => {
    const g = new TouchTapGesture();
    g.down(1, 100, 100, 0);
    g.down(2, 200, 100, 30);
    g.up(1, 600);
    expect(g.up(2, 620)).toBeNull();
  });

  it('a second finger joining a stroke late is not a tap', () => {
    const g = new TouchTapGesture();
    g.down(1, 100, 100, 0);
    g.down(2, 200, 100, 500);
    g.up(2, 560);
    expect(g.up(1, 600)).toBeNull();
  });

  it('small finger jitter still counts as a tap', () => {
    const g = new TouchTapGesture();
    g.down(1, 100, 100, 0);
    g.down(2, 200, 100, 30);
    g.move(1, 104, 103);
    g.up(1, 120);
    expect(g.up(2, 130)).toBe('undo');
  });

  it('a cancelled gesture never fires, and the next tap still works', () => {
    const g = new TouchTapGesture();
    g.down(1, 100, 100, 0);
    g.down(2, 200, 100, 30);
    g.cancel();
    expect(g.up(1, 100)).toBeNull();
    expect(g.up(2, 110)).toBeNull();

    g.down(3, 100, 100, 1000);
    g.down(4, 200, 100, 1030);
    g.up(3, 1100);
    expect(g.up(4, 1110)).toBe('undo');
  });
});
