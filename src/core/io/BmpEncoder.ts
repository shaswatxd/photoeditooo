/**
 * Minimal uncompressed 32-bit BGRA BMP encoder (BITMAPINFOHEADER, v3).
 * Zero dependencies; works identically in browsers and Node.
 */
export interface BmpImageData {
  width: number;
  height: number;
  data: Uint8ClampedArray | Uint8Array;
}

export interface BmpEncodeOptions {
  /** Resolution in DPI written to the BMP pixels-per-meter header. Defaults to 96. */
  dpi?: number;
  /** When false, writes 24-bit BGR (flattened onto white). Defaults to true (32-bit BGRA). */
  alpha?: boolean;
}

export class BmpEncoder {
  public static encode(image: BmpImageData, options: BmpEncodeOptions = {}): Uint8Array {
    const { width, height, data } = image;
    if (width <= 0 || height <= 0) {
      throw new Error('BMP export requires a non-empty image');
    }

    const withAlpha = options.alpha !== false;
    const dpi = Math.max(1, Math.min(2400, Math.round(options.dpi ?? 96)));
    const pixelsPerMeter = Math.round(dpi / 0.0254);

    const fileHeaderSize = 14;
    const infoHeaderSize = 40;
    const pixelOffset = fileHeaderSize + infoHeaderSize;

    const bytesPerPixel = withAlpha ? 4 : 3;
    const rawRowBytes = width * bytesPerPixel;
    const rowStride = (rawRowBytes + 3) & ~3; // 4-byte aligned rows
    const pixelArraySize = rowStride * height;
    const fileSize = pixelOffset + pixelArraySize;

    const out = new Uint8Array(fileSize);
    const view = new DataView(out.buffer);

    // BITMAPFILEHEADER (14 bytes)
    out[0] = 0x42; // 'B'
    out[1] = 0x4d; // 'M'
    view.setUint32(2, fileSize, true);
    view.setUint32(6, 0, true); // reserved
    view.setUint32(10, pixelOffset, true);

    // BITMAPINFOHEADER (40 bytes)
    view.setUint32(14, infoHeaderSize, true);
    view.setInt32(18, width, true);
    view.setInt32(22, height, true); // positive = bottom-up rows
    view.setUint16(26, 1, true); // planes
    view.setUint16(28, withAlpha ? 32 : 24, true); // bit count
    view.setUint32(30, 0, true); // BI_RGB (uncompressed)
    view.setUint32(34, pixelArraySize, true);
    view.setInt32(38, pixelsPerMeter, true);
    view.setInt32(42, pixelsPerMeter, true);
    view.setUint32(46, 0, true); // colors used
    view.setUint32(50, 0, true); // important colors

    // Pixel data (bottom-up BGRA or BGR)
    for (let y = 0; y < height; y++) {
      const srcRow = (height - 1 - y) * width * 4;
      const dstRow = pixelOffset + y * rowStride;
      for (let x = 0; x < width; x++) {
        const s = srcRow + x * 4;
        const d = dstRow + x * bytesPerPixel;
        if (withAlpha) {
          out[d] = data[s + 2] ?? 0; // B
          out[d + 1] = data[s + 1] ?? 0; // G
          out[d + 2] = data[s] ?? 0; // R
          out[d + 3] = data[s + 3] ?? 255; // A
        } else {
          const a = (data[s + 3] ?? 255) / 255;
          out[d] = Math.round((data[s + 2] ?? 0) * a + 255 * (1 - a)); // B
          out[d + 1] = Math.round((data[s + 1] ?? 0) * a + 255 * (1 - a)); // G
          out[d + 2] = Math.round((data[s] ?? 0) * a + 255 * (1 - a)); // R
        }
      }
    }

    return out;
  }

  public static encodeCanvas(canvas: HTMLCanvasElement, options: BmpEncodeOptions = {}): Uint8Array {
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('BMP export could not read the canvas');
    const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return this.encode(img, options);
  }
}
