import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { PsdHandler } from '../../src/core/io/PsdHandler';
import { collectPsdTransferBuffers, PsdWorkerRunner } from '../../src/core/workers/PsdWorkerRunner';
import type { Psd } from 'ag-psd';

describe('PSD worker offloading', () => {
  it('collectPsdTransferBuffers collects unique layer, mask, and composite ArrayBuffers', () => {
    const sharedBuf = new Uint8ClampedArray(16);
    const maskBuf = new Uint8ClampedArray(16);
    const childBuf = new Uint8ClampedArray(16);

    const psd: Psd = {
      width: 2,
      height: 2,
      imageData: { width: 2, height: 2, data: sharedBuf } as unknown as ImageData,
      children: [
        {
          name: 'Layer 1',
          imageData: { width: 2, height: 2, data: sharedBuf } as unknown as ImageData,
          mask: {
            imageData: { width: 2, height: 2, data: maskBuf } as unknown as ImageData,
          },
        },
        {
          name: 'Group',
          children: [
            {
              name: 'Nested',
              imageData: { width: 2, height: 2, data: childBuf } as unknown as ImageData,
            },
          ],
        },
      ],
    };

    const buffers = collectPsdTransferBuffers(psd);
    expect(buffers).toHaveLength(3);
    expect(buffers).toContain(sharedBuf.buffer);
    expect(buffers).toContain(maskBuf.buffer);
    expect(buffers).toContain(childBuf.buffer);
  });

  it('round-trips a multi-layer PSD through exportToBlobAsync and parsePsd with worker fallback', async () => {
    const bg = new Layer({ name: 'Background', width: 32, height: 32 });
    bg.ctx.fillStyle = '#336699';
    bg.ctx.fillRect(0, 0, 32, 32);

    const top = new Layer({ name: 'Overlay', width: 32, height: 32, opacity: 0.75 });
    top.addMask(true);

    const exported = await PsdHandler.exportToBlobAsync(32, 32, [bg, top]);
    expect(exported.blob.size).toBeGreaterThan(26);

    const arrayBuffer = await exported.blob.arrayBuffer();
    const parsed = await PsdHandler.parsePsd(arrayBuffer);
    expect(parsed.width).toBe(32);
    expect(parsed.height).toBe(32);
    expect(parsed.layers.length).toBeGreaterThanOrEqual(2);
    expect(parsed.layers.map((l) => l.name)).toContain('Background');
    expect(parsed.layers.map((l) => l.name)).toContain('Overlay');
  });

  it('PsdWorkerRunner falls back cleanly when worker is disabled', async () => {
    const runner = new PsdWorkerRunner();
    runner.setWorkerEnabled(false);

    const psd: Psd = {
      width: 8,
      height: 8,
      children: [
        {
          name: 'Plain',
          left: 0,
          top: 0,
          right: 8,
          bottom: 8,
          imageData: { width: 8, height: 8, data: new Uint8ClampedArray(8 * 8 * 4) } as unknown as ImageData,
        },
      ],
    };

    const encoded = await runner.encode(psd);
    expect(encoded.usedWorker).toBe(false);
    expect(encoded.buffer.byteLength).toBeGreaterThan(26);

    const decoded = await runner.parse(encoded.buffer);
    expect(decoded.usedWorker).toBe(false);
    expect(decoded.psd.width).toBe(8);
    expect(decoded.psd.height).toBe(8);
  });
});
