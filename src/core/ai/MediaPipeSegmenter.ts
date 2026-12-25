/**
 * On-device subject segmentation backed by MediaPipe's Image Segmenter.
 *
 * Everything (WASM runtime + .tflite weights) is self-hosted from /public, so
 * the editor keeps working with no API keys, no uploads and a strict CSP.
 * The models run in a worker, so the page keeps moving while they start (seconds
 * on a cold graphics chip). Where a worker cannot run them they run on the page.
 * The MediaPipe bundle is imported lazily — the main app bundle stays small and
 * the ~15 MB runtime is only fetched the first time a user runs an AI tool.
 */

import { notify } from '../../components/common/ToastContainer';
import {
  createMediaPipeTasks,
  runtimeFiles,
  type DetectedFace,
  type MediaPipeTasks,
  type NormalizedPoint,
  type OnStage,
  type RawAlphaMask,
  type SegmentEngine,
} from './mediaPipeTasks';
import { AiCancelled, cancelCheck, untilCancelled } from './aiCancel';
import { loadCachedModelBuffer, prefetchEngine } from './modelCache';
import { createDownloadReporter } from './modelDownloadProgress';
import type { MediaPipeJob, MediaPipeReply } from '../workers/mediapipe.worker';

export { loadCachedModelBuffer };
export type { DetectedFace, MaskEngine, NormalizedPoint, RawAlphaMask, SegmentEngine } from './mediaPipeTasks';

/**
 * Absolute URL of the deployed app root. The bundle lives in /assets, so the
 * parent of the current module URL is the app root — correct for root hosting,
 * sub-directory hosting and pretty routes alike.
 */
function appBase(): string {
  if (import.meta.env.DEV) return '';
  try {
    return new URL(/* @vite-ignore */ '../', import.meta.url).href.replace(/\/$/, '');
  } catch {
    return '';
  }
}

/** Absolute URL of a file in /public/models. */
export function modelUrl(file: string): string {
  return `${appBase()}/models/${file}`;
}

/** Address of the engine file the worker downloads. */
export const segmentEngineUrl = () => runtimeFiles(appBase() || location.origin, true).wasmBinaryPath;

let webglChecked: boolean | null = null;

/**
 * MediaPipe hands every image to its models through WebGL, even when the model
 * itself runs on the CPU. With WebGL turned off or missing (hardware
 * acceleration disabled, some virtual machines and privacy setups) every
 * MediaPipe task fails, so callers skip it at once and use their CPU path.
 */
export function mediaPipeAvailable(): boolean {
  if (webglChecked !== null) return webglChecked;
  try {
    const canvas = document.createElement('canvas');
    const gl = (canvas.getContext('webgl2') ?? canvas.getContext('webgl')) as WebGLRenderingContext | null;
    webglChecked = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webglChecked = false;
  }
  return webglChecked;
}

function noMediaPipe(): Promise<never> {
  return Promise.reject(new Error('MediaPipe needs WebGL, which this browser does not offer'));
}

let pageTasks: MediaPipeTasks | null = null;

/** The models on the main thread, for browsers whose workers cannot run them. */
function onPage(): MediaPipeTasks {
  pageTasks ??= createMediaPipeTasks({
    loadVision: () => import('@mediapipe/tasks-vision'),
    async loadRuntime() {
      const files = runtimeFiles(appBase(), false);
      const download = createDownloadReporter();
      await prefetchEngine(files.wasmBinaryPath, download.report).finally(download.done);
      return files;
    },
    delegates: ['GPU', 'CPU'],
    async loadModel(file) {
      const download = createDownloadReporter();
      return loadCachedModelBuffer(modelUrl(file), download.report).finally(download.done);
    },
  });
  return pageTasks;
}

/** The model or its engine could not be downloaded, so no other way of running it can work. */
export class DownloadError extends Error {}

/** A worker this long without a word has hung: starting the engine takes a few seconds, a slow phone maybe ten. */
const WORKER_SILENCE_MS = 60_000;

let worker: Worker | null = null;
let workerUsable = typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined';

function dropWorker(): void {
  worker?.terminate();
  worker = null;
  workerUsable = false;
}

async function runInWorker(canvas: HTMLCanvasElement, job: MediaPipeJob, onStage?: OnStage): Promise<unknown> {
  const image = await createImageBitmap(canvas);
  worker ??= new Worker(new URL('../workers/mediapipe.worker.ts', import.meta.url), { type: 'module' });
  const current = worker;
  const download = createDownloadReporter();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const answer = new Promise<unknown>((resolve, reject) => {
    const alive = () => {
      clearTimeout(timer);
      timer = setTimeout(() => reject(new Error('The AI worker stopped answering')), WORKER_SILENCE_MS);
    };
    alive();
    current.onmessage = ({ data }: MessageEvent<MediaPipeReply>) => {
      alive();
      if (data.type === 'stage') onStage?.(data.stage);
      else if (data.type === 'download') download.report(data.loaded, data.total);
      else if (data.type === 'downloaded') download.done();
      else if (data.type === 'done') resolve(data.result);
      else reject(data.download ? new DownloadError(data.error) : new Error(data.error));
    };
    current.onerror = (event) => reject(new Error(event.message || 'The AI engine could not start'));
    current.postMessage({ job, image, base: appBase() || location.origin }, [image]);
  });
  return untilCancelled(answer, () => {
    worker?.terminate();
    worker = null;
  }).finally(() => clearTimeout(timer));
}

/** Runs one job after any other in-flight one: MediaPipe models are stateful. */
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(canvas: HTMLCanvasElement, job: MediaPipeJob, onStage: OnStage | undefined, page: () => Promise<T>): Promise<T> {
  if (!mediaPipeAvailable()) return noMediaPipe();
  const check = cancelCheck();
  const run = async (): Promise<T> => {
    check();
    if (workerUsable) {
      try {
        return (await runInWorker(canvas, job, onStage)) as T;
      } catch (error) {
        if (error instanceof AiCancelled) throw error;
        if (error instanceof DownloadError) {
          notify('The AI model could not be downloaded, so the result may be less exact. Check your internet connection and try again.', 'warn');
          throw error;
        }
        console.warn('[ai] The AI worker failed; running on the page instead.', error);
        dropWorker();
      }
    }
    return page();
  };
  const task = queue.then(run, run);
  queue = task.catch(() => undefined);
  return task;
}

/** Runs one segmentation pass, serialised with any other in-flight pass. */
export function segmentSubject(
  canvas: HTMLCanvasElement,
  engine: SegmentEngine,
  onStage?: OnStage
): Promise<RawAlphaMask | null> {
  return enqueue(canvas, { task: 'segment', engine }, onStage, () => onPage().segment(canvas, engine, onStage));
}

/** Face and body skin confidence, with the 16 MB people model, on the shared queue. */
export function segmentSkin(canvas: HTMLCanvasElement, onStage?: OnStage): Promise<RawAlphaMask | null> {
  return enqueue(canvas, { task: 'skin' }, onStage, () => onPage().skin(canvas, onStage));
}

/** Runs MediaPipe BlazeFace detection, serialized on the shared MediaPipe queue. */
export function detectFaces(canvas: HTMLCanvasElement, onStage?: OnStage): Promise<DetectedFace[]> {
  return enqueue(canvas, { task: 'faces' }, onStage, () => onPage().faces(canvas, onStage));
}

/**
 * Segments whatever object lies under the given points (any kind of object,
 * not only people), serialised on the shared MediaPipe queue.
 */
export function segmentAtPoints(
  canvas: HTMLCanvasElement,
  points: NormalizedPoint[],
  onStage?: OnStage
): Promise<RawAlphaMask | null> {
  return enqueue(canvas, { task: 'points', points }, onStage, () => onPage().points(canvas, points, onStage));
}
