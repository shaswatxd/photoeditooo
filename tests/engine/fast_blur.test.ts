import { describe, expect, it } from 'vitest';
import { depthBlur } from '../../src/core/ai/depthMaps';
import { Convolution } from '../../src/core/filters/Convolution';

const noise = (n: number) => {
  let seed = 7;
  return Uint8ClampedArray.from({ length: n }, () => (seed = (seed * 48271) % 2147483647) & 255);
};

/** Every pixel of the disc added up, as the filter is defined. */
function discByHand(src: Uint8ClampedArray, w: number, h: number, r: number) {
  const out = new Uint8ClampedArray(src.length);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      for (let c = 0; c < 4; c++) {
        let sum = 0;
        let count = 0;
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const nx = x + dx;
            const ny = y + dy;
            if (dx * dx + dy * dy > r * r || nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            sum += src[(ny * w + nx) * 4 + c];
            count++;
          }
        out[(y * w + x) * 4 + c] = Math.round(sum / count);
      }
  return out;
}

/** The box blur one line and one channel at a time, as it is defined. */
function boxByHand(src: Float32Array, w: number, h: number, r: number) {
  let a = new Float32Array(src);
  for (let pass = 0; pass < 6; pass++) {
    const b = new Float32Array(src.length);
    const across = pass % 2 === 0;
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        for (let c = 0; c < 4; c++) {
          let sum = 0;
          for (let k = -r; k <= r; k++) {
            const nx = across ? Math.min(w - 1, Math.max(0, x + k)) : x;
            const ny = across ? y : Math.min(h - 1, Math.max(0, y + k));
            sum += a[(ny * w + nx) * 4 + c];
          }
          b[(y * w + x) * 4 + c] = sum / (2 * r + 1);
        }
    a = b;
  }
  return a;
}

describe('fast blurs give the defined result', () => {
  it.each([
    [23, 17, 1],
    [23, 17, 6],
    [9, 31, 12],
    [5, 4, 30],
  ])('lens blur %i x %i, radius %i', (w, h, r) => {
    const src = noise(w * h * 4);
    const image = { data: new Uint8ClampedArray(src), width: w, height: h } as ImageData;
    Convolution.applyLensBlur(image, r, 0);
    expect(image.data).toEqual(discByHand(src, w, h, r));
  });

  it('depth blur, on images smaller and larger than its reach', () => {
    for (const [w, h] of [[29, 21], [6, 5]]) {
      const src = noise(w * h * 4).map((v, i) => (i % 4 === 3 ? 255 : v));
      const radius = 14;
      const expected = boxByHand(Float32Array.from(src), w, h, Math.round(radius / Math.sqrt(3)));
      const got = depthBlur(src, w, h, new Float32Array(w * h).fill(1), radius);
      for (let i = 0; i < got.length; i++) expect(Math.abs(got[i] - expected[i])).toBeLessThan(0.51);
    }
  });
});
