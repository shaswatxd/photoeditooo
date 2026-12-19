/**
 * Baseline TIFF writer (little-endian, uncompressed, RGB or RGBA).
 *
 * TIFF is what print shops and most DTP pipelines ask for, and it is the one
 * export format every serious editor ships that this app did not. The encoder
 * writes a plain baseline file: one IFD, multiple strips so a large document
 * does not become a single huge allocation, resolution metadata and the alpha
 * channel marked as unassociated.
 */
export interface TiffEncodeOptions {
  /** Stored in the X/Y resolution tags (dots per inch). */
  dpi?: number;
  /** false drops the alpha channel (smaller file, composited over white). */
  alpha?: boolean;
  /** Written to the Software tag. */
  software?: string;
}

const TAG = {
  IMAGE_WIDTH: 256,
  IMAGE_LENGTH: 257,
  BITS_PER_SAMPLE: 258,
  COMPRESSION: 259,
  PHOTOMETRIC: 262,
  STRIP_OFFSETS: 273,
  SAMPLES_PER_PIXEL: 277,
  ROWS_PER_STRIP: 278,
  STRIP_BYTE_COUNTS: 279,
  X_RESOLUTION: 282,
  Y_RESOLUTION: 283,
  PLANAR_CONFIG: 284,
  RESOLUTION_UNIT: 296,
  SOFTWARE: 305,
  EXTRA_SAMPLES: 338,
  SAMPLE_FORMAT: 339,
} as const;

const TYPE = {
  SHORT: 3,
  LONG: 4,
  RATIONAL: 5,
  ASCII: 2,
} as const;

/** Target size of one strip; keeps both the encoder and readers happy. */
const TARGET_STRIP_BYTES = 64 * 1024;

interface IfdEntry {
  tag: number;
  type: number;
  count: number;
  /** Inline value when it fits in four bytes, otherwise an offset written later. */
  value?: number;
  /** Payload written out of line after the IFD. */
  payload?: Uint8Array;
}

export interface TiffImageData {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel. */
  data: Uint8ClampedArray | Uint8Array;
}

export class TiffEncoder {
  public static encode(image: TiffImageData, options: TiffEncodeOptions = {}): Uint8Array {
    const { width, height } = image;
    if (width <= 0 || height <= 0) {
      throw new Error('TIFF export needs a non-empty document');
    }

    const dpi = Math.max(1, Math.round(options.dpi ?? 300));
    const withAlpha = options.alpha !== false;
    const samplesPerPixel = withAlpha ? 4 : 3;
    const bytesPerPixel = samplesPerPixel;
    const rowBytes = width * bytesPerPixel;

    const rowsPerStrip = Math.max(1, Math.min(height, Math.floor(TARGET_STRIP_BYTES / rowBytes) || 1));
    const stripCount = Math.ceil(height / rowsPerStrip);

    // --- pixel strips -------------------------------------------------------
    const pixels = new Uint8Array(rowBytes * height);
    const src = image.data;
    for (let y = 0; y < height; y++) {
      const srcRow = y * width * 4;
      const dstRow = y * rowBytes;
      for (let x = 0; x < width; x++) {
        const s = srcRow + x * 4;
        const d = dstRow + x * bytesPerPixel;
        const alpha = src[s + 3] ?? 255;
        if (withAlpha) {
          pixels[d] = src[s];
          pixels[d + 1] = src[s + 1];
          pixels[d + 2] = src[s + 2];
          pixels[d + 3] = alpha;
        } else {
          // Composite over white so the file has no transparency surprises.
          const a = alpha / 255;
          pixels[d] = Math.round(src[s] * a + 255 * (1 - a));
          pixels[d + 1] = Math.round(src[s + 1] * a + 255 * (1 - a));
          pixels[d + 2] = Math.round(src[s + 2] * a + 255 * (1 - a));
        }
      }
    }

    const stripByteCounts: number[] = [];
    for (let i = 0; i < stripCount; i++) {
      const rows = Math.min(rowsPerStrip, height - i * rowsPerStrip);
      stripByteCounts.push(rows * rowBytes);
    }

    const headerSize = 8;
    const stripOffsets: number[] = [];
    let cursor = headerSize;
    for (const count of stripByteCounts) {
      stripOffsets.push(cursor);
      cursor += count;
    }
    const ifdOffset = cursor;

    // --- IFD ----------------------------------------------------------------
    const entries: IfdEntry[] = [];
    const pushInline = (tag: number, type: number, value: number) =>
      entries.push({ tag, type, count: 1, value });
    const pushPayload = (tag: number, type: number, count: number, payload: Uint8Array) =>
      entries.push({ tag, type, count, payload });

    const u16Array = (values: number[]): Uint8Array => {
      const out = new Uint8Array(values.length * 2);
      const view = new DataView(out.buffer);
      values.forEach((v, i) => view.setUint16(i * 2, v, true));
      return out;
    };
    const u32Array = (values: number[]): Uint8Array => {
      const out = new Uint8Array(values.length * 4);
      const view = new DataView(out.buffer);
      values.forEach((v, i) => view.setUint32(i * 4, v >>> 0, true));
      return out;
    };
    const rational = (value: number): Uint8Array => {
      const safe = Math.max(1, Math.min(4_000_000, Math.round(value * 1000)));
      const out = new Uint8Array(8);
      const view = new DataView(out.buffer);
      view.setUint32(0, safe, true);
      view.setUint32(4, 1000, true);
      return out;
    };

    pushInline(TAG.IMAGE_WIDTH, TYPE.LONG, width);
    pushInline(TAG.IMAGE_LENGTH, TYPE.LONG, height);
    pushPayload(
      TAG.BITS_PER_SAMPLE,
      TYPE.SHORT,
      samplesPerPixel,
      u16Array(new Array(samplesPerPixel).fill(8))
    );
    pushInline(TAG.COMPRESSION, TYPE.SHORT, 1);
    pushInline(TAG.PHOTOMETRIC, TYPE.SHORT, 2);
    pushPayload(TAG.STRIP_OFFSETS, TYPE.LONG, stripOffsets.length, u32Array(stripOffsets));
    pushInline(TAG.SAMPLES_PER_PIXEL, TYPE.SHORT, samplesPerPixel);
    pushInline(TAG.ROWS_PER_STRIP, TYPE.LONG, rowsPerStrip);
    pushPayload(TAG.STRIP_BYTE_COUNTS, TYPE.LONG, stripByteCounts.length, u32Array(stripByteCounts));
    pushPayload(TAG.X_RESOLUTION, TYPE.RATIONAL, 1, rational(dpi));
    pushPayload(TAG.Y_RESOLUTION, TYPE.RATIONAL, 1, rational(dpi));
    pushInline(TAG.PLANAR_CONFIG, TYPE.SHORT, 1);
    pushInline(TAG.RESOLUTION_UNIT, TYPE.SHORT, 2);
    const softwareBytes = new TextEncoder().encode(`${options.software ?? 'PhotoEditooo'}\0`);
    pushPayload(TAG.SOFTWARE, TYPE.ASCII, softwareBytes.length, softwareBytes);
    if (withAlpha) {
      // 2 = unassociated alpha (alpha is not premultiplied).
      pushInline(TAG.EXTRA_SAMPLES, TYPE.SHORT, 2);
    }
    pushInline(TAG.SAMPLE_FORMAT, TYPE.SHORT, 1);

    entries.sort((a, b) => a.tag - b.tag);

    const ifdSize = 2 + entries.length * 12 + 4;
    let extraOffset = ifdOffset + ifdSize;
    const extraOffsets = new Map<IfdEntry, number>();
    for (const entry of entries) {
      if (!entry.payload) continue;
      if (entry.payload.length <= 4) continue;
      extraOffsets.set(entry, extraOffset);
      extraOffset += entry.payload.length + (entry.payload.length % 2); // word aligned
    }

    const totalSize = extraOffset;
    const out = new Uint8Array(totalSize);
    const view = new DataView(out.buffer);

    // Header
    out[0] = 0x49; // 'I'
    out[1] = 0x49; // 'I' â†’ little-endian
    view.setUint16(2, 42, true);
    view.setUint32(4, ifdOffset, true);

    // Pixel data
    out.set(pixels, headerSize);

    // IFD
    let p = ifdOffset;
    view.setUint16(p, entries.length, true);
    p += 2;
    for (const entry of entries) {
      view.setUint16(p, entry.tag, true);
      view.setUint16(p + 2, entry.type, true);
      view.setUint32(p + 4, entry.count >>> 0, true);
      const inline = entry.payload && entry.payload.length <= 4 ? entry.payload : null;
      if (inline) {
        for (let i = 0; i < 4; i++) out[p + 8 + i] = inline[i] ?? 0;
      } else if (entry.payload) {
        view.setUint32(p + 8, extraOffsets.get(entry) ?? 0, true);
      } else {
        const value = entry.value ?? 0;
        if (entry.type === TYPE.SHORT) {
          view.setUint16(p + 8, value, true);
          view.setUint16(p + 10, 0, true);
        } else {
          view.setUint32(p + 8, value >>> 0, true);
        }
      }
      p += 12;
    }
    view.setUint32(p, 0, true); // no next IFD

    // Out-of-line payloads
    for (const [entry, offset] of extraOffsets) {
      if (!entry.payload) continue;
      out.set(entry.payload, offset);
    }

    return out;
  }

  public static encodeCanvas(
    canvas: HTMLCanvasElement,
    options: TiffEncodeOptions = {}
  ): Uint8Array {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('TIFF export could not read the canvas');
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return this.encode(
      { width: canvas.width, height: canvas.height, data: image.data },
      options
    );
  }
}
