import { describe, expect, it } from 'vitest';
import { GPU_FILTERS, runGpuFilter, setGpuFiltersEnabled } from '../../src/core/gpu/gpuFilters';
import { FilterRunner } from '../../src/core/workers/FilterRunner';
import { applyFilterToPixels } from '../../src/core/workers/filterJob';

describe('GPU filters', () => {
  const w = 12;
  const h = 8;
  const px = new Uint8ClampedArray(w * h * 4);
  for (let i = 0; i < px.length; i++) px[i] = (i * 37) % 256;

  it('covers only the slow disc filters', () => {
    expect([...GPU_FILTERS].sort()).toEqual(['lens-blur', 'surface-blur']);
  });

  it('declines without WebGPU, or when switched off, so the CPU runs', async () => {
    expect(await runGpuFilter(px, w, h, 'lens-blur', { blurRadius: 3 })).toBeNull();
    setGpuFiltersEnabled(false);
    expect(await runGpuFilter(px, w, h, 'lens-blur', { blurRadius: 3 })).toBeNull();
    setGpuFiltersEnabled(true);
    expect(await runGpuFilter(px, w, h, 'mosaic', {})).toBeNull();
  });

  it('FilterRunner falls back to the CPU result for a GPU filter', async () => {
    const runner = new FilterRunner();
    runner.setWorkerEnabled(false);
    const result = await runner.run(px, w, h, { kind: 'filter', filter: 'lens-blur', params: { blurRadius: 3 } });
    const expected = px.slice();
    applyFilterToPixels(expected, w, h, 'lens-blur', { blurRadius: 3 });
    expect(result.usedGpu).toBeFalsy();
    expect(Array.from(result.pixels)).toEqual(Array.from(expected));
  });
});
