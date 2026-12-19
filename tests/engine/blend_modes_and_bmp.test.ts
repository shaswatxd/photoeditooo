import { describe, it, expect } from 'vitest';
import {
  CUSTOM_BLEND_MODES,
  blendImageData,
  isCustomBlendMode,
} from '../../src/core/blendModes';
import { BmpEncoder } from '../../src/core/io/BmpEncoder';
import { SUPPORTED_BLEND_MODES } from '../../src/core/io/ProjectSerializer';
import { canvasToPsdBlendMode, psdToCanvasBlendMode } from '../../src/core/io/PsdHandler';
import { toPsdEffects } from '../../src/core/io/psdExportMeta';
import type { BlendMode } from '../../src/types/editor';

function makeImg(w: number, h: number, pixels: number[]): ImageData {
  return {
    width: w,
    height: h,
    data: new Uint8ClampedArray(pixels),
    colorSpace: 'srgb',
  } as ImageData;
}

describe('Custom Photoshop blend modes (11 non-native modes)', () => {
  it('registers all 27 blend modes in serializer and PSD round-trip', () => {
    expect(SUPPORTED_BLEND_MODES.length).toBe(27);
    expect(CUSTOM_BLEND_MODES.length).toBe(11);

    for (const mode of SUPPORTED_BLEND_MODES as BlendMode[]) {
      const psdMode = canvasToPsdBlendMode(mode);
      const back = psdToCanvasBlendMode(psdMode);
      expect(back).toBe(mode);
    }

    for (const mode of CUSTOM_BLEND_MODES) {
      expect(isCustomBlendMode(mode)).toBe(true);
      expect(SUPPORTED_BLEND_MODES).toContain(mode);
    }
    expect(isCustomBlendMode('multiply')).toBe(false);
    expect(isCustomBlendMode('source-over')).toBe(false);
  });

  it('computes separable custom blend formulas accurately for opaque pixels', () => {
    const run = (mode: (typeof CUSTOM_BLEND_MODES)[number], dstRgba: number[], srcRgba: number[]) => {
      const dst = makeImg(1, 1, dstRgba);
      const src = makeImg(1, 1, srcRgba);
      blendImageData(dst, src, mode, 1);
      return Array.from(dst.data);
    };

    // linear-burn: clamp(cb + cs - 1)
    expect(run('linear-burn', [200, 100, 50, 255], [100, 200, 100, 255])).toEqual([45, 45, 0, 255]);
    // linear-dodge: clamp(cb + cs)
    expect(run('linear-dodge', [200, 100, 50, 255], [100, 50, 20, 255])).toEqual([255, 150, 70, 255]);
    // subtract: clamp(cb - cs)
    expect(run('subtract', [200, 100, 50, 255], [50, 120, 20, 255])).toEqual([150, 0, 30, 255]);
    // divide: cs == 0 => 255, else clamp(cb / cs)
    expect(run('divide', [128, 128, 64, 255], [0, 255, 128, 255])).toEqual([255, 128, 128, 255]);
    // hard-mix: cb + cs >= 1 => 255 else 0
    expect(run('hard-mix', [127, 128, 200, 255], [127, 128, 100, 255])).toEqual([0, 255, 255, 255]);
    // linear-light: clamp(cb + 2*cs - 1)
    expect(run('linear-light', [128, 128, 128, 255], [255, 0, 128, 255])).toEqual([255, 0, 129, 255]);
    // pin-light: cs < 0.5 ? min(cb, 2*cs) : max(cb, 2*cs - 1)
    expect(run('pin-light', [200, 50, 120, 255], [64, 200, 128, 255])).toEqual([128, 145, 120, 255]);
    // vivid-light: cs <= 0.5 burn / cs > 0.5 dodge (128/255 > 0.5 => (128/255)/(2*127/255)*255 = 128.5 -> 129)
    expect(run('vivid-light', [128, 128, 128, 255], [0, 255, 128, 255])).toEqual([0, 255, 129, 255]);
  });

  it('chooses whole color by total channel sum for darker-color and lighter-color', () => {
    const darkerDst = makeImg(1, 1, [200, 200, 200, 255]);
    const darkerSrc = makeImg(1, 1, [255, 10, 10, 255]); // sum 275 < 600
    blendImageData(darkerDst, darkerSrc, 'darker-color', 1);
    expect(Array.from(darkerDst.data)).toEqual([255, 10, 10, 255]);

    const lighterDst = makeImg(1, 1, [255, 10, 10, 255]);
    const lighterSrc = makeImg(1, 1, [200, 200, 200, 255]); // sum 600 > 275
    blendImageData(lighterDst, lighterSrc, 'lighter-color', 1);
    expect(Array.from(lighterDst.data)).toEqual([200, 200, 200, 255]);
  });

  it('composites semi-transparent pixels cleanly using Porter-Duff alpha math', () => {
    const dst = makeImg(1, 1, [0, 0, 0, 0]);
    const src = makeImg(1, 1, [120, 180, 240, 255]);
    blendImageData(dst, src, 'linear-burn', 0.5);
    expect(Array.from(dst.data)).toEqual([120, 180, 240, 128]);
  });

  it('renders dissolve deterministically for identical coordinates', () => {
    const pixels = Array(8 * 8 * 4).fill(200);
    const dst1 = makeImg(8, 8, Array(8 * 8 * 4).fill(0));
    const dst2 = makeImg(8, 8, Array(8 * 8 * 4).fill(0));
    const src = makeImg(8, 8, pixels);

    blendImageData(dst1, src, 'dissolve', 0.5, 12, 34);
    blendImageData(dst2, src, 'dissolve', 0.5, 12, 34);
    expect(Array.from(dst1.data)).toEqual(Array.from(dst2.data));

    let opaqueCount = 0;
    for (let i = 3; i < dst1.data.length; i += 4) {
      if (dst1.data[i] === 255) opaqueCount++;
    }
    expect(opaqueCount).toBeGreaterThan(10);
    expect(opaqueCount).toBeLessThan(54);
  });
});

describe('PSD effects export for new styles and custom blend modes', () => {
  it('exports innerGlow, satin, bevelEmboss, and mapped colorOverlay blend mode', () => {
    const effects = toPsdEffects({
      innerGlow: { enabled: true, color: '#ffff99', blur: 10, opacity: 0.75 },
      satin: { enabled: true, color: '#112233', blur: 12, distance: 8, angle: 45, opacity: 0.5 },
      bevelEmboss: {
        enabled: true,
        size: 6,
        depth: 120,
        angle: 135,
        highlightColor: '#ffffff',
        highlightOpacity: 0.8,
        shadowColor: '#000000',
        shadowOpacity: 0.6,
      },
      colorOverlay: { enabled: true, color: '#ff0000', opacity: 0.9, blendMode: 'linear-dodge' },
    });

    expect(effects?.innerGlow?.enabled).toBe(true);
    expect(effects?.satin?.enabled).toBe(true);
    expect(effects?.bevel?.enabled).toBe(true);
    expect(effects?.solidFill?.[0]?.blendMode).toBe('linear dodge');
  });
});

describe('BmpEncoder', () => {
  it('encodes valid 32-bit BGRA BMP with bottom-up rows and DPI header', () => {
    // 2x2: top row red, blue; bottom row green, transparent white
    const bytes = BmpEncoder.encode(
      {
        width: 2,
        height: 2,
        data: new Uint8ClampedArray([
          255, 0, 0, 255,     0, 0, 255, 255,
          0, 255, 0, 255,     255, 255, 255, 128,
        ]),
      },
      { dpi: 300, alpha: true }
    );

    const view = new DataView(bytes.buffer);
    expect(bytes[0]).toBe(0x42); // 'B'
    expect(bytes[1]).toBe(0x4d); // 'M'
    expect(view.getUint32(2, true)).toBe(54 + 2 * 2 * 4);
    expect(view.getUint32(10, true)).toBe(54);
    expect(view.getInt32(18, true)).toBe(2);
    expect(view.getInt32(22, true)).toBe(2);
    expect(view.getUint16(28, true)).toBe(32);
    expect(view.getInt32(38, true)).toBe(Math.round(300 / 0.0254));

    // Bottom row comes first in BMP: green (0,255,0,255) -> BGRA (0,255,0,255)
    expect(Array.from(bytes.slice(54, 58))).toEqual([0, 255, 0, 255]);
    // Top row comes second: red (255,0,0,255) -> BGRA (0,0,255,255)
    expect(Array.from(bytes.slice(62, 66))).toEqual([0, 0, 255, 255]);
  });

  it('pads 24-bit BGR rows to 4-byte boundaries and flattens alpha onto white', () => {
    const bytes = BmpEncoder.encode(
      {
        width: 1,
        height: 1,
        data: new Uint8ClampedArray([0, 0, 0, 0]),
      },
      { alpha: false }
    );

    const view = new DataView(bytes.buffer);
    expect(view.getUint16(28, true)).toBe(24);
    // 1 pixel * 3 bytes = 3 -> padded to 4 bytes
    expect(view.getUint32(34, true)).toBe(4);
    expect(bytes.length).toBe(58);
    expect(Array.from(bytes.slice(54, 57))).toEqual([255, 255, 255]);
  });
});
