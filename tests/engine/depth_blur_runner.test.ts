import { afterEach, describe, expect, it, vi } from 'vitest';
import { blurAmountMap, blurByDepth, depthBlur, normalizeDepth, resizeMap } from '../../src/core/ai/depthMaps';
import { runDepthBlur } from '../../src/core/workers/DepthBlurRunner';

const width = 24;
const height = 16;
const job = () => ({
  rgba: Uint8ClampedArray.from({ length: width * height * 4 }, (_, i) => (i % 4 === 3 ? 255 : (i * 37) % 256)),
  width,
  height,
  depth: { raw: Float32Array.from({ length: 6 * 4 }, (_, i) => i % 6), width: 6, height: 4 },
  focus: 0,
  radius: 5,
});

afterEach(() => vi.unstubAllGlobals());

describe('depth blur job', () => {
  it('gives the same pixels as its separate steps', () => {
    const j = job();
    const near = resizeMap(normalizeDepth(j.depth.raw), 6, 4, width, height);
    expect(blurByDepth(j)).toEqual(depthBlur(j.rgba, width, height, blurAmountMap(near, 1), 5));
  });

  it('still blurs, with the caller’s pixels intact, when the worker fails', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const terminate = vi.fn();
    vi.stubGlobal(
      'Worker',
      class {
        onerror: ((e: { message: string }) => void) | null = null;
        terminate = terminate;
        postMessage() {
          queueMicrotask(() => this.onerror?.({ message: 'blocked' }));
        }
      }
    );
    const j = job();
    const before = j.rgba.slice();
    expect(await runDepthBlur(j)).toEqual(blurByDepth(job()));
    expect(j.rgba).toEqual(before);
    expect(terminate).toHaveBeenCalledOnce();
  });
});
