/**
 * Byte-level sniffing for the same-origin image relay.
 *
 * Hosts routinely serve JPEG/PNG bytes as `application/octet-stream`, as
 * `text/plain`, or with no content type at all. Browsers refuse to decode such
 * a body when the response is marked `nosniff`, so trusting the header alone
 * makes perfectly good images fail. The magic bytes are the truth.
 */

function ascii(bytes, offset, text) {
  if (bytes.length < offset + text.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

/**
 * Returns the real image MIME type of the given bytes, or null when the payload
 * is not an image this editor can decode.
 */
export function sniffImageMime(bytes) {
  if (!bytes || bytes.length < 4) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return 'image/png';
  }

  if (ascii(bytes, 0, 'GIF87a') || ascii(bytes, 0, 'GIF89a')) return 'image/gif';

  // WEBP: "RIFF" .... "WEBP"
  if (ascii(bytes, 0, 'RIFF') && ascii(bytes, 8, 'WEBP')) return 'image/webp';

  // BMP: "BM"
  if (bytes[0] === 0x42 && bytes[1] === 0x4d) return 'image/bmp';

  // TIFF: II*\0 or MM\0*
  if (
    (bytes[0] === 0x49 && bytes[1] === 0x49 && bytes[2] === 0x2a && bytes[3] === 0x00) ||
    (bytes[0] === 0x4d && bytes[1] === 0x4d && bytes[2] === 0x00 && bytes[3] === 0x2a)
  ) {
    return 'image/tiff';
  }

  // ICO: 00 00 01 00
  if (bytes[0] === 0x00 && bytes[1] === 0x00 && bytes[2] === 0x01 && bytes[3] === 0x00) {
    return 'image/x-icon';
  }

  // ISO-BMFF container: <size> "ftyp" <brand>
  if (ascii(bytes, 4, 'ftyp')) {
    const brand = String.fromCharCode(bytes[8], bytes[9], bytes[10], bytes[11]);
    if (brand === 'avif' || brand === 'avis') return 'image/avif';
    if (['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'mif1', 'msf1'].includes(brand)) {
      return 'image/heic';
    }
  }

  // SVG and other XML dialects: text, so look at the leading bytes.
  const head = Buffer.from(bytes.subarray(0, Math.min(bytes.length, 1024)))
    .toString('utf8')
    .trimStart()
    .toLowerCase();
  if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
    return 'image/svg+xml';
  }

  return null;
}

/**
 * True when the payload is an HTML document. The content type is checked first
 * because it is cheap, but the bytes decide — CDNs serve pages as octet-stream
 * often enough that a single check is not trustworthy.
 */
export function isHtmlBody(bytes, contentType) {
  if (contentType && /html/i.test(contentType)) return true;
  if (!bytes || bytes.length === 0) return false;
  const head = Buffer.from(bytes.subarray(0, Math.min(bytes.length, 512)))
    .toString('utf8')
    .trimStart()
    .toLowerCase();
  return head.startsWith('<!doctype html') || head.startsWith('<html');
}
