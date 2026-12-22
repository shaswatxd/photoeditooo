/**
 * On-device depth estimation with Depth Anything V2 Small (Apache-2.0, see
 * public/models). The 27 MB model and its runtime are downloaded only when a
 * depth tool is first used, and the photo never leaves the device.
 */
import type { Layer } from '../Layer';
import { loadCachedModelBuffer } from './MediaPipeSegmenter';
import { createDownloadReporter } from './modelDownloadProgress';
import { depthInputSize } from './depthMaps';
import type { DepthRequest, DepthResponse } from '../workers/depth.worker';

const MODEL_URL = '/models/depth_anything_v2_small_int8.onnx';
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
let workerHasModel = false;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function stopWorker() {
  worker?.terminate();
  worker = null;
  workerHasModel = false;
}

function run(request: DepthRequest): Promise<Float32Array> {
  if (idleTimer) clearTimeout(idleTimer);
  if (!worker) {
    worker = new Worker(new URL('../workers/depth.worker.ts', import.meta.url), { type: 'module' });
    workerHasModel = false;
  }
  const current = worker;
  return new Promise<Float32Array>((resolve, reject) => {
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
    current.postMessage(request, [request.image.buffer]);
  }).finally(() => {
    if (worker) idleTimer = setTimeout(stopWorker, IDLE_MS);
  });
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
  const job = queue.then(
    () => estimate(layer, onProgress),
    () => estimate(layer, onProgress)
  );
  queue = job.catch(() => undefined);
  return job.then((map) => {
    cache = { key, map };
    return map;
  });
}

async function estimate(layer: Layer, onProgress?: DepthProgress): Promise<DepthMap> {
  let model: Uint8Array | undefined;
  if (!workerHasModel) {
    onProgress?.(20, 'Loading on-device depth model…');
    const download = createDownloadReporter();
    try {
      model = await loadCachedModelBuffer(MODEL_URL, download.report);
    } finally {
      download.done();
    }
  }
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
  onProgress?.(55, 'Measuring depth…');
  const raw = await run({ model, image, width, height });
  return { raw, width, height };
}
