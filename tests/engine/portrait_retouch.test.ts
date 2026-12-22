import { describe, expect, it } from 'vitest';
import { retouchPortrait } from '../../src/core/filters/portraitRetouch';

function noisySkin(w: number, h: number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(w * h * 4);
  let seed = 7;
  const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 30;
  for (let i = 0; i < w * h; i++) rgba.set([190 + rand(), 140 + rand(), 120 + rand(), 255], i * 4);
  return rgba;
}

const variance = (rgba: Uint8ClampedArray, from: number, to: number) => {
  let sum = 0;
  let sq = 0;
  for (let i = from; i < to; i++) {
    sum += rgba[i * 4];
    sq += rgba[i * 4] ** 2;
  }
  const n = to - from;
  return sq / n - (sum / n) ** 2;
};

describe('retouchPortrait', () => {
  const w = 64;
  const h = 64;
  const rgba = noisySkin(w, h);

  it('changes nothing outside the skin or with all settings at zero', () => {
    const none = new Float32Array(w * h);
    expect(retouchPortrait(rgba, w, h, none, { smooth: 80, tone: 80, brighten: 80 })).toEqual(rgba);
    const skin = new Float32Array(w * h).fill(1);
    expect(retouchPortrait(rgba, w, h, skin, { smooth: 0, tone: 0, brighten: 0 })).toEqual(rgba);
  });

  it('smooths blotchy skin and brightens it', () => {
    const skin = new Float32Array(w * h).fill(1);
    const out = retouchPortrait(rgba, w, h, skin, { smooth: 80, tone: 0, brighten: 60 });
    expect(variance(out, 0, w * h)).toBeLessThan(variance(rgba, 0, w * h) * 0.7);
    let before = 0;
    let after = 0;
    for (let i = 0; i < w * h; i++) {
      before += rgba[i * 4 + 1];
      after += out[i * 4 + 1];
    }
    expect(after).toBeGreaterThan(before);
  });

  it('keeps alpha as it was', () => {
    const skin = new Float32Array(w * h).fill(1);
    const out = retouchPortrait(rgba, w, h, skin, { smooth: 50, tone: 50, brighten: 50 });
    for (let i = 0; i < w * h; i++) expect(out[i * 4 + 3]).toBe(255);
  });
});
