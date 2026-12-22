/**
 * Decodes the real sensor data of a camera RAW file with LibRaw (WebAssembly,
 * LGPL-2.1 / CDDL-1.0, loaded only when Develop RAW is used). Output is 16-bit
 * linear sRGB, two stops under so bright areas keep their detail.
 */
import type { LinearImage } from '../filters/rawDevelop';
import { autoGain } from '../filters/rawDevelop';

export interface DecodedRaw extends LinearImage {
  /** Gain that brings the decoded image to a normal brightness. */
  gain: number;
  camera: string;
}

/** Linear headroom: decoded two stops under, then gained back while developing. */
const HEADROOM = 0.25;

let cache: { key: string; raw: DecodedRaw } | null = null;

export async function decodeRaw(key: string, bytes: Uint8Array): Promise<DecodedRaw> {
  if (cache?.key === key) return cache.raw;
  const { default: LibRaw } = await import('libraw-wasm');
  const lib = new LibRaw();
  try {
    // LibRaw takes ownership of the buffer it is given, so send a copy.
    await lib.open(new Uint8Array(bytes), {
      outputBps: 16,
      outputColor: 1,
      gamm: [1, 1],
      noAutoBright: true,
      useCameraWb: true,
      highlight: 2,
      expCorrec: true,
      expShift: HEADROOM,
      userQual: 3,
    });
    const meta = (await lib.metadata()) as { make?: string; model?: string } | undefined;
    const img = await lib.imageData();
    if (!img || img.colors !== 3 || !(img.data instanceof Uint16Array)) {
      throw new Error('This RAW file could not be decoded');
    }
    const linear: LinearImage = { data: img.data, width: img.width, height: img.height };
    const raw: DecodedRaw = {
      ...linear,
      gain: autoGain(linear),
      camera: [meta?.make, meta?.model].filter(Boolean).join(' '),
    };
    cache = { key, raw };
    return raw;
  } finally {
    lib.dispose();
  }
}
