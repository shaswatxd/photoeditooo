import { describe, it, expect } from 'vitest';
import { LiquifyMesh } from '../../src/core/tools/LiquifyEngine';

const brush = { size: 40, density: 50, pressure: 80 };

const stripes = (w: number, h: number) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      data[i] = x * 6;
      data[i + 1] = y * 6;
      data[i + 3] = 255;
    }
  }
  return { data, width: w, height: h } as ImageData;
};

const blank = (w: number, h: number) =>
  ({ data: new Uint8ClampedArray(w * h * 4), width: w, height: h }) as ImageData;

describe('Liquify fixes', () => {
  it('Push Left moves pixels left when dragging up, as in Photoshop', () => {
    const mesh = new LiquifyMesh(100, 100, 10);
    mesh.applyBrush('push-left', 50, 50, 0, -10, brush);
    const centre = 5 * 11 + 5;
    expect(mesh.dx[centre]).toBeLessThan(0);
    expect(Math.abs(mesh.dy[centre])).toBeLessThan(1e-6);
  });

  it('reports a dirty area that covers every pixel the stroke changed', () => {
    const w = 120;
    const h = 120;
    const src = stripes(w, h);
    const mesh = new LiquifyMesh(w, h, 8);
    const before = blank(w, h);
    mesh.renderWarp(src, before);
    const area = mesh.applyBrush('forward-warp', 60, 60, 12, 5, brush);
    const after = blank(w, h);
    mesh.renderWarp(src, after);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        if (after.data[i] !== before.data[i] || after.data[i + 1] !== before.data[i + 1]) {
          expect(x >= area.x0 && x < area.x1 && y >= area.y0 && y < area.y1).toBe(true);
        }
      }
    }
  });

  it('renders only the given region', () => {
    const w = 64;
    const h = 64;
    const src = stripes(w, h);
    const mesh = new LiquifyMesh(w, h, 8);
    mesh.applyBrush('bloat', 32, 32, 0, 0, brush);
    const dst = blank(w, h);
    mesh.renderWarp(src, dst, { x0: 10, y0: 10, x1: 20, y1: 20 });
    expect(dst.data[(5 * w + 5) * 4 + 3]).toBe(0);
    expect(dst.data[(15 * w + 15) * 4 + 3]).toBe(255);
  });

  it('keeps unselected pixels unchanged', () => {
    const w = 64;
    const h = 64;
    const src = stripes(w, h);
    const mesh = new LiquifyMesh(w, h, 8);
    mesh.applyBrush('forward-warp', 32, 32, 15, 0, { ...brush, size: 60 });
    const keep = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < 32; x++) keep[y * w + x] = 255;
    const dst = blank(w, h);
    mesh.renderWarp(src, dst, undefined, keep);
    let changedOutside = 0;
    let changedInside = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const diff = dst.data[i] !== src.data[i];
        if (x >= 32 && diff) changedOutside++;
        if (x < 32 && diff) changedInside++;
      }
    }
    expect(changedOutside).toBe(0);
    expect(changedInside).toBeGreaterThan(0);
  });

  it('scales a preview-resolution mesh accurately across strip-rendered full-resolution output', () => {
    // 40x40 preview mesh driving an 80x80 full-res layer in 32-row strips
    const mesh = new LiquifyMesh(40, 40, 8);
    mesh.applyBrush('forward-warp', 20, 20, 8, 0, { size: 20, density: 80, pressure: 100 });

    const fw = 80;
    const fh = 80;
    const src = stripes(fw, fh);
    const fullDst = blank(fw, fh);
    mesh.renderScaledStrip(src, fullDst, 0, fh);

    const stripH = 32;
    const strip1 = blank(fw, stripH);
    const strip2 = blank(fw, stripH);
    const strip3 = blank(fw, 16);
    mesh.renderScaledStrip(src, strip1, 0, 32);
    mesh.renderScaledStrip(src, strip2, 32, 64);
    mesh.renderScaledStrip(src, strip3, 64, 80);

    // Strip outputs must match the single-buffer full warp byte-for-byte
    expect(strip1.data).toEqual(fullDst.data.subarray(0, fw * 32 * 4));
    expect(strip2.data).toEqual(fullDst.data.subarray(fw * 32 * 4, fw * 64 * 4));
    expect(strip3.data).toEqual(fullDst.data.subarray(fw * 64 * 4, fw * 80 * 4));
    // Warp actually moved pixels near center (40, 40)
    const c = (40 * fw + 40) * 4;
    expect(fullDst.data[c]).not.toBe(src.data[c]);
  });
});
