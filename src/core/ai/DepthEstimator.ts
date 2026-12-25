/**
 * On-device depth estimation with Depth Anything V2 Small (Apache-2.0, see
 * public/models). The model and its runtime are downloaded only when a depth
 * tool is first used, and the photo never leaves the device.
 *
 * Computers with WebGPU run the 16-bit model (50 MB) on the GPU, which is over ten
 * times faster and more accurate. Everything else runs the 8-bit one (27 MB) on the
 * CPU; the GPU cannot speed that one up.
 */
import type { Layer } from '../Layer';
import { loadCachedModelBuffer } from './MediaPipeSegmenter';
import { AiCancelled, cancelCheck } from './aiCancel';
import { limitAiJob } from './aiWorkerLimit';
import { prefetchEngine } from './modelCache';
import cpuEngineUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import gpuEngineUrl from 'onnxruntime-web/ort-wasm-simd-threaded.asyncify.wasm?url';
import { createDownloadReporter } from './modelDownloadProgress';
import { hasWebGpu, prefersSmallDownloads } from '../gpu/webgpuSupport';
import { depthInputSize } from './depthMaps';
import type { DepthRequest, DepthResponse } from '../workers/depth.worker';

const CPU_MODEL_URL = '/models/depth_anything_v2_small_int8.onnx';
const GPU_MODEL_URL = '/models/depth_anything_v2_small_fp16.onnx';
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

export interface DepthMap {
  /** Relative inverse depth, larger is nearer; open sky is near zero. */
  raw: Float32Array;
  width: number;
  height: number;
}

export type DepthProgress = (percent: number, detail: string) => void;

/** Thrown when this device is too small to run the depth model. */
export class DepthUnsupported extends Error {
  constructor() {
    super('The depth model needs a device with at least 4 GB of memory');
  }
}

/**
 * Whether this device should run the depth model: it needs a few hundred MB
 * while it runs, which can close the tab on a phone with little memory. Same
 * rule as Remove object and AI upscale. Browsers that do not report memory run it.
 */
export function canRunDepth(
  nav: { deviceMemory?: number } | undefined = typeof navigator !== 'undefined'
    ? (navigator as { deviceMemory?: number })
    : undefined
): boolean {
  if (typeof WebAssembly === 'undefined') return false;
  return !(nav && typeof nav.deviceMemory === 'number' && nav.deviceMemory < 4);
}

const IDLE_MS = 5 * 60_000;
let worker: Worker | null = null;
let workerOnGpu = false;
/** Set once the GPU has failed, so later runs go straight to the CPU. */
let gpuBroken = false;
let workerHasModel = false;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function stopWorker() {
  worker?.terminate();
  worker = null;
  workerHasModel = false;
}

async function ensureWorker(): Promise<void> {
  if (idleTimer) clearTimeout(idleTimer);
  if (worker) return;
  workerOnGpu = !gpuBroken && !prefersSmallDownloads() && (await hasWebGpu(['shader-f16']));
  worker = workerOnGpu
    ? new Worker(new URL('../workers/depth-gpu.worker.ts', import.meta.url), { type: 'module' })
    : new Worker(new URL('../workers/depth.worker.ts', import.meta.url), { type: 'module' });
  workerHasModel = false;
}

/** False for output no photo gives: a GPU driver fault shows up as NaN or one flat value. */
export function isUsableDepth(raw: Float32Array): boolean {
  let min = Infinity;
  let max = -Infinity;
  for (const v of raw) {
    if (!Number.isFinite(v)) return false;
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return max > min;
}

function send(request: DepthRequest): Promise<Float32Array> {
  const current = worker!;
  const job = new Promise<Float32Array>((resolve, reject) => {
    current.onmessage = (event: MessageEvent<DepthResponse>) => {
      if (event.data.ok) {
        workerHasModel = true;
        resolve(event.data.depth);
      } else {
        stopWorker();
        reject(new Error(event.data.error));
      }
    };
    current.onerror = (event) => {
      stopWorker();
      reject(new Error(event.message || 'The AI engine could not start'));
    };
    // The image is copied, not moved, so a GPU failure can send it again to the CPU.
    current.postMessage(request);
  });
  return limitAiJob(job, stopWorker).finally(() => {
    if (worker) idleTimer = setTimeout(stopWorker, IDLE_MS);
  });
}

async function loadModel(onProgress?: DepthProgress): Promise<Uint8Array> {
  onProgress?.(20, 'Loading on-device depth model…');
  const download = createDownloadReporter();
  try {
    await prefetchEngine(workerOnGpu ? gpuEngineUrl : cpuEngineUrl, download.report);
    return await loadCachedModelBuffer(workerOnGpu ? GPU_MODEL_URL : CPU_MODEL_URL, download.report);
  } finally {
    download.done();
  }
}

/** Runs the model; when the GPU cannot, it is dropped for the session and the CPU takes over. */
async function run(request: DepthRequest, check: () => void, onProgress?: DepthProgress): Promise<Float32Array> {
  const attempt = async () => {
    check();
    await ensureWorker();
    check();
    const model = workerHasModel ? undefined : await loadModel(onProgress);
    onProgress?.(55, 'Measuring depth…');
    return send({ ...request, model });
  };
  try {
    const raw = await attempt();
    if (workerOnGpu && !isUsableDepth(raw)) throw new Error('The GPU returned no usable depth');
    return raw;
  } catch (error) {
    if (!workerOnGpu || error instanceof AiCancelled) throw error;
    gpuBroken = true;
    stopWorker();
    return attempt();
  }
}

let queue: Promise<unknown> = Promise.resolve();
let cache: { key: string; map: DepthMap } | null = null;

/**
 * Depth of a layer at model resolution. The last result is kept, so moving a
 * slider or running a second depth tool on the same pixels is instant.
 * Throws when the model cannot run.
 */
export function estimateLayerDepth(layer: Layer, onProgress?: DepthProgress): Promise<DepthMap> {
  if (!canRunDepth()) return Promise.reject(new DepthUnsupported());
  layer.settlePixelWrites();
  const key = `${layer.id}|${layer.contentVersion}|${layer.width}x${layer.height}`;
  if (cache && cache.key === key) return Promise.resolve(cache.map);
  const check = cancelCheck();
  const job = queue.then(
    () => estimate(layer, check, onProgress),
    () => estimate(layer, check, onProgress)
  );
  queue = job.catch(() => undefined);
  return job.then((map) => {
    cache = { key, map };
    return map;
  });
}

async function estimate(layer: Layer, check: () => void, onProgress?: DepthProgress): Promise<DepthMap> {
  const { width, height } = depthInputSize(layer.width, layer.height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available');
  ctx.imageSmoothingQuality = 'high';
  // Transparent areas read as white, like the paper they would print on.
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(layer.canvas, 0, 0, width, height);
  const data = ctx.getImageData(0, 0, width, height).data;
  const plane = width * height;
  const image = new Float32Array(3 * plane);
  for (let p = 0; p < plane; p++) {
    for (let c = 0; c < 3; c++) image[c * plane + p] = (data[p * 4 + c] / 255 - MEAN[c]) / STD[c];
  }
  const raw = await run({ image, width, height }, check, onProgress);
  return { raw, width, height };
}
