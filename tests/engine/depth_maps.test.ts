import { describe, expect, it } from 'vitest';
import { blurAmountMap, depthBlur, depthInputSize, normalizeDepth, resizeMap, skyConfidence } from '../../src/core/ai/depthMaps';

describe('depthInputSize', () => {
  it('keeps the aspect with sides that are multiples of 14', () => {
    const s = depthInputSize(1920, 1280);
    expect(s.width).toBe(518);
    expect(s.width % 14).toBe(0);
    expect(s.height % 14).toBe(0);
    expect(Math.abs(s.width / s.height - 1.5)).toBeLessThan(0.05);
  });
});

describe('skyConfidence', () => {
  const w = 20;
  const h = 20;
  it('takes far pixels connected to the top, not far pockets lower down', () => {
    const raw = new Float32Array(w * h).fill(5);
    for (let y = 0; y < 6; y++) for (let x = 0; x < w; x++) raw[y * w + x] = 0; // sky
    for (let y = 14; y < 17; y++) for (let x = 2; x < 5; x++) raw[y * w + x] = 0; // dark hole, not sky
    const conf = skyConfidence(raw, w, h)!;
    expect(conf[2 * w + 10]).toBe(1);
    expect(conf[15 * w + 3]).toBe(0);
    expect(conf[10 * w + 10]).toBe(0);
  });

  it('finds no sky when nothing is far, like a room', () => {
    const raw = new Float32Array(w * h);
    for (let i = 0; i < raw.length; i++) raw[i] = 1 + (i % w) / w;
    expect(skyConfidence(raw, w, h)).toBeNull();
  });
});

describe('depth helpers', () => {
  it('normalizes to 0..1', () => {
    expect(Array.from(normalizeDepth(new Float32Array([2, 4, 6])))).toEqual([0, 0.5, 1]);
  });

  it('resizes a map without going out of range', () => {
    const out = resizeMap(new Float32Array([0, 1, 0, 1]), 2, 2, 4, 4);
    expect(out.length).toBe(16);
    expect(Math.min(...out)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...out)).toBeLessThanOrEqual(1);
  });

  it('keeps the focus depth sharp and blurs far from it', () => {
    const amount = blurAmountMap(new Float32Array([1, 0.98, 0.5, 0]), 1);
    expect(amount[0]).toBe(0);
    expect(amount[1]).toBe(0);
    expect(amount[2]).toBeGreaterThan(0.5);
    expect(amount[3]).toBe(1);
  });

  it('leaves pixels with no blur untouched and blurs the rest', () => {
    const w = 16;
    const h = 4;
    const rgba = new Uint8ClampedArray(w * h * 4);
    for (let i = 0; i < w * h; i++) rgba.set([(i % w) % 2 ? 255 : 0, 0, 0, 255], i * 4);
    const amount = new Float32Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 8; x < w; x++) amount[y * w + x] = 1;
    const out = depthBlur(rgba, w, h, amount, 6);
    expect(out[(1 * w + 1) * 4]).toBe(255);
    expect(out[(1 * w + 2) * 4]).toBe(0);
    const v = out[(1 * w + 12) * 4];
    expect(v).toBeGreaterThan(60);
    expect(v).toBeLessThan(200);
    expect(out[(1 * w + 12) * 4 + 3]).toBe(255);
  });
});
