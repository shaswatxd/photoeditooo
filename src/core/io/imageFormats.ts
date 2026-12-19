/**
 * Formats most browsers can't decode by themselves. Their decoders are loaded only
 * when such a file is opened, so they add nothing to the editor's first load.
 */
import type { HeicWorkerRequest, HeicWorkerResponse } from '../workers/heicDecode.worker';
import { RAW_FILE_EXTENSION } from './rawImport';

export type ExtraImageFormat = 'heic' | 'tiff' | 'raw';

/** File names of formats the browser may not label as images. */
export const EXTRA_IMAGE_EXTENSION = /\.(heic|heif|tiff?|dng|cr2|cr3|nef|nrw|arw|srf|sr2|orf|rw2|pef|srw|raf)$/i;

/** What the open-file dialogs accept: any image, HEIC, TIFF, RAW/DNG, PDF, PSD and projects. */
export const IMAGE_FILE_ACCEPT =
  'image/*,.heic,.heif,.tif,.tiff,.dng,.cr2,.cr3,.nef,.nrw,.arw,.orf,.rw2,.pef,.srw,.raf,.pdf,application/pdf,.psd,.json,.photoeditooo';

/** HEIF brands used by phone photos. AVIF shares the container but browsers decode it. */
const HEIF_BRANDS = new Set(['heic', 'heix', 'hevc', 'hevx', 'heim', 'heis', 'hevm', 'hevs', 'mif1', 'msf1']);

function ascii(bytes: Uint8Array, start: number, end: number): string {
  let out = '';
  for (let i = start; i < end && i < bytes.length; i++) out += String.fromCharCode(bytes[i]);
  return out;
}

/** Recognises RAW/DNG, HEIC and TIFF from a file's extension/bytes. */
export function detectExtraFormat(head: Uint8Array, name = '', mime = ''): ExtraImageFormat | null {
  const lowerName = name.toLowerCase();
  if (RAW_FILE_EXTENSION.test(lowerName)) return 'raw';
  if (head.length >= 4) {
    const isLittleTiff = head[0] === 0x49 && head[1] === 0x49 && head[2] === 0x2a && head[3] === 0x00;
    const isBigTiff = head[0] === 0x4d && head[1] === 0x4d && head[2] === 0x00 && head[3] === 0x2a;
    if (isLittleTiff || isBigTiff) return 'tiff';
  }
  if (head.length >= 12 && ascii(head, 4, 8) === 'ftyp') {
    const major = ascii(head, 8, 12).toLowerCase();
    if (HEIF_BRANDS.has(major)) return 'heic';
    if (major === 'avif' || major === 'avis') return null;
    // Some files name HEIF only among their compatible brands.
    const boxSize = (head[0] << 24) | (head[1] << 16) | (head[2] << 8) | head[3];
    for (let at = 16; at + 4 <= Math.min(boxSize, head.length); at += 4) {
      if (HEIF_BRANDS.has(ascii(head, at, at + 4).toLowerCase())) return 'heic';
    }
  }
  if (head.length > 0) return null;
  const lowerMime = mime.toLowerCase();
  if (/\.(heic|heif)$/.test(lowerName) || /image\/hei[cf]/.test(lowerMime)) return 'heic';
  if (/\.tiff?$/.test(lowerName) || lowerMime === 'image/tiff') return 'tiff';
  return null;
}

/** Reads enough of a file to recognise its format. */
export async function sniffExtraFormat(file: Blob): Promise<ExtraImageFormat | null> {
  const name = typeof File !== 'undefined' && file instanceof File ? file.name : '';
  const head = new Uint8Array(await file.slice(0, 64).arrayBuffer());
  return detectExtraFormat(head, name, file.type);
}

export interface DecodedPixels {
  width: number;
  height: number;
  rgba: Uint8ClampedArray<ArrayBuffer>;
  /** Pages after the first, which are left out. */
  extraPages: number;
}

/**
 * Decodes a TIFF's largest page into RGBA pixels. Smaller pages, often previews saved
 * next to the full image, are left out.
 */
export async function decodeTiff(buffer: ArrayBuffer): Promise<DecodedPixels> {
  const mod = await import('utif');
  const UTIF = (mod as unknown as { default?: typeof mod }).default ?? mod;
  const ifds = UTIF.decode(buffer);
  if (ifds.length === 0) throw new Error('This TIFF file has no image in it.');
  let page = ifds[0];
  for (const ifd of ifds) {
    UTIF.decodeImage(buffer, ifd, ifds);
    if ((ifd.width || 0) * (ifd.height || 0) > (page.width || 0) * (page.height || 0)) page = ifd;
  }
  if (!page.width || !page.height) throw new Error('This TIFF file uses a layout PhotoEditooo cannot read.');
  const decoded = UTIF.toRGBA8(page);
  const rgba = new Uint8ClampedArray(page.width * page.height * 4);
  rgba.set(decoded.subarray(0, rgba.length));
  return {
    width: page.width,
    height: page.height,
    rgba,
    extraPages: ifds.length - 1,
  };
}

/** How long a HEIC decode may run before PhotoEditooo gives up on it. */
export const HEIC_DECODE_TIMEOUT_MS = 120_000;

let heicJobId = 0;

/**
 * Converts a HEIC photo to a PNG the browser can open. Only the first image is kept.
 * The decoder runs in its own worker, because it needs a looser script policy than
 * the page (see heicDecode.worker.ts). A decode that never answers fails after
 * HEIC_DECODE_TIMEOUT_MS instead of leaving the open spinner up.
 */
export function convertHeicToPng(file: Blob): Promise<{ png: Blob; extraImages: number }> {
  if (typeof Worker === 'undefined') {
    return Promise.reject(new Error('This browser cannot decode HEIC photos.'));
  }
  const worker = new Worker(new URL('../workers/heicDecode.worker.ts', import.meta.url), {
    type: 'module',
    name: 'photoeditooo-heic-worker',
  });
  const id = ++heicJobId;

  return new Promise<{ png: Blob; extraImages: number }>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('Decoding took too long. The file may be damaged or too large.'));
    }, HEIC_DECODE_TIMEOUT_MS);

    worker.onmessage = (event: MessageEvent<HeicWorkerResponse>) => {
      const data = event.data;
      if (data.id !== id) return;
      clearTimeout(timer);
      if ('error' in data) reject(new Error(data.error));
      else resolve({ png: data.png, extraImages: data.extraImages });
    };
    worker.onerror = (event: ErrorEvent) => {
      event.preventDefault();
      clearTimeout(timer);
      reject(new Error(event.message || 'The HEIC decoder failed to start.'));
    };

    const request: HeicWorkerRequest = { id, blob: file };
    worker.postMessage(request);
  }).finally(() => worker.terminate());
}
