/**
 * AI upscale with Real-ESRGAN (realesr-general-x4v3, BSD-3 licence, see
 * public/models). The 4.9 MB model and its runtime are downloaded only when
 * this is first used, and the photo never leaves the device.
 *
 * The model works on overlapping tiles so memory stays small; only the middle
 * of each tile is kept, so tile seams do not show. Transparency is enlarged
 * with Lanczos, since the model only sees colour.
 */
import { loadCachedModelBuffer } from './MediaPipeSegmenter';
import { AiCancelled } from './aiCancel';
import { limitAiJob } from './aiWorkerLimit';
import { prefetchEngine } from './modelCache';
import cpuEngineUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import gpuEngineUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { createDownloadReporter } from './modelDownloadProgress';
import { hasWebGpu } from '../gpu/webgpuSupport';
import { lanczosUpscale } from '../filters/smartUpscale';
import type { EsrganRequest, EsrganResponse } from '../workers/esrgan.worker';

const MODEL_URL = '/models/realesrgan-x4.onnx';
const MODEL_SCALE = 4;
/** Tile core size and the context added on each side, in source pixels. */
const TILE = 128;
const PAD = 10;
/**
 * Largest source the AI upscale takes. With WebGPU this is seconds; on one
 * CPU thread a tile takes a few seconds, so this caps the wait at minutes.
 */
export const AI_UPSCALE_MAX_PIXELS = 1_500_000;

export interface Tile {
  /** Core area written to the output, in source pixels. */
  x: number;
  y: number;
  width: number;
  height: number;
  /** Padded area sent to the model. */
  px: number;
  py: number;
  pw: number;
  ph: number;
}

/** Splits a width × height image into tiles whose cores cover it exactly once. */
export function planTiles(width: number, height: number, tile = TILE, pad = PAD): Tile[] {
  const tiles: Tile[] = [];
  for (let y = 0; y < height; y += tile) {
    for (let x = 0; x < width; x += tile) {
      const w = Math.min(tile, width - x);
      const h = Math.min(tile, height - y);
      const px = Math.max(0, x - pad);
      const py = Math.max(0, y - pad);
      tiles.push({
        x, y, width: w, height: h,
        px, py,
        pw: Math.min(width, x + w + pad) - px,
        ph: Math.min(height, y + h + pad) - py,
      });
    }
  }
  return tiles;
}

/** Whether this source is small enough, and the device strong enough, for the AI upscale. */
export function canAiUpscale(
  width: number,
  height: number,
  nav: { deviceMemory?: number } | undefined = typeof navigator !== 'undefined'
    ? (navigator as { deviceMemory?: number })
    : undefined
): boolean {
  if (typeof WebAssembly === 'undefined') return false;
  if (nav && typeof nav.deviceMemory === 'number' && nav.deviceMemory < 4) return false;
  return width * height <= AI_UPSCALE_MAX_PIXELS;
}

/** Drop the loaded model after this long unused, to give its memory back. */
const IDLE_MS = 5 * 60_000;
let worker: Worker | null = null;
let workerOnGpu = false;
let workerHasModel = false;
let idleTimer: ReturnType<typeof setTimeout> | null = null;
/** Set once the GPU worker has failed, so later runs go straight to the CPU. */
let gpuBroken = false;

function stopWorker() {
  worker?.terminate();
  worker = null;
  workerHasModel = false;
}

async function ensureWorker(): Promise<void> {
  if (worker) return;
  workerOnGpu = !gpuBroken && (await hasWebGpu());
  worker = workerOnGpu
    ? new Worker(new URL('../workers/esrgan-gpu.worker.ts', import.meta.url), { type: 'module' })
    : new Worker(new URL('../workers/esrgan.worker.ts', import.meta.url), { type: 'module' });
  workerHasModel = false;
}

function sendTile(request: EsrganRequest): Promise<Float32Array> {
  if (idleTimer) clearTimeout(idleTimer);
  const current = worker!;
  const job = new Promise<Float32Array>((resolve, reject) => {
    current.onmessage = (event: MessageEvent<EsrganResponse>) => {
      if (event.data.ok) {
        workerHasModel = true;
        resolve(event.data.tile);
      } else {
        stopWorker();
        reject(new Error(event.data.error));
      }
    };
    current.onerror = (event) => {
      stopWorker();
      reject(new Error(event.message || 'The AI engine could not start'));
    };
    current.postMessage(request);
  });
  return limitAiJob(job, stopWorker).finally(() => {
    if (worker) idleTimer = setTimeout(stopWorker, IDLE_MS);
  });
}

/**
 * Runs one tile. When the GPU worker fails, it is dropped for the session
 * and the tile is run again on the CPU, which then needs the model again.
 */
async function runTile(request: EsrganRequest, loadModel: () => Promise<Uint8Array>): Promise<Float32Array> {
  await ensureWorker();
  if (!workerHasModel && !request.model) request = { ...request, model: await loadModel() };
  try {
    return await sendTile(request);
  } catch (error) {
    if (!workerOnGpu || error instanceof AiCancelled) throw error;
    gpuBroken = true;
    await ensureWorker();
    return sendTile({ ...request, model: await loadModel() });
  }
}

/** Whether the upscaler is running on the GPU (known after the first tile). */
export function aiUpscaleOnGpu(): boolean {
  return worker != null && workerOnGpu;
}

export class UpscaleCancelled extends Error {
  constructor() {
    super('Upscale cancelled');
  }
}

/** Halves an image with box filtering: 4× model output down to 2×. */
export function halveImage(src: ImageData): ImageData {
  const w = Math.max(1, Math.floor(src.width / 2));
  const h = Math.max(1, Math.floor(src.height / 2));
  const d = new Uint8ClampedArray(w * h * 4);
  const s = src.data;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i00 = (y * 2 * src.width + x * 2) * 4;
      const i10 = i00 + 4;
      const i01 = i00 + src.width * 4;
      const i11 = i01 + 4;
      const o = (y * w + x) * 4;
      // Weight colour by alpha so see-through pixels do not darken edges.
      const a = s[i00 + 3] + s[i10 + 3] + s[i01 + 3] + s[i11 + 3];
      for (let c = 0; c < 3; c++) {
        d[o + c] = a
          ? Math.round((s[i00 + c] * s[i00 + 3] + s[i10 + c] * s[i10 + 3] + s[i01 + c] * s[i01 + 3] + s[i11 + c] * s[i11 + 3]) / a)
          : 0;
      }
      d[o + 3] = Math.round(a / 4);
    }
  }
  return typeof ImageData !== 'undefined'
    ? new ImageData(d, w, h)
    : ({ data: d, width: w, height: h, colorSpace: 'srgb' } as ImageData);
}

/**
 * Enlarges `src` 2× or 4× with the AI model. `onProgress` gets 0..1.
 * Throws UpscaleCancelled when `isCancelled` turns true, and an Error when the
 * model cannot run.
 */
export async function aiUpscaleImageData(
  src: ImageData,
  scale: 2 | 4,
  onProgress?: (fraction: number, detail: string) => void,
  isCancelled?: () => boolean
): Promise<ImageData> {
  let cached: Uint8Array | null = null;
  const loadModel = async () => {
    if (cached) return cached;
    const download = createDownloadReporter();
    try {
      onProgress?.(0, 'Loading on-device AI model…');
      await prefetchEngine(workerOnGpu ? gpuEngineUrl : cpuEngineUrl, download.report);
      cached = await loadCachedModelBuffer(MODEL_URL, download.report);
      return cached;
    } finally {
      download.done();
    }
  };

  const { width: sw, height: sh, data } = src;
  const dw = sw * MODEL_SCALE;
  const dh = sh * MODEL_SCALE;
  // Alpha comes from Lanczos; colour is overwritten tile by tile below.
  const out = lanczosUpscale(src, dw, dh);
  const od = out.data;

  const tiles = planTiles(sw, sh);
  for (let t = 0; t < tiles.length; t++) {
    if (isCancelled?.()) throw new UpscaleCancelled();
    const tile = tiles[t];
    const { px, py, pw, ph } = tile;
    const plane = pw * ph;
    const input = new Float32Array(3 * plane);
    for (let y = 0; y < ph; y++) {
      for (let x = 0; x < pw; x++) {
        const si = ((py + y) * sw + px + x) * 4;
        const p = y * pw + x;
        input[p] = data[si] / 255;
        input[plane + p] = data[si + 1] / 255;
        input[2 * plane + p] = data[si + 2] / 255;
      }
    }
    // The tile buffer is not transferred, so a GPU failure can resend it to the CPU.
    const result = await runTile({ tile: input, width: pw, height: ph }, loadModel);

    const rw = pw * MODEL_SCALE;
    const rPlane = rw * ph * MODEL_SCALE;
    const ox = (tile.x - px) * MODEL_SCALE;
    const oy = (tile.y - py) * MODEL_SCALE;
    const cw = tile.width * MODEL_SCALE;
    const ch = tile.height * MODEL_SCALE;
    for (let y = 0; y < ch; y++) {
      const ry = oy + y;
      const dy = tile.y * MODEL_SCALE + y;
      for (let x = 0; x < cw; x++) {
        const r = ry * rw + ox + x;
        const o = (dy * dw + tile.x * MODEL_SCALE + x) * 4;
        for (let c = 0; c < 3; c++) {
          const v = result[c * rPlane + r] * 255;
          od[o + c] = v <= 0 ? 0 : v >= 255 ? 255 : Math.round(v);
        }
      }
    }
    onProgress?.((t + 1) / tiles.length, `Enhancing detail… ${t + 1} / ${tiles.length}`);
  }

  return scale === 4 ? out : halveImage(out);
}
