import { describe, it, expect } from 'vitest';
import {
  applyFilterToPixels,
  applyJobToPixels,
  runFilterRequest,
  ImageJobRequest,
} from '../../src/core/workers/filterJob';
import { FilterRunner } from '../../src/core/workers/FilterRunner';

function solid(width: number, height: number, rgba: [number, number, number, number]) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = rgba[0];
    data[i + 1] = rgba[1];
    data[i + 2] = rgba[2];
    data[i + 3] = rgba[3];
  }
  return data;
}

describe('Filter job pipeline', () => {
  it('posterizes to the requested number of tonal steps', () => {
    const pixels = solid(2, 1, [200, 100, 60, 255]);
    applyFilterToPixels(pixels, 2, 1, 'posterize', { posterizeLevels: 2 });

    expect(pixels[0]).toBe(255);
    expect(pixels[1]).toBe(0);
    expect(pixels[2]).toBe(0);
    expect(pixels[3]).toBe(255);
  });

  it('solarizes only channels above the threshold', () => {
    const pixels = solid(1, 1, [200, 100, 140, 255]);
    applyFilterToPixels(pixels, 1, 1, 'solarize', { solarizeThreshold: 128 });

    expect(pixels[0]).toBe(55);
    expect(pixels[1]).toBe(100);
    expect(pixels[2]).toBe(115);
  });

  it('flattens each mosaic cell to a uniform block', () => {
    const width = 4;
    const height = 4;
    const pixels = new Uint8ClampedArray(width * height * 4);
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = (y * width + x) * 4;
        const value = x < 2 ? 0 : 255;
        pixels[i] = value;
        pixels[i + 1] = value;
        pixels[i + 2] = value;
        pixels[i + 3] = 255;
      }
    }

    applyFilterToPixels(pixels, width, height, 'mosaic', { mosaicSize: 4 });

    // Every pixel in the 4x4 cell must now hold the same averaged value.
    const first = pixels[0];
    for (let i = 0; i < pixels.length; i += 4) {
      expect(pixels[i]).toBe(first);
    }
  });

  it('rejects unknown filters instead of silently doing nothing', () => {
    const pixels = solid(1, 1, [0, 0, 0, 255]);
    expect(() =>
      applyFilterToPixels(pixels, 1, 1, 'not-a-filter' as any, {})
    ).toThrow('Unknown filter');
  });

  it('runs a request and returns the transformed buffer with a duration', () => {
    const pixels = solid(2, 2, [200, 100, 60, 255]);
    const request: ImageJobRequest = {
      id: 'job-1',
      width: 2,
      height: 2,
      buffer: pixels.slice().buffer,
      job: { kind: 'filter', filter: 'posterize', params: { posterizeLevels: 2 } },
    };

    const result = runFilterRequest(request);
    const output = new Uint8ClampedArray(result.buffer);

    expect(result.id).toBe('job-1');
    expect(result.durationMs).toBeGreaterThanOrEqual(0);
    expect(output[0]).toBe(255);
    expect(output[1]).toBe(0);
  });
});

describe('Adjustment jobs', () => {
  it('routes pro adjustments through the same job pipeline', () => {
    const pixels = solid(1, 1, [100, 100, 100, 255]);

    applyJobToPixels(pixels, 1, 1, {
      kind: 'adjustments',
      adjustments: {
        exposure: 50,
        contrast: 0,
        highlights: 0,
        shadows: 0,
        brightness: 0,
        temperature: 0,
        tint: 0,
        vibrance: 0,
        saturation: 0,
        hue: 0,
      },
    });

    // +50 exposure doubles the signal
    expect(pixels[0]).toBeGreaterThan(150);
    expect(pixels[3]).toBe(255);
  });

  it('leaves pixels untouched for a no-op adjustment', () => {
    const pixels = solid(1, 1, [77, 88, 99, 255]);
    const original = Uint8ClampedArray.from(pixels);

    applyJobToPixels(pixels, 1, 1, {
      kind: 'adjustments',
      adjustments: {
        exposure: 0,
        contrast: 0,
        highlights: 0,
        shadows: 0,
        brightness: 0,
        temperature: 0,
        tint: 0,
        vibrance: 0,
        saturation: 0,
        hue: 0,
      },
    });

    expect(Array.from(pixels)).toEqual(Array.from(original));
  });
});
describe('Filter runner fallback', () => {
  it('reports worker support honestly in this environment', () => {
    // Node has no Worker/DOM URL.createObjectURL: the runner must say so.
    expect(FilterRunner.isWorkerSupported()).toBe(false);
  });

  it('filters synchronously without mutating the caller buffer', async () => {
    const runner = new FilterRunner();
    const pixels = solid(2, 1, [200, 100, 60, 255]);
    const original = Uint8ClampedArray.from(pixels);

    const result = await runner.run(pixels, 2, 1, {
      kind: 'filter',
      filter: 'posterize',
      params: { posterizeLevels: 2 },
    });

    expect(result.usedWorker).toBe(false);
    expect(Array.from(pixels)).toEqual(Array.from(original));
    expect(result.pixels[0]).toBe(255);
  });

  it('leaves the buffer untouched when a filter throws', async () => {
    const runner = new FilterRunner();
    const pixels = solid(1, 1, [10, 20, 30, 255]);

    await expect(
      runner.run(pixels, 1, 1, { kind: 'filter', filter: 'nope' as any, params: {} })
    ).rejects.toThrow('Unknown filter');

    expect(pixels[0]).toBe(10);
  });
});

describe('Worker preference (Settings → Performance)', () => {
  it('honours the worker toggle and still applies the filter', async () => {
    const runner = new FilterRunner();
    expect(runner.isWorkerEnabled()).toBe(true);

    runner.setWorkerEnabled(false);
    expect(runner.isWorkerEnabled()).toBe(false);

    const pixels = solid(1, 1, [200, 100, 60, 255]);
    const result = await runner.run(pixels, 1, 1, {
      kind: 'filter',
      filter: 'posterize',
      params: { posterizeLevels: 2 },
    });

    expect(result.usedWorker).toBe(false);
    expect(result.pixels[0]).toBe(255);
  });
});