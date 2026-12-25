import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { limitAiJob } from '../../src/core/ai/aiWorkerLimit';
import { prefetchEngine } from '../../src/core/ai/modelCache';

describe('AI that stops answering', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('ends a download that brings nothing more', async () => {
    vi.stubGlobal('fetch', async (_url: string, { signal }: RequestInit) =>
      new Response(
        new ReadableStream({
          start(stream) {
            stream.enqueue(new Uint8Array(10));
            signal!.addEventListener('abort', () => stream.error(signal!.reason));
          },
        })
      )
    );
    const seen: number[] = [];
    const failed = expect(prefetchEngine('/stalled.wasm', (n) => seen.push(n))).rejects.toThrow('The download stopped');
    await vi.advanceTimersByTimeAsync(31_000);
    await failed;
    expect(seen).toEqual([10]);
  });

  it('ends a job without an answer, and leaves a finished one alone', async () => {
    const stop = vi.fn();
    const failed = expect(limitAiJob(new Promise(() => undefined), stop, 1000)).rejects.toThrow('stopped answering');
    await vi.advanceTimersByTimeAsync(1000);
    await failed;
    expect(stop).toHaveBeenCalledOnce();
    expect(await limitAiJob(Promise.resolve(5), stop, 1000)).toBe(5);
    await vi.advanceTimersByTimeAsync(2000);
    expect(stop).toHaveBeenCalledOnce();
  });
});
