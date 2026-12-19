/**
 * Binary parser for Adobe Photoshop `.abr` brush files (v1, v2, and v6 CS/CC).
 * Pure TypeScript with zero dependencies; decodes PackBits RLE and raw grayscale
 * sampled brush tips into straight alpha-mask buffers ready for BrushTool.
 */

export const MAX_ABR_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_ABR_TIPS = 40;
export const MAX_ABR_DIMENSION = 2048;

export interface ParsedAbrTip {
  name: string;
  width: number;
  height: number;
  /** Straight RGBA pixel buffer (RGB = 0, A = grayscale mask 0..255). */
  rgba: Uint8ClampedArray;
  spacing?: number;
}

class BinaryReader {
  private readonly view: DataView;
  public offset = 0;

  constructor(private readonly bytes: Uint8Array) {
    this.view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  }

  public get length(): number {
    return this.bytes.byteLength;
  }

  public remaining(): number {
    return Math.max(0, this.bytes.byteLength - this.offset);
  }

  public readU8(): number {
    if (this.offset + 1 > this.length) throw new Error('Unexpected end of ABR file');
    return this.bytes[this.offset++];
  }

  public readU16(): number {
    if (this.offset + 2 > this.length) throw new Error('Unexpected end of ABR file');
    const v = this.view.getUint16(this.offset, false);
    this.offset += 2;
    return v;
  }

  public readU32(): number {
    if (this.offset + 4 > this.length) throw new Error('Unexpected end of ABR file');
    const v = this.view.getUint32(this.offset, false);
    this.offset += 4;
    return v;
  }

  public readI32(): number {
    if (this.offset + 4 > this.length) throw new Error('Unexpected end of ABR file');
    const v = this.view.getInt32(this.offset, false);
    this.offset += 4;
    return v;
  }

  public readAscii(count: number): string {
    if (this.offset + count > this.length) throw new Error('Unexpected end of ABR file');
    let out = '';
    for (let i = 0; i < count; i++) {
      out += String.fromCharCode(this.bytes[this.offset + i]);
    }
    this.offset += count;
    return out;
  }

  public readBytes(count: number): Uint8Array {
    if (count < 0 || this.offset + count > this.length) {
      throw new Error('Unexpected end of ABR file');
    }
    const slice = this.bytes.subarray(this.offset, this.offset + count);
    this.offset += count;
    return slice;
  }

  public skip(count: number): void {
    const next = this.offset + count;
    if (next < 0 || next > this.length) throw new Error('Unexpected end of ABR file');
    this.offset = next;
  }
}

/**
 * Decodes Adobe PackBits RLE compressed scanline bytes into `expectedLength` bytes.
 */
export function decodePackBits(src: Uint8Array, expectedLength: number): Uint8Array {
  const out = new Uint8Array(expectedLength);
  let i = 0;
  let o = 0;
  while (i < src.length && o < expectedLength) {
    const header = (src[i++] << 24) >> 24; // signed int8
    if (header >= 0) {
      const count = header + 1;
      for (let k = 0; k < count && i < src.length && o < expectedLength; k++) {
        out[o++] = src[i++];
      }
    } else if (header !== -128) {
      const count = 1 - header;
      if (i >= src.length) break;
      const val = src[i++];
      for (let k = 0; k < count && o < expectedLength; k++) {
        out[o++] = val;
      }
    }
  }
  return out;
}

/** Converts an 8-bit grayscale mask into straight RGBA (RGB = 0, A = mask). */
function maskToRgba(mask: Uint8Array, width: number, height: number): Uint8ClampedArray | null {
  const rgba = new Uint8ClampedArray(width * height * 4);
  let hasInk = false;
  for (let i = 0; i < width * height; i++) {
    const a = mask[i] ?? 0;
    rgba[i * 4 + 3] = a;
    if (a > 8) hasInk = true;
  }
  return hasInk ? rgba : null;
}

/** Reads an 8-bit or 16-bit sampled brush bitmap (raw or PackBits RLE). */
function readSampledBitmap(
  reader: BinaryReader,
  width: number,
  height: number,
  depth: number,
  compression: number
): Uint8Array | null {
  if (width <= 0 || height <= 0 || width > MAX_ABR_DIMENSION || height > MAX_ABR_DIMENSION) {
    return null;
  }
  if (depth !== 8 && depth !== 16) return null;

  const bytesPerSample = depth === 16 ? 2 : 1;
  const rowBytes = width * bytesPerSample;
  const out = new Uint8Array(width * height);

  if (compression === 0) {
    const raw = reader.readBytes(rowBytes * height);
    for (let i = 0; i < width * height; i++) {
      out[i] = raw[i * bytesPerSample];
    }
    return out;
  }

  if (compression === 1) {
    const rowCounts: number[] = [];
    for (let y = 0; y < height; y++) {
      rowCounts.push(reader.readU16());
    }
    for (let y = 0; y < height; y++) {
      const count = rowCounts[y];
      const compressedRow = reader.readBytes(count);
      const decodedRow = decodePackBits(compressedRow, rowBytes);
      const rowOffset = y * width;
      for (let x = 0; x < width; x++) {
        out[rowOffset + x] = decodedRow[x * bytesPerSample];
      }
    }
    return out;
  }

  return null;
}

function readUtf16String(reader: BinaryReader): string {
  const charCount = reader.readU32();
  const safeCount = Math.min(charCount, 256);
  let name = '';
  for (let i = 0; i < safeCount; i++) {
    const code = reader.readU16();
    if (code !== 0) name += String.fromCharCode(code);
  }
  if (charCount > safeCount) {
    reader.skip((charCount - safeCount) * 2);
  }
  return name.trim();
}

function parseV1V2(reader: BinaryReader, version: number): ParsedAbrTip[] {
  const count = reader.readU16();
  const tips: ParsedAbrTip[] = [];

  for (let i = 0; i < count && tips.length < MAX_ABR_TIPS; i++) {
    if (reader.remaining() < 6) break;
    const brushType = reader.readU16();
    const brushSize = reader.readU32();
    const nextBrushOffset = reader.offset + brushSize;
    if (nextBrushOffset > reader.length) break;

    if (brushType === 2) {
      // Sampled brush tip
      try {
        reader.skip(4); // misc
        const rawSpacing = reader.readU16();
        const spacing = rawSpacing > 0 ? Math.max(0.05, Math.min(2, rawSpacing / 100)) : undefined;

        let name = `ABR Tip ${tips.length + 1}`;
        if (version === 2) {
          const parsed = readUtf16String(reader);
          if (parsed) name = parsed;
        }

        reader.skip(1); // antialiasing
        // Short bounds (top, left, bottom, right)
        reader.skip(8);
        // Long bounds (top, left, bottom, right)
        const top = reader.readI32();
        const left = reader.readI32();
        const bottom = reader.readI32();
        const right = reader.readI32();
        const depth = reader.readU16();
        const compression = reader.readU8();

        const width = right - left;
        const height = bottom - top;
        const mask = readSampledBitmap(reader, width, height, depth, compression);
        if (mask) {
          const rgba = maskToRgba(mask, width, height);
          if (rgba) {
            tips.push({ name, width, height, rgba, spacing });
          }
        }
      } catch {
        // Skip malformed individual brush tip and continue to the next one
      }
    }

    reader.offset = nextBrushOffset;
  }

  return tips;
}

function parseV6SampSection(data: Uint8Array, subversion: number): ParsedAbrTip[] {
  const reader = new BinaryReader(data);
  const tips: ParsedAbrTip[] = [];

  while (reader.remaining() >= 4 && tips.length < MAX_ABR_TIPS) {
    const brushSize = reader.readU32();
    if (brushSize === 0 || brushSize > reader.remaining()) break;
    const paddedSize = (brushSize + 3) & ~3;
    const endOffset = Math.min(reader.length, reader.offset + paddedSize);

    try {
      // Sampled brush header in v6: Pascal string id (1-byte length + ASCII bytes)
      const idLen = reader.readU8();
      const idStr = idLen > 0 ? reader.readAscii(Math.min(idLen, reader.remaining())) : '';

      // Skip subversion-specific header bytes before bounds/depth/compression.
      // Subversion 1: 1-byte antialias + 4 bytes unknown + 4x i32 bounds + u16 depth + u8 comp
      // Subversion 2: 264-byte descriptor padding before 4x i32 bounds + u16 depth + u8 comp
      if (subversion === 1) {
        reader.skip(1 + 4);
      } else {
        // Scan header for a valid (top, left, bottom, right, depth=8|16, compression=0|1) record
        reader.skip(Math.min(264, Math.max(0, endOffset - reader.offset - 19)));
      }

      if (reader.offset + 19 <= endOffset) {
        const top = reader.readI32();
        const left = reader.readI32();
        const bottom = reader.readI32();
        const right = reader.readI32();
        const depth = reader.readU16();
        const compression = reader.readU8();

        const width = right - left;
        const height = bottom - top;
        const mask = readSampledBitmap(reader, width, height, depth, compression);
        if (mask) {
          const rgba = maskToRgba(mask, width, height);
          if (rgba) {
            const label = idStr.replace(/[^\x20-\x7e]/g, '').trim() || `ABR Tip ${tips.length + 1}`;
            tips.push({ name: label, width, height, rgba });
          }
        }
      }
    } catch {
      // Skip malformed brush entry and continue parsing remaining tips
    }

    reader.offset = endOffset;
  }

  return tips;
}

function parseV6(reader: BinaryReader, subversion: number): ParsedAbrTip[] {
  const tips: ParsedAbrTip[] = [];

  while (reader.remaining() >= 12 && tips.length < MAX_ABR_TIPS) {
    const sig = reader.readAscii(4);
    if (sig !== '8BIM') break;
    const tag = reader.readAscii(4);
    const size = reader.readU32();
    const nextOffset = reader.offset + size + (size % 2);
    if (nextOffset > reader.length) break;

    if (tag === 'samp') {
      const section = reader.readBytes(size);
      const parsed = parseV6SampSection(section, subversion);
      for (const tip of parsed) {
        if (tips.length >= MAX_ABR_TIPS) break;
        tips.push(tip);
      }
    }

    reader.offset = nextOffset;
  }

  return tips;
}

/**
 * Parses an Adobe Photoshop `.abr` file buffer and returns decoded sampled brush tips.
 */
export function parseAbrFile(buffer: ArrayBuffer | Uint8Array): ParsedAbrTip[] {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.byteLength < 4) {
    throw new Error('This file is too small to be a valid .ABR brush pack.');
  }
  if (bytes.byteLength > MAX_ABR_FILE_BYTES) {
    throw new Error('ABR brush files must be 10 MB or smaller.');
  }

  const reader = new BinaryReader(bytes);
  const version = reader.readU16();

  if (version === 1 || version === 2) {
    const tips = parseV1V2(reader, version);
    if (tips.length === 0) {
      throw new Error('No sampled brush tips were found in this .ABR file.');
    }
    return tips;
  }

  if (version === 6 || version === 7 || version === 10) {
    const subversion = reader.readU16();
    const tips = parseV6(reader, subversion);
    if (tips.length === 0) {
      throw new Error('No readable sampled brush tips were found in this .ABR file.');
    }
    return tips;
  }

  throw new Error(`Unsupported .ABR brush file version (${version}).`);
}
