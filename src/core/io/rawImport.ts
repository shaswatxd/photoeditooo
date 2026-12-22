/**
 * Camera RAW / DNG / CR2 / NEF / ARW / ORF / RW2 / PEF / SRW / RAF preview extractor.
 *
 * Most RAW camera files embed a processed, full-resolution (or large) JPEG preview
 * right inside the container. Extracting the largest valid JPEG stream runs instantly
 * on-device with zero WASM download, and cleanly falls back to TIFF decoding when a
 * DNG/TIFF RAW container contains uncompressed image pixels directly.
 */

export const RAW_FILE_EXTENSION = /\.(dng|cr2|cr3|nef|nrw|arw|srf|sr2|orf|rw2|pef|srw|raf)$/i;

/** Minimum byte length to skip tiny 160x120 EXIF thumbnails when a full preview exists. */
const MIN_FULL_PREVIEW_BYTES = 8 * 1024;

function isValidJpegMarkerAfterSoi(byte: number): boolean {
  // APP0..APP15 (E0..EF), DQT (DB), SOF0/SOF2 (C0/C2), DHT (C4), COM (FE)
  return (
    (byte >= 0xe0 && byte <= 0xef) ||
    byte === 0xdb ||
    byte === 0xc0 ||
    byte === 0xc2 ||
    byte === 0xc4 ||
    byte === 0xfe
  );
}

/**
 * Finds the end offset (exclusive) of a JPEG stream starting at `start` (`FF D8 FF`).
 * Walks segment length headers up to SOS (`FF DA`), then scans forward for EOI (`FF D9`).
 */
function findJpegEnd(bytes: Uint8Array, start: number): number {
  let pos = start + 2;
  const len = bytes.length;
  let sawSos = false;

  while (pos + 4 <= len) {
    if (bytes[pos] !== 0xff) return -1;
    while (pos < len && bytes[pos] === 0xff) pos++;
    if (pos >= len) return -1;
    const marker = bytes[pos++];

    // Frame types browsers decode: baseline, extended and progressive. Others,
    // like the lossless JPEG (SOF3) Canon uses for the sensor data itself, are
    // not pictures a browser can show.
    if (marker >= 0xc3 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return -1;

    if (marker === 0xd9) return sawSos ? pos : -1;
    if (marker === 0xda) {
      // Start of Scan: skip header, then scan entropy-coded data for EOI (FF D9).
      if (pos + 2 > len) return -1;
      const segLen = (bytes[pos] << 8) | bytes[pos + 1];
      if (segLen < 2 || pos + segLen > len) return -1;
      pos += segLen;
      sawSos = true;
      break;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (pos + 2 > len) return -1;
    const segLen = (bytes[pos] << 8) | bytes[pos + 1];
    if (segLen < 2 || pos + segLen > len) return -1;
    pos += segLen;
  }

  if (!sawSos) return -1;

  for (let i = pos; i + 1 < len; i++) {
    if (bytes[i] === 0xff && bytes[i + 1] === 0xd9) {
      return i + 2;
    }
  }
  return -1;
}

/**
 * Extracts the largest embedded JPEG preview stream from a Camera RAW binary buffer.
 * Returns null if no valid JPEG stream is found.
 */
export function extractLargestEmbeddedJpeg(buffer: ArrayBuffer | Uint8Array): Uint8Array | null {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  const len = bytes.length;
  let bestStart = -1;
  let bestEnd = -1;
  let bestSize = 0;

  let i = 0;
  while (i + 4 < len) {
    if (
      bytes[i] === 0xff &&
      bytes[i + 1] === 0xd8 &&
      bytes[i + 2] === 0xff &&
      isValidJpegMarkerAfterSoi(bytes[i + 3])
    ) {
      const end = findJpegEnd(bytes, i);
      if (end > i) {
        const size = end - i;
        if (size > bestSize) {
          bestStart = i;
          bestEnd = end;
          bestSize = size;
        }
        i = end;
        continue;
      }
    }
    i++;
  }

  if (bestStart < 0 || bestSize === 0) return null;
  // Return a clean copy so callers can safely hand it to Blob / createImageBitmap
  return bytes.slice(bestStart, bestEnd);
}

export interface RawPreviewResult {
  blob: Blob;
  /** True when the extracted JPEG was small (likely a thumbnail, not a full-res preview). */
  isThumbnailOnly: boolean;
}

/**
 * Extracts the best embedded JPEG preview from a RAW/DNG file buffer.
 */
export function extractRawPreview(buffer: ArrayBuffer | Uint8Array): RawPreviewResult | null {
  const jpegBytes = extractLargestEmbeddedJpeg(buffer);
  if (!jpegBytes) return null;
  const arrayBuffer = new Uint8Array(jpegBytes).buffer;
  return {
    blob: new Blob([arrayBuffer], { type: 'image/jpeg' }),
    isThumbnailOnly: jpegBytes.byteLength < MIN_FULL_PREVIEW_BYTES,
  };
}

/**
 * The camera's EXIF orientation (1..8) from IFD0 of a TIFF-based RAW (CR2,
 * NEF, ARW, DNG, ORF, PEF…), or 1 when there is none. Embedded previews are
 * stored sideways for portrait shots, so this says how to turn them.
 */
export function rawOrientation(buffer: ArrayBuffer | Uint8Array): number {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  if (bytes.length < 16) return 1;
  const little = bytes[0] === 0x49 && bytes[1] === 0x49;
  const big = bytes[0] === 0x4d && bytes[1] === 0x4d;
  if (!little && !big) return 1;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (o: number) => view.getUint16(o, little);
  const u32 = (o: number) => view.getUint32(o, little);
  const ifd = u32(4);
  if (ifd + 2 > bytes.length) return 1;
  const count = u16(ifd);
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    if (e + 12 > bytes.length) break;
    if (u16(e) === 0x0112) {
      const value = u16(e + 8);
      return value >= 1 && value <= 8 ? value : 1;
    }
  }
  return 1;
}
