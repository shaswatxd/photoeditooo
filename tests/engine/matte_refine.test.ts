import { describe, it, expect } from 'vitest';
import {
  cleanConfidence,
  corePoint,
  edgeBand,
  keepClickedRegion,
  keepSupportedRegions,
  looksLikePerson,
  maskCrispness,
  mergeConfidence,
  objectScore,
  plausibleObjectMask,
  refineMatte,
} from '../../src/core/ai/MatteRefine';

/** 64x64 scene: dark disc subject (r=16) on a light background. */
function scene(size = 64) {
  const n = size * size;
  const conf = new Float32Array(n);
  const guide = new Float32Array(n);
  const rgba = new Uint8ClampedArray(n * 4);
  const c = size / 2;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = y * size + x;
      const inside = Math.hypot(x + 0.5 - c, y + 0.5 - c) <= 16;
      conf[i] = inside ? 0.95 : 0.05;
      guide[i] = inside ? 0.15 : 0.9;
      const v = Math.round(guide[i] * 255);
      rgba[i * 4] = rgba[i * 4 + 1] = rgba[i * 4 + 2] = v;
      rgba[i * 4 + 3] = 255;
    }
  }
  return { conf, guide, rgba, size };
}

describe('MatteRefine', () => {
  it('drops a hazy island with no confident core', () => {
    const { conf, size } = scene();
    // Haze patch in a corner: above the cut but never confident.
    for (let y = 2; y < 10; y++) for (let x = 2; x < 10; x++) conf[y * size + x] = 0.6;
    const hard = cleanConfidence(conf, size, size)!;
    expect(hard[5 * size + 5]).toBe(0);
    expect(hard[32 * size + 32]).toBe(1);
  });

  it('drops tiny confident specks but keeps the subject', () => {
    const { conf, size } = scene();
    conf[3 * size + 60] = 0.99;
    const hard = cleanConfidence(conf, size, size)!;
    expect(hard[3 * size + 60]).toBe(0);
    expect(hard[32 * size + 32]).toBe(1);
  });

  it('fills a pin-hole inside the subject', () => {
    const { conf, size } = scene();
    conf[32 * size + 32] = 0.1;
    const hard = cleanConfidence(conf, size, size)!;
    expect(hard[32 * size + 32]).toBe(1);
  });

  it('drops broad mid-confidence haze even when it touches the subject', () => {
    const { conf, size } = scene();
    // A 0.65 band glued to the disc's right side and reaching the frame edge.
    for (let y = 28; y < 36; y++) for (let x = 40; x < size; x++) {
      if (conf[y * size + x] < 0.9) conf[y * size + x] = 0.65;
    }
    const hard = cleanConfidence(conf, size, size)!;
    expect(hard[32 * size + 60]).toBe(0); // far end of the haze
    expect(hard[32 * size + 32]).toBe(1);
  });

  it('keeps a real low-confidence gap open but fills a large unsure hole', () => {
    const size = 64;
    const conf = new Float32Array(size * size).fill(0.02);
    // Ring subject from 8..56 with a 16px interior.
    for (let y = 8; y < 56; y++) for (let x = 8; x < 56; x++) conf[y * size + x] = 0.95;
    for (let y = 24; y < 40; y++) for (let x = 24; x < 40; x++) conf[y * size + x] = 0.03;
    const gap = cleanConfidence(conf, size, size)!;
    expect(gap[32 * size + 32]).toBe(0);

    for (let y = 24; y < 40; y++) for (let x = 24; x < 40; x++) conf[y * size + x] = 0.45;
    const unsure = cleanConfidence(conf, size, size)!;
    expect(unsure[32 * size + 32]).toBe(1);
  });

  it('returns null when nothing is confidently subject-sized', () => {
    const conf = new Float32Array(32 * 32).fill(0.1);
    expect(cleanConfidence(conf, 32, 32)).toBeNull();
  });

  it('marks only pixels near the outline as edge band', () => {
    const { conf, size } = scene();
    const hard = cleanConfidence(conf, size, size)!;
    const band = edgeBand(hard, size, size, 3);
    expect(band[32 * size + 32]).toBe(0); // centre
    expect(band[0]).toBe(0); // far background
    expect(band[32 * size + 16]).toBe(1); // on the rim
  });

  it('produces a matte with solid interior, clear background and a tight edge at 4x scale', () => {
    const { conf, guide, size } = scene();
    const big = size * 4;
    const rgba = new Uint8ClampedArray(big * big * 4);
    const c = big / 2;
    for (let y = 0; y < big; y++) {
      for (let x = 0; x < big; x++) {
        const inside = Math.hypot(x + 0.5 - c, y + 0.5 - c) <= 64;
        const v = inside ? 38 : 230;
        const o = (y * big + x) * 4;
        rgba[o] = rgba[o + 1] = rgba[o + 2] = v;
        rgba[o + 3] = 255;
      }
    }
    const alpha = refineMatte(conf, guide, size, size, rgba, big, big)!;
    expect(alpha[c * big + c]).toBe(255);
    expect(alpha[2 * big + 2]).toBe(0);

    // Along a horizontal ray, the soft transition must be at most a few pixels wide.
    let soft = 0;
    for (let x = 0; x < big; x++) {
      const v = alpha[c * big + x];
      if (v > 0 && v < 255) soft++;
    }
    expect(soft).toBeLessThanOrEqual(8);
  });

  it('corePoint lands inside the confident core, even for a bent shape', () => {
    const size = 40;
    const conf = new Float32Array(size * size);
    // L-shape: centroid falls in the empty corner.
    for (let y = 0; y < size; y++) for (let x = 0; x < 6; x++) conf[y * size + x] = 1;
    for (let y = 34; y < size; y++) for (let x = 0; x < size; x++) conf[y * size + x] = 1;
    const p = corePoint(conf, size, size)!;
    const px = Math.floor(p.x * size);
    const py = Math.floor(p.y * size);
    expect(conf[py * size + px]).toBe(1);
    expect(corePoint(new Float32Array(16), 4, 4)).toBeNull();
  });

  it('mergeConfidence keeps the stronger vote per pixel', () => {
    const merged = mergeConfidence(new Float32Array([0.9, 0.1, 0.4]), new Float32Array([0.2, 0.8, 0.4]));
    expect(Array.from(merged).map((v) => +v.toFixed(2))).toEqual([0.9, 0.8, 0.4]);
  });

  it('objectScore prefers a centred object over a mask hugging the frame', () => {
    const size = 50;
    const object = new Float32Array(size * size);
    for (let y = 15; y < 35; y++) for (let x = 15; x < 35; x++) object[y * size + x] = 1;
    const backdrop = new Float32Array(size * size).fill(1);
    for (let y = 15; y < 35; y++) for (let x = 15; x < 35; x++) backdrop[y * size + x] = 0;
    expect(objectScore(object, size, size)).toBeGreaterThan(0);
    expect(objectScore(backdrop, size, size)).toBe(-1);
    expect(objectScore(new Float32Array(size * size), size, size)).toBe(-1);
    expect(plausibleObjectMask(0.95)).toBe(false);

    // Same shape, but the model was only half-sure everywhere: a guess, not an object.
    const hazy = object.map((v) => (v ? 0.6 : 0.3));
    expect(objectScore(hazy, size, size)).toBe(-1);
  });

  it('objectScore rejects a mask that runs along the bottom and a side (table, floor)', () => {
    const size = 50;
    const table = new Float32Array(size * size);
    for (let y = 35; y < size; y++) for (let x = 0; x < size; x++) table[y * size + x] = 1;
    expect(objectScore(table, size, size)).toBe(-1);

    // A figure standing on the bottom edge but clear of the sides is fine.
    const figure = new Float32Array(size * size);
    for (let y = 20; y < size; y++) for (let x = 18; x < 32; x++) figure[y * size + x] = 1;
    expect(objectScore(figure, size, size)).toBeGreaterThan(0);
  });

  it('maskCrispness separates clear-cut masks from hazy ones', () => {
    const crisp = new Float32Array(100).fill(0);
    crisp.fill(1, 0, 40);
    const hazy = new Float32Array(100).fill(0);
    hazy.fill(0.6, 0, 40);
    expect(maskCrispness(crisp)).toBe(1);
    expect(maskCrispness(hazy)).toBeLessThanOrEqual(0.5); // well under MERGE_CRISPNESS
  });

  it('looksLikePerson needs a face or a very sure, crisp mask', () => {
    const vague = new Float32Array(100).fill(0);
    vague.fill(0.7, 0, 50); // person model misfiring on a fruit
    expect(looksLikePerson(vague, 0)).toBe(false);
    expect(looksLikePerson(vague, 1)).toBe(true);

    const sure = new Float32Array(100).fill(0);
    sure.fill(0.98, 0, 50); // someone photographed from behind
    expect(looksLikePerson(sure, 0)).toBe(true);
  });
});

describe('keepClickedRegion', () => {
  // Two confident squares: left (x 2..7) and right (x 22..27), rows 2..7.
  const w = 32;
  const h = 10;
  const conf = new Float32Array(w * h);
  for (let y = 2; y < 8; y++) {
    for (let x = 2; x < 8; x++) conf[y * w + x] = 0.95;
    for (let x = 22; x < 28; x++) conf[y * w + x] = 0.95;
  }
  const at = (m: Float32Array, x: number, y: number) => m[y * w + x];

  it('keeps only the clicked object', () => {
    const out = keepClickedRegion(conf, w, h, 4.5 / w, 4.5 / h)!;
    expect(at(out, 4, 4)).toBeCloseTo(0.95);
    expect(at(out, 24, 4)).toBe(0);
  });

  it('snaps to the nearest object when the click lands just outside', () => {
    const out = keepClickedRegion(conf, w, h, 20.5 / w, 4.5 / h)!;
    expect(at(out, 24, 4)).toBeCloseTo(0.95);
    expect(at(out, 4, 4)).toBe(0);
  });

  it('returns null when nothing confident is near the click', () => {
    expect(keepClickedRegion(conf, w, h, 15 / w, 4.5 / h)).toBeNull();
    expect(keepClickedRegion(new Float32Array(w * h), w, h, 0.5, 0.5)).toBeNull();
  });
});

describe('keepSupportedRegions', () => {
  it('drops regions the second model does not see', () => {
    const w = 32;
    const h = 10;
    const conf = new Float32Array(w * h);
    const support = new Float32Array(w * h);
    for (let y = 2; y < 8; y++) {
      for (let x = 2; x < 8; x++) { conf[y * w + x] = 0.9; support[y * w + x] = 0.9; } // person
      for (let x = 22; x < 28; x++) conf[y * w + x] = 0.9; // wall blob
    }
    const out = keepSupportedRegions(conf, w, h, support, w, h);
    expect(out[4 * w + 4]).toBeCloseTo(0.9);
    expect(out[4 * w + 24]).toBe(0);
  });

  it('keeps everything when nothing is backed, rather than erase it all', () => {
    const conf = new Float32Array(16).fill(0.9);
    expect(keepSupportedRegions(conf, 4, 4, new Float32Array(4), 2, 2)).toBe(conf);
  });
});
