import { describe, expect, it } from 'vitest';
import { extractLargestEmbeddedJpeg, rawOrientation } from '../../src/core/io/rawImport';
import { getRawSource, hasRawSource, rememberRawSource } from '../../src/core/io/rawSources';
import { autoGain, DEFAULT_DEVELOP, developRaw, downsampleLinear, LinearImage } from '../../src/core/filters/rawDevelop';

/** A minimal JPEG-like stream with one frame marker, SOS, data and EOI. */
function jpeg(sof: number, payload: number): number[] {
  return [0xff, 0xd8, 0xff, 0xc4, 0x00, 0x04, 0, 0, 0xff, sof, 0x00, 0x04, 0, 0, 0xff, 0xda, 0x00, 0x02, ...new Array(payload).fill(0x11), 0xff, 0xd9];
}

describe('embedded preview', () => {
  it('skips lossless JPEG sensor data, which browsers cannot show', () => {
    const bytes = new Uint8Array([...jpeg(0xc0, 50), 0, 0, ...jpeg(0xc3, 500)]);
    const found = extractLargestEmbeddedJpeg(bytes)!;
    expect(found.length).toBe(jpeg(0xc0, 50).length);
  });
});

describe('rawOrientation', () => {
  const tiff = (little: boolean, orientation: number) => {
    const b = new Uint8Array(32);
    const v = new DataView(b.buffer);
    b.set(little ? [0x49, 0x49] : [0x4d, 0x4d]);
    v.setUint16(2, 42, little);
    v.setUint32(4, 8, little);
    v.setUint16(8, 1, little);
    v.setUint16(10, 0x0112, little);
    v.setUint16(12, 3, little);
    v.setUint32(14, 1, little);
    v.setUint16(18, orientation, little);
    return b;
  };
  it('reads the orientation tag in either byte order', () => {
    expect(rawOrientation(tiff(true, 8))).toBe(8);
    expect(rawOrientation(tiff(false, 6))).toBe(6);
    expect(rawOrientation(new Uint8Array(40))).toBe(1);
  });
});

describe('rawSources', () => {
  it('keeps only the last three files', () => {
    for (let i = 0; i < 4; i++) rememberRawSource(`l${i}`, new Uint8Array([i]));
    expect(hasRawSource('l0')).toBe(false);
    expect(getRawSource('l3')?.[0]).toBe(3);
    expect(getRawSource(null)).toBeNull();
  });
});

describe('developRaw', () => {
  const grey = (v: number, w = 8, h = 8): LinearImage => ({ data: new Uint16Array(w * h * 3).fill(v), width: w, height: h });

  it('keeps grey neutral with no white balance change', () => {
    const img = grey(8000);
    const out = developRaw(img, autoGain(img), { ...DEFAULT_DEVELOP, vibrance: 0, saturation: 0 });
    expect(Math.abs(out[0] - out[1])).toBeLessThanOrEqual(1);
    expect(Math.abs(out[1] - out[2])).toBeLessThanOrEqual(1);
    expect(out[3]).toBe(255);
  });

  it('warms with temperature and brightens with exposure', () => {
    const img = grey(6000);
    const base = { ...DEFAULT_DEVELOP, vibrance: 0 };
    const warm = developRaw(img, 1, { ...base, temperature: 60 });
    expect(warm[0]).toBeGreaterThan(warm[2]);
    const dark = developRaw(img, 1, base)[1];
    const bright = developRaw(img, 1, { ...base, exposure: 1 })[1];
    expect(bright).toBeGreaterThan(dark);
  });

  it('recovers detail above white when highlights are pulled down', () => {
    // Two stops of headroom: 2× and 3× white differ only if highlights roll off.
    const img: LinearImage = { data: new Uint16Array([32768, 32768, 32768, 49152, 49152, 49152]), width: 2, height: 1 };
    const clip = developRaw(img, 4, { ...DEFAULT_DEVELOP, highlights: 0 });
    expect(clip[0]).toBe(clip[4]);
    const recovered = developRaw(img, 4, { ...DEFAULT_DEVELOP, highlights: -100 });
    expect(recovered[4]).toBeGreaterThan(recovered[0]);
  });

  it('auto gain maps the bright end near white, and downsampling keeps the average', () => {
    expect(autoGain(grey(65535 / 4))).toBeCloseTo(3.6, 1);
    const small = downsampleLinear(grey(1000, 40, 20), 10);
    expect(small.width).toBe(10);
    expect(small.data[0]).toBe(1000);
  });
});
