import { describe, expect, it } from 'vitest';
import UTIF from 'utif';
import {
  EXTRA_IMAGE_EXTENSION,
  IMAGE_FILE_ACCEPT,
  decodeTiff,
  detectExtraFormat,
  sniffExtraFormat,
} from '../../src/core/io/imageFormats';

function ftyp(brand: string, compatible: string[] = []): Uint8Array<ArrayBuffer> {
  const size = 16 + compatible.length * 4;
  const bytes = new Uint8Array(Math.max(size, 32));
  bytes.set([0, 0, 0, size], 0);
  const text = 'ftyp' + brand + '\0\0\0\0' + compatible.join('');
  for (let i = 0; i < text.length; i++) bytes[4 + i] = text.charCodeAt(i);
  return bytes;
}

describe('HEIC and TIFF detection', () => {
  it('recognises both TIFF byte orders', () => {
    expect(detectExtraFormat(new Uint8Array([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0]))).toBe('tiff');
    expect(detectExtraFormat(new Uint8Array([0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8]))).toBe('tiff');
  });

  it('recognises HEIC photos by brand, including compatible brands', () => {
    expect(detectExtraFormat(ftyp('heic'))).toBe('heic');
    expect(detectExtraFormat(ftyp('mif1'))).toBe('heic');
    expect(detectExtraFormat(ftyp('XXXX', ['mif1', 'heic']))).toBe('heic');
  });

  it('leaves AVIF, MP4, PNG and JPEG to the browser', () => {
    expect(detectExtraFormat(ftyp('avif', ['mif1']))).toBeNull();
    expect(detectExtraFormat(ftyp('isom', ['mp41']))).toBeNull();
    expect(detectExtraFormat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]))).toBeNull();
    expect(detectExtraFormat(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBeNull();
  });

  it('trusts the content over a misleading name', () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10]);
    expect(detectExtraFormat(png, 'photo.heic', 'image/heic')).toBeNull();
  });

  it('falls back to the name or type when there are no bytes to read', () => {
    expect(detectExtraFormat(new Uint8Array(), 'IMG_0042.HEIC')).toBe('heic');
    expect(detectExtraFormat(new Uint8Array(), '', 'image/heif')).toBe('heic');
    expect(detectExtraFormat(new Uint8Array(), 'scan.tif')).toBe('tiff');
    expect(detectExtraFormat(new Uint8Array(), 'photo.jpg', 'image/jpeg')).toBeNull();
  });

  it('sniffs a file from its first bytes', async () => {
    const tiff = new File([new Uint8Array([0x49, 0x49, 0x2a, 0x00, 8, 0, 0, 0])], 'no-extension');
    expect(await sniffExtraFormat(tiff)).toBe('tiff');
    const heic = new File([ftyp('heic')], 'IMG.bin');
    expect(await sniffExtraFormat(heic)).toBe('heic');
  });

  it('lets the open dialogs and paste accept the new formats', () => {
    for (const ext of ['.heic', '.heif', '.tif', '.tiff']) expect(IMAGE_FILE_ACCEPT).toContain(ext);
    expect(IMAGE_FILE_ACCEPT).toContain('.psd');
    expect(EXTRA_IMAGE_EXTENSION.test('Scan.TIFF')).toBe(true);
    expect(EXTRA_IMAGE_EXTENSION.test('photo.jpg')).toBe(false);
  });
});

describe('TIFF decoding', () => {
  it('decodes pixels exactly', async () => {
    const width = 3;
    const height = 2;
    const rgba = new Uint8Array(width * height * 4);
    for (let i = 0; i < width * height; i++) rgba.set([i * 40, 255 - i * 40, i * 10, 255], i * 4);
    const encoded = UTIF.encodeImage(rgba, width, height);

    const decoded = await decodeTiff(encoded);
    expect(decoded.width).toBe(width);
    expect(decoded.height).toBe(height);
    expect(Array.from(decoded.rgba)).toEqual(Array.from(rgba));
    expect(decoded.extraPages).toBe(0);
  });

  it('explains a broken file instead of crashing', async () => {
    await expect(decodeTiff(new Uint8Array([0x49, 0x49, 0x2a, 0x00]).buffer)).rejects.toThrow();
  });
});
