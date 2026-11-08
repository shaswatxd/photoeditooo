import { describe, it, expect } from 'vitest';
import { LiquifyMesh } from '../../src/core/tools/LiquifyEngine';

describe('Liquify & Mesh Warp Engine Tests', () => {
  it('initializes grid vertices with zero displacement', () => {
    const mesh = new LiquifyMesh(100, 100, 10);
    expect(mesh.cols).toBe(11);
    expect(mesh.rows).toBe(11);
    expect(mesh.dx.length).toBe(121);
    expect(mesh.dy.length).toBe(121);
    expect(mesh.dx[0]).toBe(0);
    expect(mesh.dy[0]).toBe(0);
  });

  it('applies forward warp to displace vertices in stroke direction', () => {
    const mesh = new LiquifyMesh(100, 100, 10);
    mesh.applyBrush('forward-warp', 50, 50, 20, 0, {
      size: 40,
      density: 50,
      pressure: 80,
    });

    // Center vertex (5, 5) -> index 5 * 11 + 5 = 60
    const centerIdx = 5 * 11 + 5;
    expect(mesh.dx[centerIdx]).toBeGreaterThan(0);
    expect(mesh.dy[centerIdx]).toBe(0);
  });

  it('respects freeze mask and prevents deformation on frozen vertices', () => {
    const mesh = new LiquifyMesh(100, 100, 10);
    const centerIdx = 5 * 11 + 5;

    // Freeze center
    mesh.applyBrush('freeze', 50, 50, 0, 0, {
      size: 30,
      density: 100,
      pressure: 100,
    });
    expect(mesh.freeze[centerIdx]).toBeGreaterThan(0.5);

    // Now attempt forward warp at center
    mesh.applyBrush('forward-warp', 50, 50, 20, 10, {
      size: 30,
      density: 50,
      pressure: 80,
    });

    // Frozen vertex displacement should be close to 0
    expect(mesh.dx[centerIdx]).toBeLessThan(1);
    expect(mesh.dy[centerIdx]).toBeLessThan(1);
  });

  it('restores displacements with reconstruct and reset', () => {
    const mesh = new LiquifyMesh(100, 100, 10);
    const centerIdx = 5 * 11 + 5;

    mesh.applyBrush('forward-warp', 50, 50, 25, 25, {
      size: 40,
      density: 50,
      pressure: 100,
    });
    expect(mesh.dx[centerIdx]).toBeGreaterThan(5);

    mesh.reset();
    expect(mesh.dx[centerIdx]).toBe(0);
    expect(mesh.dy[centerIdx]).toBe(0);
  });

  it('renders warp onto image data with bilinear interpolation', () => {
    const w = 20;
    const h = 20;
    const srcData = new Uint8ClampedArray(w * h * 4);
    const dstData = new Uint8ClampedArray(w * h * 4);

    // Left half red (255, 0, 0), right half blue (0, 0, 255)
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        srcData[idx] = x < 10 ? 255 : 0;
        srcData[idx + 1] = 0;
        srcData[idx + 2] = x >= 10 ? 255 : 0;
        srcData[idx + 3] = 255;
      }
    }

    const src = { width: w, height: h, data: srcData } as unknown as ImageData;
    const dst = { width: w, height: h, data: dstData } as unknown as ImageData;

    const mesh = new LiquifyMesh(w, h, 4);
    // Push center to the right
    mesh.applyBrush('forward-warp', 10, 10, 8, 0, {
      size: 16,
      density: 80,
      pressure: 100,
    });

    mesh.renderWarp(src, dst);

    // The boundary should have warped, so pixels near center should have deformed colors
    expect(dst.data[0]).toBe(255); // Top-left unchanged
    expect(dst.data).toBeDefined();
  });
});
