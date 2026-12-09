/**
 * Compact text encoding for document-sized selection masks inside project files.
 * Masks are mostly long runs of 0 or 255, so they are run-length encoded as
 * [value, run length (base-128 varint)] pairs and then base64'd.
 */

export function encodeMask(mask: Uint8Array): string {
  const bytes: number[] = [];
  let i = 0;
  while (i < mask.length) {
    const value = mask[i];
    let run = 1;
    while (i + run < mask.length && mask[i + run] === value) run++;
    i += run;

    bytes.push(value);
    while (run >= 128) {
      bytes.push((run % 128) | 128);
      run = Math.floor(run / 128);
    }
    bytes.push(run);
  }

  let binary = '';
  for (let start = 0; start < bytes.length; start += 0x8000) {
    binary += String.fromCharCode(...bytes.slice(start, start + 0x8000));
  }
  return btoa(binary);
}

/** Returns null unless the payload decodes to exactly `length` pixels. */
export function decodeMask(encoded: unknown, length: number): Uint8Array | null {
  if (typeof encoded !== 'string') return null;

  let binary: string;
  try {
    binary = atob(encoded);
  } catch {
    return null;
  }

  const mask = new Uint8Array(length);
  let offset = 0;
  let i = 0;
  while (i < binary.length) {
    const value = binary.charCodeAt(i++);
    let run = 0;
    let scale = 1;
    let byte: number;
    do {
      if (i >= binary.length || scale > 2 ** 28) return null;
      byte = binary.charCodeAt(i++);
      run += (byte & 127) * scale;
      scale *= 128;
    } while (byte & 128);

    if (run === 0 || offset + run > length) return null;
    mask.fill(value, offset, offset + run);
    offset += run;
  }
  return offset === length ? mask : null;
}
