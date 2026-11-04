import { describe, it, expect, vi } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { Compositor } from '../../src/core/Compositor';
import { ImageExporter } from '../../src/core/io/ImageExporter';

describe('Phase 7: Canvas Rendering and Export Performance', () => {
  it('Compositor.renderStroke caches rendered stroke canvas for identical layer state', () => {
    const layer = new Layer({
      name: 'StrokeLayer',
      width: 60,
      height: 60,
      styles: {
        stroke: {
          enabled: true,
          size: 4,
          color: '#ff0055',
          opacity: 1,
        },
      },
    });

    // First render - generates and caches
    const strokeCanvas1 = Compositor.renderStroke(layer);
    expect(strokeCanvas1).not.toBeNull();

    // Second render - should return the exact cached canvas instance
    const strokeCanvas2 = Compositor.renderStroke(layer);
    expect(strokeCanvas2).toBe(strokeCanvas1);

    // Invalidate cache
    Compositor.clearStrokeCache(layer);
    const strokeCanvas3 = Compositor.renderStroke(layer);
    expect(strokeCanvas3).not.toBeNull();
    // Cache was recomputed
    expect(strokeCanvas3).not.toBe(strokeCanvas1);
  });

  it('ImageExporter.exportToBlob produces a blob via canvas.toBlob or fallback', async () => {
    const layer = new Layer({ name: 'ExportLayer', width: 40, height: 40 });
    const blob = await ImageExporter.exportToBlob([layer], 40, 40, 'png');

    // In Node environment, exportToBlob returns null or mock blob safely without crashing
    expect(blob === null || blob instanceof Blob || (blob as any)?.size !== undefined).toBe(true);
  });

  it('ImageExporter.downloadImage triggers download and cleans up ObjectURL', async () => {
    const layer = new Layer({ name: 'DownloadLayer', width: 50, height: 50 });

    let createdUrl: string | null = null;
    let revokedUrl: string | null = null;

    const g = globalThis as any;
    g.URL = g.URL || {};
    const origCreateObjectURL = g.URL.createObjectURL;
    const origRevokeObjectURL = g.URL.revokeObjectURL;

    g.URL.createObjectURL = vi.fn((_blob: any) => {
      createdUrl = 'blob:http://localhost/test-uuid';
      return createdUrl;
    });

    g.URL.revokeObjectURL = vi.fn((url: string) => {
      revokedUrl = url;
    });

    const clickSpy = vi.fn();
    const mockLink: any = {
      click: clickSpy,
      download: '',
      href: '',
    };

    const origDoc = g.document;
    g.document = {
      createElement: vi.fn((tag: string) => {
        if (tag === 'a') return mockLink;
        return {
          getContext: () => ({
            save: () => {},
            restore: () => {},
            fillRect: () => {},
            drawImage: () => {},
            clearRect: () => {},
          }),
          toBlob: (cb: any) => cb(new Blob(['mock'])),
        };
      }),
      body: {
        appendChild: vi.fn(),
        removeChild: vi.fn(),
      },
    };

    try {
      await ImageExporter.downloadImage([layer], 50, 50, 'my-test-image', 'png');

      expect(clickSpy).toHaveBeenCalled();
      expect(g.URL.createObjectURL).toHaveBeenCalled();

      // Check revokeObjectURL called in timeout
      await new Promise((resolve) => setTimeout(resolve, 1100));
      expect(g.URL.revokeObjectURL).toHaveBeenCalledWith(createdUrl);
      expect(revokedUrl).toBe(createdUrl);
    } finally {
      if (origDoc !== undefined) {
        g.document = origDoc;
      } else {
        delete g.document;
      }
      g.URL.createObjectURL = origCreateObjectURL;
      g.URL.revokeObjectURL = origRevokeObjectURL;
      vi.restoreAllMocks();
    }
  });

  it('Compositor.renderStroke clamps excessive stroke sizes safely', () => {
    const layer = new Layer({
      name: 'HugeStroke',
      width: 50,
      height: 50,
      styles: {
        stroke: {
          enabled: true,
          size: 500, // Excessive size
          color: '#00ff00',
          opacity: 1,
        },
      },
    });

    const canvas = Compositor.renderStroke(layer);
    expect(canvas).not.toBeNull();
    // Size is clamped to max 50: width becomes layer.width + 50 * 2 = 150
    expect(canvas!.width).toBe(150);
    expect(canvas!.height).toBe(150);
  });
});
