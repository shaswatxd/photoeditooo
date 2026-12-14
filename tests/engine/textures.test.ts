import { describe, expect, it } from 'vitest';
import { renderTexture, TEXTURES } from '../../src/core/textures';

const render = (kind: (typeof TEXTURES)[number]['kind'], seed = 1, w = 300, h = 200) => {
  const d = new Uint8ClampedArray(w * h * 4);
  renderTexture(d, w, h, { kind, scale: 1, contrast: 0.6, seed });
  return d;
};

describe('textures', () => {
  for (const t of TEXTURES) {
    it(`${t.label} stays around neutral gray, opaque and gray`, () => {
      const d = render(t.kind);
      let sum = 0, spread = 0;
      for (let i = 0; i < d.length; i += 4) {
        expect(d[i]).toBe(d[i + 1]);
        expect(d[i + 3]).toBe(255);
        sum += d[i];
        spread += Math.abs(d[i] - 128);
      }
      const n = d.length / 4;
      // Neutral on average, so Overlay / Soft light do not shift the photo's tone…
      expect(Math.abs(sum / n - 128)).toBeLessThan(18);
      // …but with visible detail.
      expect(spread / n).toBeGreaterThan(1.5);
    });
  }

  it('repeats a pattern for one seed and changes it for another', () => {
    expect(render('paper', 3)).toEqual(render('paper', 3));
    expect(render('paper', 3)).not.toEqual(render('paper', 4));
  });

  it('tiles fine detail on large outputs without changing the look', () => {
    // Above the tile threshold the fine layers repeat every 512 px.
    const w = 1200, h = 500;
    const d = new Uint8ClampedArray(w * h * 4);
    renderTexture(d, w, h, { kind: 'grain', scale: 1, contrast: 0.6, seed: 2 });
    let mean = 0;
    for (let i = 0; i < d.length; i += 4) mean += d[i];
    expect(Math.abs(mean / (w * h) - 128)).toBeLessThan(3);
    expect(d[(10 * w + 10) * 4]).toBe(d[(10 * w + 10 + 512) * 4]);
  });
});
