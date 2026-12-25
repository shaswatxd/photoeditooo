/**
 * Optional AI fill for "Remove object" (MI-GAN, MIT licence, see public/models).
 * The model and its runtime are downloaded only when this is first used, and the
 * photo never leaves the device.
 */
import { loadCachedModelBuffer } from './MediaPipeSegmenter';
import { limitAiJob } from './aiWorkerLimit';
import { prefetchEngine } from './modelCache';
import cpuEngineUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { createDownloadReporter } from './modelDownloadProgress';
import type { MiganRequest, MiganResponse } from '../workers/migan.worker';

const SIZE = 512;
const MODEL_URL = '/models/migan.onnx';

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * The part of the image the model looks at: the hole with as much again around it,
 * at least 512 px so small objects are filled at full resolution.
 */
export function cropAroundHole(hole: Uint8Array, width: number, height: number): Box | null {
  let x0 = width, y0 = height, x1 = -1, y1 = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (hole[y * width + x]) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 < 0) return null;

  const side = Math.max(SIZE, Math.max(x1 - x0 + 1, y1 - y0 + 1) * 2);
  const w = Math.min(width, side);
  const h = Math.min(height, side);
  const clamp = (v: number, max: number) => Math.max(0, Math.min(max, Math.round(v)));
  return {
    x: clamp((x0 + x1 + 1 - w) / 2, width - w),
    y: clamp((y0 + y1 + 1 - h) / 2, height - h),
    width: w,
    height: h,
  };
}

/** Model mask for a crop: a model pixel is filled when any source pixel under it is. */
export function modelMask(hole: Uint8Array, width: number, box: Box): Uint8Array {
  const mask = new Uint8Array(SIZE * SIZE).fill(255);
  for (let y = 0; y < box.height; y++)
    for (let x = 0; x < box.width; x++) {
      if (!hole[(box.y + y) * width + box.x + x]) continue;
      const xEnd = Math.ceil(((x + 1) * SIZE) / box.width);
      const yEnd = Math.ceil(((y + 1) * SIZE) / box.height);
      for (let my = Math.floor((y * SIZE) / box.height); my < yEnd; my++)
        for (let mx = Math.floor((x * SIZE) / box.width); mx < xEnd; mx++) mask[my * SIZE + mx] = 0;
    }
  return mask;
}

function canvas2d(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas is not available');
  return { canvas, ctx };
}

/** Drop the loaded model after this long unused, to give its memory back. */
const IDLE_MS = 5 * 60_000;
let worker: Worker | null = null;
let workerHasModel = false;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function stopWorker() {
  worker?.terminate();
  worker = null;
  workerHasModel = false;
}

/**
 * Whether this device should be offered the AI fill. The model needs about
 * 33 MB of download and a few hundred MB of memory while it runs; on a phone
 * with little memory that is slow or closes the tab, so such devices keep the
 * texture fill only. Browsers that do not report memory are judged by cores.
 */
export function canRunAiInpaint(
  nav: { deviceMemory?: number; hardwareConcurrency?: number } | undefined = typeof navigator !== 'undefined'
    ? (navigator as { deviceMemory?: number; hardwareConcurrency?: number })
    : undefined
): boolean {
  if (typeof WebAssembly === 'undefined' || !nav) return false;
  if (typeof nav.deviceMemory === 'number' && nav.deviceMemory < 4) return false;
  if (typeof nav.hardwareConcurrency === 'number' && nav.hardwareConcurrency < 4) return false;
  return true;
}

/** True when the model is loaded, so the next fill starts at once. */
export function isAiInpaintWarm(): boolean {
  return workerHasModel;
}

let runQueue: Promise<unknown> = Promise.resolve();

function runModel(request: MiganRequest): Promise<Uint8Array> {
  const job = runQueue.then(
    () => executeModel(request),
    () => executeModel(request)
  );
  runQueue = job.catch(() => undefined);
  return job;
}

function executeModel(request: MiganRequest): Promise<Uint8Array> {
  if (idleTimer) clearTimeout(idleTimer);
  if (!worker) {
    worker = new Worker(new URL('../workers/migan.worker.ts', import.meta.url), { type: 'module' });
    workerHasModel = false;
  }
  const current = worker;
  const job = new Promise<Uint8Array>((resolve, reject) => {
    current.onmessage = (event: MessageEvent<MiganResponse>) => {
      if (event.data.ok) {
        workerHasModel = true;
        resolve(event.data.image);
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
 * Per-channel shift that makes the fill match the photo: the model's output and
 * the real pixels are compared on a thin ring just outside the hole. Resizing
 * and the model itself can drift the colour a little, which shows as a seam.
 */
export function fillColorShift(
  original: Uint8ClampedArray,
  fill: Uint8ClampedArray,
  hole: Uint8Array,
  width: number,
  height: number,
  ring = 6
): [number, number, number] {
  // Grow the hole by `ring` px (square), in two passes.
  const rows = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (!hole[y * width + x]) continue;
      for (let k = Math.max(0, x - ring); k <= Math.min(width - 1, x + ring); k++) rows[y * width + k] = 1;
    }
  const sum = [0, 0, 0];
  let count = 0;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const p = y * width + x;
      if (hole[p]) continue;
      let near = false;
      for (let k = Math.max(0, y - ring); k <= Math.min(height - 1, y + ring) && !near; k++) near = rows[k * width + x] === 1;
      if (!near) continue;
      for (let c = 0; c < 3; c++) sum[c] += original[p * 4 + c] - fill[p * 4 + c];
      count++;
    }
  if (!count) return [0, 0, 0];
  const LIMIT = 40;
  return sum.map((v) => Math.max(-LIMIT, Math.min(LIMIT, Math.round(v / count)))) as [number, number, number];
}

/**
 * Returns `source` with the hole pixels redrawn by the model, as the crop that
 * changed and where it belongs. Pixels outside the hole are untouched.
 */
export async function aiInpaint(
  source: HTMLCanvasElement | OffscreenCanvas,
  hole: Uint8Array
): Promise<{ box: Box; pixels: ImageData } | null> {
  const { width, height } = source;
  const box = cropAroundHole(hole, width, height);
  if (!box) return null;

  // The worker keeps the model once it has it: read it again only when it does not.
  let model: Uint8Array | undefined;
  if (!workerHasModel) {
    const download = createDownloadReporter();
    try {
      await prefetchEngine(cpuEngineUrl, download.report);
      model = await loadCachedModelBuffer(MODEL_URL, download.report);
    } finally {
      download.done();
    }
  }

  const small = canvas2d(SIZE, SIZE);
  small.ctx.drawImage(source, box.x, box.y, box.width, box.height, 0, 0, SIZE, SIZE);
  const rgba = small.ctx.getImageData(0, 0, SIZE, SIZE);
  const image = new Uint8Array(3 * SIZE * SIZE);
  for (let p = 0; p < SIZE * SIZE; p++)
    for (let c = 0; c < 3; c++) image[c * SIZE * SIZE + p] = rgba.data[p * 4 + c];

  const filled = await runModel({ model, image, mask: modelMask(hole, width, box) });
  for (let p = 0; p < SIZE * SIZE; p++) {
    for (let c = 0; c < 3; c++) rgba.data[p * 4 + c] = filled[c * SIZE * SIZE + p];
    rgba.data[p * 4 + 3] = 255;
  }
  small.ctx.putImageData(rgba, 0, 0);

  const large = canvas2d(box.width, box.height);
  large.ctx.imageSmoothingQuality = 'high';
  large.ctx.drawImage(small.canvas, 0, 0, box.width, box.height);
  const result = large.ctx.getImageData(0, 0, box.width, box.height);

  const original = canvas2d(box.width, box.height);
  original.ctx.drawImage(source, box.x, box.y, box.width, box.height, 0, 0, box.width, box.height);
  const pixels = original.ctx.getImageData(0, 0, box.width, box.height);
  const holeCrop = new Uint8Array(box.width * box.height);
  for (let y = 0; y < box.height; y++)
    for (let x = 0; x < box.width; x++) holeCrop[y * box.width + x] = hole[(box.y + y) * width + box.x + x];
  const shift = fillColorShift(pixels.data, result.data, holeCrop, box.width, box.height);
  for (let p = 0; p < holeCrop.length; p++) {
    if (!holeCrop[p]) continue;
    for (let c = 0; c < 3; c++) pixels.data[p * 4 + c] = result.data[p * 4 + c] + shift[c];
  }
  return { box, pixels };
}

/**
 * Fingerprint of the hole pixels, to tell whether a fill is still on the layer.
 * `data` covers the whole layer, or only `box` (in a layer `width` px wide).
 */
export function holeFingerprint(
  data: Uint8ClampedArray,
  hole: Uint8Array,
  width?: number,
  box?: Box
): number {
  let hash = 0x811c9dc5;
  if (!box || width === undefined) {
    for (let p = 0; p < hole.length; p++) {
      if (!hole[p]) continue;
      for (let c = 0; c < 4; c++) hash = Math.imul(hash ^ data[p * 4 + c], 0x01000193);
    }
    return hash >>> 0;
  }
  for (let y = 0; y < box.height; y++)
    for (let x = 0; x < box.width; x++) {
      if (!hole[(box.y + y) * width + box.x + x]) continue;
      const i = (y * box.width + x) * 4;
      for (let c = 0; c < 4; c++) hash = Math.imul(hash ^ data[i + c], 0x01000193);
    }
  return hash >>> 0;
}
