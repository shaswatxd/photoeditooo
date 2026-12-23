import { describe, expect, it } from 'vitest';
import { hasWebGpu, prefersSmallDownloads } from '../../src/core/gpu/webgpuSupport';
import { isUsableDepth } from '../../src/core/ai/DepthEstimator';

const nav = (adapter: unknown) => ({ gpu: { requestAdapter: async () => adapter as never } });

describe('WebGPU support', () => {
  it('needs a real adapter with the features asked for', async () => {
    const f16 = { features: new Set(['shader-f16']) };
    expect(await hasWebGpu([], {})).toBe(false);
    expect(await hasWebGpu([], nav(null))).toBe(false);
    expect(await hasWebGpu([], nav({}))).toBe(true);
    expect(await hasWebGpu(['shader-f16'], nav(f16))).toBe(true);
    expect(await hasWebGpu(['shader-f16'], nav({ features: new Set() }))).toBe(false);
    expect(await hasWebGpu([], nav({ info: { isFallbackAdapter: true } }))).toBe(false);
    expect(await hasWebGpu([], { gpu: { requestAdapter: () => Promise.reject(new Error('lost')) } })).toBe(false);
  });

  it('keeps phones, tablets and data saver on the small model', () => {
    expect(prefersSmallDownloads({ userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/140' })).toBe(false);
    expect(prefersSmallDownloads({ userAgent: 'Mozilla/5.0 (Macintosh)', maxTouchPoints: 0 })).toBe(false);
    expect(prefersSmallDownloads({ userAgent: 'Mozilla/5.0 (Macintosh)', maxTouchPoints: 5 })).toBe(true);
    expect(prefersSmallDownloads({ userAgent: 'Mozilla/5.0 (Linux; Android 15) Mobile' })).toBe(true);
    expect(prefersSmallDownloads({ connection: { saveData: true } })).toBe(true);
    expect(prefersSmallDownloads({ connection: { downlink: 3.5 } })).toBe(true);
    expect(prefersSmallDownloads({ connection: { downlink: 10 } })).toBe(false);
  });

  it('rejects broken depth output', () => {
    expect(isUsableDepth(new Float32Array([0, 1, 2]))).toBe(true);
    expect(isUsableDepth(new Float32Array([0, NaN, 2]))).toBe(false);
    expect(isUsableDepth(new Float32Array([3, 3, 3]))).toBe(false);
  });
});
