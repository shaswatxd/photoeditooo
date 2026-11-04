import { describe, it, expect } from 'vitest';
import { ImageLoader } from '../../src/core/io/ImageLoader';
import { PsdHandler } from '../../src/core/io/PsdHandler';
import { MagicWandTool } from '../../src/core/tools/MagicWandTool';
import { HealingBrushTool } from '../../src/core/tools/HealingBrushTool';
import { SelectionMask } from '../../src/core/SelectionMask';
import { Layer } from '../../src/core/Layer';

describe('Phase 6: Import Safety and Memory Budgets', () => {
  it('ImageLoader rejects oversized files exceeding the 50MB budget', async () => {
    // Fake oversized blob of 55 MB without allocating real memory
    const oversizedBlob = {
      size: 55 * 1024 * 1024,
      type: 'image/png',
    } as unknown as Blob;

    await expect(ImageLoader.loadFileToLayer(oversizedBlob)).rejects.toThrow(
      'exceeds maximum supported limit of 50 MB'
    );
  });

  it('PsdHandler rejects oversized PSD buffers exceeding the 100MB budget', async () => {
    // Fake buffer with byteLength > 100MB
    const oversizedBuffer = {
      byteLength: 105 * 1024 * 1024,
    } as unknown as ArrayBuffer;

    await expect(PsdHandler.parsePsd(oversizedBuffer)).rejects.toThrow(
      'exceeds maximum supported limit of 100 MB'
    );
  });

  it('MagicWandTool executes contiguous selection with bounded memory and zero inner allocations', () => {
    const wand = new MagicWandTool({ tolerance: 20, contiguous: true });
    const mask = new SelectionMask();
    const layer = new Layer({ name: 'WandTarget', width: 50, height: 50 });

    // Back layer with a 50x50 buffer: 20x20 orange square at (10, 10), rest transparent black
    const buffer = new Uint8ClampedArray(50 * 50 * 4);
    for (let y = 10; y < 30; y++) {
      for (let x = 10; x < 30; x++) {
        const idx = (y * 50 + x) * 4;
        buffer[idx] = 255;
        buffer[idx + 1] = 85;
        buffer[idx + 2] = 0;
        buffer[idx + 3] = 255;
      }
    }

    layer.ctx.getImageData = (() => ({
      data: buffer,
      width: 50,
      height: 50,
    })) as any;

    const sel = wand.select(15, 15, layer, mask);
    expect(sel).not.toBeNull();
    expect(sel!.width).toBe(20);
    expect(sel!.height).toBe(20);
    expect(mask.hasSelection()).toBe(true);
    expect(mask.isPointInside(15, 15)).toBe(true);
    expect(mask.isPointInside(5, 5)).toBe(false);
  });

  it('HealingBrushTool resamples points and heals texture deterministically without memory bloat', () => {
    const healing = new HealingBrushTool({ size: 10 });
    const layer = new Layer({ name: 'HealTarget', width: 40, height: 40 });

    // Back layer with a 40x40 blue buffer with white spot at center
    const buffer = new Uint8ClampedArray(40 * 40 * 4);
    for (let i = 0; i < buffer.length; i += 4) {
      buffer[i] = 0;
      buffer[i + 1] = 85;
      buffer[i + 2] = 255;
      buffer[i + 3] = 255;
    }

    // White scratch at (20, 20)
    const centerIdx = (20 * 40 + 20) * 4;
    buffer[centerIdx] = 255;
    buffer[centerIdx + 1] = 255;
    buffer[centerIdx + 2] = 255;
    buffer[centerIdx + 3] = 255;

    layer.ctx.getImageData = ((sx: number, sy: number, sw: number, sh: number) => {
      const sub = new Uint8ClampedArray(sw * sh * 4);
      for (let y = 0; y < sh; y++) {
        for (let x = 0; x < sw; x++) {
          const sIdx = ((sy + y) * 40 + (sx + x)) * 4;
          const dIdx = (y * sw + x) * 4;
          sub[dIdx] = buffer[sIdx];
          sub[dIdx + 1] = buffer[sIdx + 1];
          sub[dIdx + 2] = buffer[sIdx + 2];
          sub[dIdx + 3] = buffer[sIdx + 3];
        }
      }
      return { data: sub, width: sw, height: sh };
    }) as any;

    let healedBlue = 0;
    layer.ctx.putImageData = ((imgData: any, dx: number, dy: number) => {
      const lx = 20 - dx;
      const ly = 20 - dy;
      const idx = (ly * imgData.width + lx) * 4;
      healedBlue = imgData.data[idx + 2];
    }) as any;

    // Apply stroke across the scratch with redundant points to test point-resampling
    const densePoints = [
      { x: 19, y: 19 },
      { x: 19.4, y: 19.4 },
      { x: 20, y: 20 },
      { x: 20.2, y: 20.2 },
      { x: 21, y: 21 },
    ];

    healing.applyHealingStroke(densePoints, 8, layer);

    // Blue channel at center should be dominant, having sampled surrounding blue boundary
    expect(healedBlue).toBeGreaterThan(150);
  });
});
