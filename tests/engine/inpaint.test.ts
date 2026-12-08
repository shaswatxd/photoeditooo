import { describe, it, expect } from 'vitest';
import { inpaint } from '../../src/core/filters/inpaint';

/** Vertical stripes, 4 px black / 4 px white, with a square hole punched out. */
function stripes(w: number, h: number, hx: number, hy: number, hs: number) {
  const data = new Uint8ClampedArray(w * h * 4);
  const hole = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = Math.floor(x / 4) % 2 ? 255 : 0;
      const i = (y * w + x) * 4;
      data.set([v, v, v, 255], i);
      if (x >= hx && x < hx + hs && y >= hy && y < hy + hs) {
        hole[y * w + x] = 1;
        data.set([128, 128, 128, 255], i); // the "object" to remove
      }
    }
  return { data, hole };
}

/** Share of hole pixels that are clearly black or white, and share matching the true stripe. */
function stripeScore(data: Uint8ClampedArray, hole: Uint8Array, w: number) {
  let crisp = 0, correct = 0, n = 0;
  for (let p = 0; p < hole.length; p++) {
    if (!hole[p]) continue;
    const v = data[p * 4];
    const x = p % w;
    const truth = Math.floor(x / 4) % 2 ? 255 : 0;
    if (v < 60 || v > 195) crisp++;
    if (Math.abs(v - truth) < 70) correct++;
    n++;
  }
  return { crisp: crisp / n, correct: correct / n };
}

describe('inpaint', () => {
  it('continues a striped texture through the hole instead of smudging it gray', () => {
    const w = 96, h = 64;
    const { data, hole } = stripes(w, h, 40, 22, 16);
    expect(inpaint(data, w, h, hole)).toBe(true);
    const s = stripeScore(data, hole, w);
    expect(s.crisp).toBeGreaterThan(0.7);
    expect(s.correct).toBeGreaterThan(0.7);
  });

  it('fills a smooth gradient smoothly', () => {
    const w = 80, h = 60;
    const data = new Uint8ClampedArray(w * h * 4);
    const hole = new Uint8Array(w * h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = Math.round((x / (w - 1)) * 255);
        data.set([v, v, v, 255], (y * w + x) * 4);
        if (x >= 30 && x < 46 && y >= 20 && y < 36) {
          hole[y * w + x] = 1;
          data.set([255, 0, 0, 255], (y * w + x) * 4);
        }
      }
    inpaint(data, w, h, hole);
    let worst = 0;
    for (let p = 0; p < hole.length; p++) {
      if (!hole[p]) continue;
      const x = p % w;
      const expected = (x / (w - 1)) * 255;
      worst = Math.max(worst, Math.abs(data[p * 4] - expected));
      expect(data[p * 4 + 1]).toBe(data[p * 4]); // no red left behind
    }
    expect(worst).toBeLessThan(40);
  });

  it('leaves pixels outside the hole untouched', () => {
    const w = 64, h = 48;
    const { data, hole } = stripes(w, h, 24, 16, 12);
    const before = data.slice();
    inpaint(data, w, h, hole);
    for (let p = 0; p < hole.length; p++) {
      if (hole[p]) continue;
      expect(data[p * 4]).toBe(before[p * 4]);
    }
  });

  it('returns false when there is no hole', () => {
    const data = new Uint8ClampedArray(16 * 16 * 4).fill(255);
    expect(inpaint(data, 16, 16, new Uint8Array(256))).toBe(false);
  });

  it('fills a large hole in a large image in reasonable time', () => {
    const w = 900, h = 600;
    const { data, hole } = stripes(w, h, 380, 220, 140);
    const t = performance.now();
    inpaint(data, w, h, hole);
    expect(performance.now() - t).toBeLessThan(15000);
    expect(stripeScore(data, hole, w).crisp).toBeGreaterThan(0.6);
  });
});
