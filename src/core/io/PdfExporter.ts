/**
 * Single-page PDF writer for print output.
 *
 * The composite is flattened to RGB over white and embedded as one image XObject
 * at the document's pixel dimensions, with the page sized from the requested DPI
 * (300 by default, matching the resolution stored in the TIFF export).
 *
 * Two encoders are used, in this order:
 * 1. `CompressionStream('deflate')` → `/FlateDecode` (lossless, Chromium/Firefox
 *    and Safari 16.4+).
 * 2. A JPEG stream from the canvas → `/DCTDecode` on browsers without
 *    `CompressionStream` (older iOS/iPadOS Safari), so a print PDF stays small
 *    and allocatable instead of embedding tens of megabytes of raw pixels.
 *
 * No PDF library: the file is written directly so the app keeps its
 * zero-dependency export path.
 */
export interface PdfExportOptions {
  /** Pixels per inch used to size the page in points. */
  dpi?: number;
  title?: string;
  software?: string;
  /** Fixed creation date, for deterministic tests. */
  createdAt?: Date;
  /** JPEG quality used when the browser has no CompressionStream. */
  jpegQuality?: number;
}

export interface PdfImageData {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel. */
  data: Uint8ClampedArray | Uint8Array;
}

const ascii = (value: string): Uint8Array => {
  // PDF strings are printable ASCII in our Info dictionary.
  const safe = value.replace(/[^\x20-\x7e]/g, '?').replace(/[()\\]/g, '_');
  return new TextEncoder().encode(safe);
};

const pdfDate = (date: Date): string => {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `D:${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}${pad(
    date.getUTCHours()
  )}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`;
};

function hasCompressionStream(): boolean {
  return typeof (globalThis as { CompressionStream?: unknown }).CompressionStream === 'function';
}

/** zlib-wrapped deflate, as required by /FlateDecode. */
async function deflate(bytes: Uint8Array): Promise<Uint8Array | null> {
  const CompressionCtor = (globalThis as { CompressionStream?: typeof CompressionStream })
    .CompressionStream;
  if (typeof CompressionCtor !== 'function') return null;

  try {
    const stream = new CompressionCtor('deflate');
    const writer = stream.writable.getWriter();
    void writer.write(bytes as unknown as BufferSource);
    void writer.close();
    const response = new Response(stream.readable);
    const buffer = await response.arrayBuffer();
    return new Uint8Array(buffer);
  } catch {
    return null;
  }
}

/** JPEG bytes for the canvas, used where deflate is unavailable. */
function canvasToJpeg(canvas: HTMLCanvasElement, quality: number): Promise<Uint8Array | null> {
  const withBlob = canvas as HTMLCanvasElement & {
    toBlob?: (callback: (blob: Blob | null) => void, type?: string, quality?: number) => void;
  };
  if (typeof withBlob.toBlob !== 'function') return Promise.resolve(null);

  return new Promise<Uint8Array | null>((resolve) => {
    try {
      withBlob.toBlob!(
        (blob) => {
          if (!blob) {
            resolve(null);
            return;
          }
          blob
            .arrayBuffer()
            .then((buffer) => resolve(new Uint8Array(buffer)))
            .catch(() => resolve(null));
        },
        'image/jpeg',
        quality
      );
    } catch {
      resolve(null);
    }
  });
}

export class PdfExporter {
  /** Flattens RGBA onto white and returns the RGB bytes PDF needs. */
  private static toRgb(image: PdfImageData): Uint8Array {
    const { width, height, data } = image;
    const rgb = new Uint8Array(width * height * 3);
    for (let i = 0, p = 0; i < data.length; i += 4, p += 3) {
      const a = (data[i + 3] ?? 255) / 255;
      rgb[p] = Math.round((data[i] ?? 0) * a + 255 * (1 - a));
      rgb[p + 1] = Math.round((data[i + 1] ?? 0) * a + 255 * (1 - a));
      rgb[p + 2] = Math.round((data[i + 2] ?? 0) * a + 255 * (1 - a));
    }
    return rgb;
  }

  /** Assembles the PDF around an already-encoded image stream. */
  private static assemble(params: {
    width: number;
    height: number;
    dpi: number;
    title: string;
    software: string;
    createdAt: Date;
    streamData: Uint8Array;
    filter: '' | '/FlateDecode' | '/DCTDecode';
  }): Uint8Array {
    const { width, height, dpi, streamData, filter } = params;
    const pageWidth = (width * 72) / dpi;
    const pageHeight = (height * 72) / dpi;

    const content = new TextEncoder().encode(
      `q\n${pageWidth.toFixed(2)} 0 0 ${pageHeight.toFixed(2)} 0 0 cm\n/Im0 Do\nQ\n`
    );

    const chunks: Uint8Array[] = [];
    let length = 0;
    const offsets: number[] = [0]; // object 0 is the free entry

    const push = (data: Uint8Array | string) => {
      const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
      chunks.push(bytes);
      length += bytes.length;
    };
    const beginObject = (id: number) => {
      offsets[id] = length;
      push(`${id} 0 obj\n`);
    };

    push('%PDF-1.4\n');
    // Binary comment marks the file as containing binary data.
    push(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));

    beginObject(1);
    push('<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

    beginObject(2);
    push('<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n');

    beginObject(3);
    push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageWidth.toFixed(2)} ${pageHeight.toFixed(
        2
      )}] /Resources << /XObject << /Im0 4 0 R >> /ProcSet [/PDF /ImageC] >> /Contents 5 0 R >>\nendobj\n`
    );

    beginObject(4);
    push(
      `<< /Type /XObject /Subtype /Image /Width ${width} /Height ${height} /ColorSpace /DeviceRGB ` +
        `/BitsPerComponent 8 ${filter ? `/Filter ${filter} ` : ''}/Length ${streamData.length} >>\nstream\n`
    );
    push(streamData);
    push('\nendstream\nendobj\n');

    beginObject(5);
    push(`<< /Length ${content.length} >>\nstream\n`);
    push(content);
    push('\nendstream\nendobj\n');

    const safeSoftware = new TextDecoder().decode(ascii(params.software));
    beginObject(6);
    push(
      `<< /Producer (${safeSoftware}) /Creator (${safeSoftware}) /Title (${new TextDecoder().decode(
        ascii(params.title)
      )}) /CreationDate (${pdfDate(params.createdAt)}) >>\nendobj\n`
    );

    const xrefOffset = length;
    const objectCount = 7;
    let xref = `xref\n0 ${objectCount}\n0000000000 65535 f \n`;
    for (let id = 1; id < objectCount; id++) {
      xref += `${String(offsets[id]).padStart(10, '0')} 00000 n \n`;
    }
    push(xref);
    push(
      `trailer\n<< /Size ${objectCount} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`
    );

    const out = new Uint8Array(length);
    let cursor = 0;
    for (const chunk of chunks) {
      out.set(chunk, cursor);
      cursor += chunk.length;
    }
    return out;
  }

  public static async encode(
    image: PdfImageData,
    options: PdfExportOptions = {}
  ): Promise<Uint8Array> {
    const { width, height } = image;
    if (width <= 0 || height <= 0) {
      throw new Error('PDF export needs a non-empty document');
    }

    const rgb = this.toRgb(image);
    const compressed = await deflate(rgb);
    const useFilter = !!compressed && compressed.length < rgb.length;

    return this.assemble({
      width,
      height,
      dpi: Math.max(1, Math.round(options.dpi ?? 300)),
      title: options.title ?? 'Untitled',
      software: options.software ?? 'PhotoEditooo',
      createdAt: options.createdAt ?? new Date(),
      streamData: useFilter ? compressed! : rgb,
      filter: useFilter ? '/FlateDecode' : '',
    });
  }

  public static async encodeCanvas(
    canvas: HTMLCanvasElement,
    options: PdfExportOptions = {}
  ): Promise<Uint8Array> {
    const { width, height } = canvas;

    // Older iOS Safari has no CompressionStream: flatten onto white and use a JPEG stream
    // so transparent regions match `toRgb()` instead of turning black.
    if (!hasCompressionStream()) {
      const flat = document.createElement('canvas');
      flat.width = width;
      flat.height = height;
      const fCtx = flat.getContext('2d');
      let jpeg: Uint8Array | null = null;
      if (fCtx) {
        fCtx.fillStyle = '#ffffff';
        fCtx.fillRect(0, 0, width, height);
        fCtx.drawImage(canvas, 0, 0);
        jpeg = await canvasToJpeg(flat, options.jpegQuality ?? 0.95);
      }
      flat.width = 0;
      flat.height = 0;
      if (jpeg && jpeg.length > 0) {
        return this.assemble({
          width,
          height,
          dpi: Math.max(1, Math.round(options.dpi ?? 300)),
          title: options.title ?? 'Untitled',
          software: options.software ?? 'PhotoEditooo',
          createdAt: options.createdAt ?? new Date(),
          streamData: jpeg,
          filter: '/DCTDecode',
        });
      }
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('PDF export could not read the canvas');
    const image = ctx.getImageData(0, 0, width, height);
    return this.encode({ width, height, data: image.data }, options);
  }
}
