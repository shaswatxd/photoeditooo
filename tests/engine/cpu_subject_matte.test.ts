import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCanvas } from '../../src/utils/canvasHelper';
import { Layer } from '../../src/core/Layer';
import type { RawAlphaMask } from '../../src/core/ai/MediaPipeSegmenter';

const cpu = vi.hoisted(() => ({ run: vi.fn() }));

vi.mock('../../src/core/ai/CpuSelfieSegmenter', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/core/ai/CpuSelfieSegmenter')>()),
  segmentPersonOnCpu: cpu.run,
}));

import { resizeConfidence, SELFIE_SIZE, toModelInput } from '../../src/core/ai/CpuSelfieSegmenter';
import {
  mediaPipeAvailable,
  segmentAtPoints,
  segmentSubject,
  detectFaces,
} from '../../src/core/ai/MediaPipeSegmenter';
import { computeSubjectMatte } from '../../src/core/ai/SubjectMatte';

const W = 120;
const H = 90;

/** A canvas element for code that calls document.createElement('canvas'). */
function fakeCanvasElement() {
  const make = (w: number, h: number) => {
    const saved = globalThis.document;
    // createCanvas builds its headless mock only when there is no document.
    delete (globalThis as { document?: unknown }).document;
    try {
      return createCanvas(w, h) as unknown as { getContext: (...a: unknown[]) => unknown; _buffer?: unknown };
    } finally {
      (globalThis as { document?: unknown }).document = saved;
    }
  };
  let width = 1;
  let height = 1;
  let inner = make(1, 1);
  return {
    get width() {
      return width;
    },
    set width(v: number) {
      width = v;
      inner = make(width, height);
    },
    get height() {
      return height;
    },
    set height(v: number) {
      height = v;
      inner = make(width, height);
    },
    get _buffer() {
      return inner._buffer;
    },
    getContext: (...args: unknown[]) => inner.getContext(...args),
  };
}

/** A photo-like layer: warm backdrop with a darker oval "person" in the middle. */
function portraitLayer(): Layer {
  const layer = new Layer({ name: 'Photo', width: W, height: H });
  const img = layer.ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const inside = ((x - W / 2) / 30) ** 2 + ((y - H / 2) / 35) ** 2 <= 1;
      img.data.set(inside ? [110, 70, 50, 255] : [250, 210, 120, 255], i);
    }
  }
  layer.ctx.putImageData(img, 0, 0);
  return layer;
}

/** What the person model says: sure inside the oval, sure outside of it. */
function personMask(width: number, height: number, inside = 0.98, outside = 0.01): RawAlphaMask {
  const alpha = new Float32Array(width * height);
  let sum = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const v = ((x - width / 2) / 30) ** 2 + ((y - height / 2) / 35) ** 2 <= 1 ? inside : outside;
      alpha[y * width + x] = v;
      sum += v;
    }
  }
  return { alpha, width, height, engine: 'selfie', coverage: sum / alpha.length };
}

describe('subject matte without WebGL', () => {
  let layer: Layer;

  beforeEach(() => {
    layer = portraitLayer();
    (globalThis as { document?: unknown }).document = { createElement: () => fakeCanvasElement() };
    cpu.run.mockReset();
  });

  afterEach(() => {
    delete (globalThis as { document?: unknown }).document;
  });

  it('skips MediaPipe at once when it cannot run', async () => {
    expect(mediaPipeAvailable()).toBe(false);
    const canvas = fakeCanvasElement() as unknown as HTMLCanvasElement;
    await expect(segmentSubject(canvas, 'selfie')).rejects.toThrow(/WebGL/);
    await expect(detectFaces(canvas)).rejects.toThrow(/WebGL/);
    await expect(segmentAtPoints(canvas, [{ x: 0.5, y: 0.5 }])).rejects.toThrow(/WebGL/);
  });

  it('cuts the person out with the CPU model instead of the rough fallback', async () => {
    cpu.run.mockImplementation(async (canvas: HTMLCanvasElement) => personMask(canvas.width, canvas.height));
    const matte = await computeSubjectMatte(layer);
    expect(cpu.run).toHaveBeenCalledTimes(1);
    expect(matte).not.toBeNull();
    expect(matte!.width).toBe(W);
    expect(matte!.height).toBe(H);
    // Solid where the person is (no holes), clear where the backdrop is.
    for (let y = H / 2 - 20; y <= H / 2 + 20; y += 5) {
      for (let x = W / 2 - 15; x <= W / 2 + 15; x += 5)
        expect(matte!.alpha[y * W + x]).toBeGreaterThanOrEqual(200);
    }
    for (const [x, y] of [
      [2, 2],
      [W - 3, 2],
      [2, H - 3],
      [W - 3, H - 3],
      [8, H / 2],
    ]) {
      expect(matte!.alpha[y * W + x]).toBeLessThan(40);
    }
  });

  it('leaves a photo with no clear person to the classic pass', async () => {
    // A hazy, unsure person mask is what the model gives for a product shot.
    cpu.run.mockImplementation(async (canvas: HTMLCanvasElement) =>
      personMask(canvas.width, canvas.height, 0.55, 0.3)
    );
    await expect(computeSubjectMatte(layer)).rejects.toThrow(/unavailable/);
  });

  it('leaves the photo to the classic pass when the CPU runtime cannot start either', async () => {
    cpu.run.mockRejectedValue(new Error('no wasm'));
    await expect(computeSubjectMatte(layer)).rejects.toThrow(/unavailable/);
  });
});

describe('CPU selfie model input and output', () => {
  it('feeds RGB in 0..1 with channels last and drops alpha', () => {
    const rgba = new Uint8ClampedArray(SELFIE_SIZE * SELFIE_SIZE * 4);
    rgba.set([255, 0, 51, 7], 0);
    rgba.set([0, 102, 255, 255], 4);
    const input = toModelInput(rgba);
    expect(input.length).toBe(SELFIE_SIZE * SELFIE_SIZE * 3);
    expect(Array.from(input.slice(0, 6)).map((v) => +v.toFixed(3))).toEqual([1, 0, 0.2, 0, 0.4, 1]);
  });

  it('rejects an image of the wrong size', () => {
    expect(() => toModelInput(new Uint8ClampedArray(16))).toThrow();
  });

  it('resizes the confidence map to the photo and clamps it', () => {
    const src = new Float32Array([0, 1, 1, 0, -0.2, 1.4, 0.5, 0.5]); // 4×2
    const same = resizeConfidence(src, 4, 2, 4, 2);
    expect(Array.from(same.alpha)).toEqual([0, 1, 1, 0, 0, 1, 0.5, 0.5]);
    expect(same.coverage).toBeCloseTo(4 / 8);

    const flat = resizeConfidence(new Float32Array(4).fill(0.75), 2, 2, 9, 5);
    expect(flat.alpha.length).toBe(45);
    expect(flat.alpha.every((v) => Math.abs(v - 0.75) < 1e-6)).toBe(true);
    expect(flat.coverage).toBeCloseTo(0.75);

    const up = resizeConfidence(new Float32Array([0, 1]), 2, 1, 4, 1);
    expect(Array.from(up.alpha)).toEqual([0, 0.25, 0.75, 1]);
  });
});
