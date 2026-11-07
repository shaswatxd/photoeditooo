import { describe, it, expect, afterEach } from 'vitest';
import {
  clampDimensions,
  drainCanvasWarnings,
  getCanvasLimits,
  setCanvasPlatformOverride,
  detectCanvasPlatform,
  canvasBytes,
  CanvasBudgetError,
} from '../../src/utils/canvasHelper';
import { PdfExporter } from '../../src/core/io/PdfExporter';

const IOS_AREA = 16_777_216;
const DESKTOP_AREA = 67_108_864;

afterEach(() => {
  setCanvasPlatformOverride(null);
  drainCanvasWarnings();
});

describe('Platform-aware canvas limits', () => {
  it('detects a desktop runtime when no mobile UA is present', () => {
    // Node has no iOS/Android user agent.
    expect(detectCanvasPlatform()).toBe('desktop');
    expect(getCanvasLimits().maxArea).toBe(DESKTOP_AREA);
  });

  it('clamps to the iOS Safari area cap and reports the resize', () => {
    setCanvasPlatformOverride('ios-webkit');
    const limits = getCanvasLimits();
    expect(limits.maxArea).toBe(IOS_AREA);
    expect(limits.maxDimension).toBe(4096);

    const clamped = clampDimensions(5000, 5000);
    expect(clamped).toEqual({ width: 4096, height: 4096 });
    expect(clamped.width * clamped.height).toBeLessThanOrEqual(IOS_AREA);

    const warnings = drainCanvasWarnings();
    expect(warnings.length).toBe(1);
    expect(warnings[0]).toContain('canvas limit');
    expect(warnings[0]).toContain('ios-webkit');
    expect(warnings[0]).toContain('5000×5000');
  });

  it('leaves a canvas that is exactly at the iOS limit alone', () => {
    setCanvasPlatformOverride('ios-webkit');
    // 4000x4000 = 16,000,000 px, just under the 16,777,216 cap.
    expect(clampDimensions(4000, 4000)).toEqual({ width: 4000, height: 4000 });
    expect(drainCanvasWarnings()).toEqual([]);
  });

  it('keeps a 5000x5000 document on Android', () => {
    setCanvasPlatformOverride('android');
    expect(getCanvasLimits().totalBudgetBytes).toBe(512 * 1024 * 1024);
    expect(clampDimensions(5000, 5000)).toEqual({ width: 5000, height: 5000 });
    expect(drainCanvasWarnings()).toEqual([]);
  });

  it('still clamps oversized documents on desktop', () => {
    setCanvasPlatformOverride('desktop');
    const clamped = clampDimensions(10000, 9000);
    expect(clamped.width * clamped.height).toBeLessThanOrEqual(DESKTOP_AREA);
    expect(drainCanvasWarnings()[0]).toContain('desktop');
  });

  it('caps the per-edge dimension separately from the area', () => {
    setCanvasPlatformOverride('desktop');
    const clamped = clampDimensions(40000, 10);
    expect(clamped.width).toBe(16384);
    expect(clamped.height).toBe(10);
  });

  it('reports canvas bytes for budget arithmetic', () => {
    expect(canvasBytes(1000, 1000)).toBe(4_000_000);
    expect(canvasBytes(0, 0)).toBe(4);
  });

  it('describes a refused buffer in terms a user can act on', () => {
    const error = new CanvasBudgetError(5000, 5000, 256 * 1024 * 1024, 'layer');
    expect(error.name).toBe('CanvasBudgetError');
    expect(error.message).toContain('5000×5000');
    expect(error.message).toContain('95 MB');
    expect(error.message).toContain('256 MB');
    expect(error.message).toContain('Reduce the document size');
  });
});

describe('PDF export without CompressionStream (older iOS Safari)', () => {
  it('falls back to an unfiltered image stream and stays structurally valid', async () => {
    const original = (globalThis as { CompressionStream?: unknown }).CompressionStream;
    delete (globalThis as { CompressionStream?: unknown }).CompressionStream;

    try {
      const bytes = await PdfExporter.encode(
        { width: 8, height: 4, data: new Uint8ClampedArray(8 * 4 * 4).fill(200) },
        { dpi: 72, title: 'iOS' }
      );
      const text = new TextDecoder('latin1').decode(bytes);

      expect(text.startsWith('%PDF-1.4')).toBe(true);
      expect(text).not.toContain('/FlateDecode');
      expect(text).toContain('/Width 8 /Height 4');
      expect(text).toContain('%%EOF');

      // The stream must carry the full raw RGB payload.
      const streamAt = text.indexOf('/Length') + '/Length '.length;
      const declared = Number(text.slice(streamAt).split(' ')[0]);
      expect(declared).toBe(8 * 4 * 3);
    } finally {
      (globalThis as { CompressionStream?: unknown }).CompressionStream = original;
    }
  });
});
