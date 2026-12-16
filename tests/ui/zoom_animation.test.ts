import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { zoomViewTo, stopViewAnimation } from '../../src/components/viewport/viewAnimation';

type FrameCallback = (time: number) => void;

describe('animated zoom', () => {
  let frames: FrameCallback[] = [];
  let clock = 1000;

  beforeEach(() => {
    frames = [];
    clock = 1000;
    vi.stubGlobal('window', {
      innerWidth: 1440,
      innerHeight: 900,
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal('requestAnimationFrame', (cb: FrameCallback) => {
      frames.push(cb);
      return frames.length;
    });
    vi.stubGlobal('cancelAnimationFrame', () => {});
    vi.spyOn(performance, 'now').mockImplementation(() => clock);
    useEditorStore.setState({ zoom: 0.74, pan: { x: 0, y: 0 } });
  });

  afterEach(() => {
    stopViewAnimation();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  /** Runs the queued frames, handing each a timestamp from another clock. */
  function runFrames(frameTimestamp: number, step: number): void {
    while (frames.length) {
      const cb = frames.shift()!;
      clock += step;
      cb(frameTimestamp);
      const { zoom } = useEditorStore.getState();
      expect(Number.isFinite(zoom)).toBe(true);
      expect(zoom).toBeGreaterThanOrEqual(0.74);
      expect(zoom).toBeLessThanOrEqual(1);
    }
  }

  it('stays between the start and end zoom when frame timestamps lag far behind', () => {
    zoomViewTo(1);
    runFrames(-1e7, 20);
    expect(useEditorStore.getState().zoom).toBeCloseTo(1, 5);
  });

  it('does not step backwards when the first frame is stamped before the zoom started', () => {
    zoomViewTo(1);
    runFrames(clock - 8, 20);
    expect(useEditorStore.getState().zoom).toBeCloseTo(1, 5);
  });
});
