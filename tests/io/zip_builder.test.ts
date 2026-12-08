import { describe, expect, it } from 'vitest';
import { buildZipArchive, crc32, makeUniqueZipName } from '../../src/core/io/zipBuilder';

describe('Zero-dependency ZIP archive builder', () => {
  it('computes the standard IEEE 802.3 CRC-32 checksum', () => {
    const bytes = new TextEncoder().encode('123456789');
    expect(crc32(bytes)).toBe(0xcbf43926);
  });

  it('deduplicates and sanitizes filenames safely', () => {
    const used = new Set<string>();
    expect(makeUniqueZipName('../photo.jpg', used)).toBe('_photo.jpg');
    expect(makeUniqueZipName('pic.png', used)).toBe('pic.png');
    expect(makeUniqueZipName('pic.png', used)).toBe('pic_2.png');
    expect(makeUniqueZipName('pic.png', used)).toBe('pic_3.png');
  });

  it('builds a valid PKZIP buffer with local headers, central directory, and EOCD', () => {
    const a = new TextEncoder().encode('hello');
    const b = new TextEncoder().encode('world!');
    const zip = buildZipArchive([
      { name: 'a.txt', data: a },
      { name: 'b.txt', data: b },
    ]);

    const view = new DataView(zip.buffer, zip.byteOffset, zip.byteLength);
    // Starts with Local File Header signature PK\x03\x04
    expect(view.getUint32(0, true)).toBe(0x04034b50);
    // Ends with End of Central Directory signature PK\x05\x06 at length - 22
    const eocdOffset = zip.length - 22;
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    // Total entries = 2
    expect(view.getUint16(eocdOffset + 10, true)).toBe(2);
    // Central directory starts at the offset recorded in EOCD
    const cdOffset = view.getUint32(eocdOffset + 16, true);
    expect(view.getUint32(cdOffset, true)).toBe(0x02014b50);
  });
});
