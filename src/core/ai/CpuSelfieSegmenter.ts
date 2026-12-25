/**
 * Person segmentation that needs no WebGL. MediaPipe hands every image to its
 * models through WebGL, so with WebGL off or missing its models cannot run and
 * Select subject / Remove background fell back to a rough colour-contrast guess.
 * This runs the same selfie segmenter on the CPU through onnxruntime-web, which
 * the editor already ships for the AI object fill.
 *
 * public/models/selfie_segmenter.onnx is public/models/selfie_segmenter.tflite
 * (Apache 2.0) converted with tf2onnx; the one custom op it uses,
 * Convolution2DTransposeBias, was replaced by the standard ONNX ConvTranspose
 * with the same weights. Its output matches the original to within 3e-5.
 */
import { loadCachedModelBuffer, modelUrl, RawAlphaMask } from './MediaPipeSegmenter';
import { limitAiJob } from './aiWorkerLimit';
import { prefetchEngine } from './modelCache';
import cpuEngineUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import { createDownloadReporter } from './modelDownloadProgress';
import type { SelfieRequest, SelfieResponse } from '../workers/selfie.worker';

/** The model's input and output are 256×256. */
export const SELFIE_SIZE = 256;
const MODEL_FILE = 'selfie_segmenter.onnx';
/** Drop the loaded model after this long unused, to give its memory back. */
const IDLE_MS = 5 * 60_000;

/** RGBA pixels of a 256×256 image as the model's input: RGB, 0..1, channels last. */
export function toModelInput(rgba: Uint8ClampedArray): Float32Array {
  const pixels = SELFIE_SIZE * SELFIE_SIZE;
  if (rgba.length < pixels * 4) throw new Error('Expected a 256×256 image');
  const input = new Float32Array(pixels * 3);
  for (let p = 0; p < pixels; p++) {
    input[p * 3] = rgba[p * 4] / 255;
    input[p * 3 + 1] = rgba[p * 4 + 1] / 255;
    input[p * 3 + 2] = rgba[p * 4 + 2] / 255;
  }
  return input;
}

/** Bilinear resize of a confidence map, clamped to 0..1, with the mean as coverage. */
export function resizeConfidence(
  source: Float32Array,
  sw: number,
  sh: number,
  dw: number,
  dh: number
): { alpha: Float32Array; coverage: number } {
  const alpha = new Float32Array(dw * dh);
  const scaleX = sw / dw;
  const scaleY = sh / dh;
  let sum = 0;
  for (let y = 0; y < dh; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) * scaleY - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const wy = fy - y0;
    for (let x = 0; x < dw; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) * scaleX - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const wx = fx - x0;
      const top = source[y0 * sw + x0] + (source[y0 * sw + x1] - source[y0 * sw + x0]) * wx;
      const bottom = source[y1 * sw + x0] + (source[y1 * sw + x1] - source[y1 * sw + x0]) * wx;
      const raw = top + (bottom - top) * wy;
      const value = raw > 0 ? (raw < 1 ? raw : 1) : 0;
      alpha[y * dw + x] = value;
      sum += value;
    }
  }
  return { alpha, coverage: alpha.length ? sum / alpha.length : 0 };
}

let worker: Worker | null = null;
let workerHasModel = false;
let idleTimer: ReturnType<typeof setTimeout> | null = null;

function stopWorker(): void {
  worker?.terminate();
  worker = null;
  workerHasModel = false;
}

let runQueue: Promise<unknown> = Promise.resolve();

function runModel(request: SelfieRequest): Promise<Float32Array> {
  const job = runQueue.then(
    () => executeModel(request),
    () => executeModel(request)
  );
  runQueue = job.catch(() => undefined);
  return job;
}

function executeModel(request: SelfieRequest): Promise<Float32Array> {
  if (idleTimer) clearTimeout(idleTimer);
  if (!worker) {
    worker = new Worker(new URL('../workers/selfie.worker.ts', import.meta.url), { type: 'module' });
    workerHasModel = false;
  }
  const current = worker;
  const job = new Promise<Float32Array>((resolve, reject) => {
    current.onmessage = (event: MessageEvent<SelfieResponse>) => {
      if (event.data.ok) {
        workerHasModel = true;
        resolve(event.data.confidence);
      } else {
        stopWorker();
        reject(new Error(event.data.error));
      }
    };
    current.onerror = (event) => {
      stopWorker();
      reject(new Error(event.message || 'The AI engine could not start'));
    };
    current.postMessage(request, [request.input.buffer]);
  });
  return limitAiJob(job, stopWorker).finally(() => {
    if (worker) idleTimer = setTimeout(stopWorker, IDLE_MS);
  });
}

/**
 * Person confidence for `canvas` (0..1 per pixel, at the canvas size), from the
 * selfie segmenter run on the CPU. Throws when the runtime cannot start.
 */
export async function segmentPersonOnCpu(
  canvas: HTMLCanvasElement,
  onStage?: (stage: 'loading-model' | 'running-inference') => void
): Promise<RawAlphaMask> {
  onStage?.('loading-model');
  let model: Uint8Array | undefined;
  if (!workerHasModel) {
    const download = createDownloadReporter();
    try {
      await prefetchEngine(cpuEngineUrl, download.report);
      model = await loadCachedModelBuffer(modelUrl(MODEL_FILE), download.report);
    } finally {
      download.done();
    }
  }

  const small = document.createElement('canvas');
  small.width = SELFIE_SIZE;
  small.height = SELFIE_SIZE;
  const ctx = small.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('2d context unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(canvas, 0, 0, SELFIE_SIZE, SELFIE_SIZE);
  const input = toModelInput(ctx.getImageData(0, 0, SELFIE_SIZE, SELFIE_SIZE).data);

  onStage?.('running-inference');
  const confidence = await runModel({ model, input });
  if (confidence.length !== SELFIE_SIZE * SELFIE_SIZE) throw new Error('Unexpected model output');
  const { alpha, coverage } = resizeConfidence(
    confidence,
    SELFIE_SIZE,
    SELFIE_SIZE,
    canvas.width,
    canvas.height
  );
  return { alpha, width: canvas.width, height: canvas.height, engine: 'selfie', coverage };
}
