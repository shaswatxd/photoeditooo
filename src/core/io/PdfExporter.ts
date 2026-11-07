/**
 * Single-page PDF writer for print output.
 *
 * The composite is flattened to RGB over white and embedded as one
 * Flate-compressed image XObject at the document's pixel dimensions, with the
 * page sized from the requested DPI (300 by default, matching the resolution
 * stored in the TIFF export). No PDF library: the file is written directly so
 * the app keeps its zero-dependency export path.
 */
export interface PdfExportOptions {
  /** Pixels per inch used to size the page in points. */
  dpi?: number;
  title?: string;
  software?: string;
  /** Fixed creation date, for deterministic tests. */
  createdAt?: Date;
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
    const out = new Uint8Array(buffer);
    // A deflate stream that is larger than the input means the source was
    // incompressible; the caller decides whether to keep the filter.
    return out;
  } catch {
    return null;
  }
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

  public static async encode(
    image: PdfImageData,
    options: PdfExportOptions = {}
  ): Promise<Uint8Array> {
    const { width, height } = image;
    if (width <= 0 || height <= 0) {
      throw new Error('PDF export needs a non-empty document');
    }

    const dpi = Math.max(1, Math.round(options.dpi ?? 300));
    const pageWidth = (width * 72) / dpi;
    const pageHeight = (height * 72) / dpi;
    const title = options.title ?? 'Untitled';
    const software = options.software ?? 'PhotoEditooo';

    const rgb = this.toRgb(image);
    const compressed = await deflate(rgb);
    const useFilter = !!compressed && compressed.length < rgb.length;
    const streamData = useFilter ? compressed! : rgb;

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
        `/BitsPerComponent 8 ${useFilter ? '/Filter /FlateDecode ' : ''}/Length ${streamData.length} >>\nstream\n`
    );
    push(streamData);
    push('\nendstream\nendobj\n');

    beginObject(5);
    push(`<< /Length ${content.length} >>\nstream\n`);
    push(content);
    push('\nendstream\nendobj\n');

    beginObject(6);
    push(
      `<< /Producer (${software}) /Creator (${software}) /Title (${new TextDecoder().decode(
        ascii(title)
      )}) /CreationDate (${pdfDate(options.createdAt ?? new Date())}) >>\nendobj\n`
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

  public static async encodeCanvas(
    canvas: HTMLCanvasElement,
    options: PdfExportOptions = {}
  ): Promise<Uint8Array> {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('PDF export could not read the canvas');
    const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return this.encode(
      { width: canvas.width, height: canvas.height, data: image.data },
      options
    );
  }
}
