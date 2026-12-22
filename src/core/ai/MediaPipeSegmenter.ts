/**
 * On-device subject segmentation backed by MediaPipe's Image Segmenter.
 *
 * Everything (WASM runtime + .tflite weights) is self-hosted from /public, so
 * the editor keeps working with no API keys, no uploads and a strict CSP.
 * The MediaPipe bundle is imported lazily — the main app bundle stays small and
 * the ~15 MB runtime is only fetched the first time a user runs an AI tool.
 */

import { createDownloadReporter } from './modelDownloadProgress';
import { MODEL_BYTES } from './modelSizes';

export type SegmentEngine = 'selfie-multiclass' | 'selfie' | 'deeplab' | 'magic-touch';
/** What produced a mask: a segmentation model, or the depth model (sky). */
export type MaskEngine = SegmentEngine | 'depth';

export interface DetectedFace {
  x: number;
  y: number;
  width: number;
  height: number;
  score: number;
}

export interface RawAlphaMask {
  /** Foreground confidence per pixel (0..1), row-major. */
  alpha: Float32Array;
  width: number;
  height: number;
  engine: MaskEngine;
  /** Foreground share of the frame — used to detect "no subject found". */
  coverage: number;
}

const MODELS: Record<SegmentEngine, string> = {
  'selfie-multiclass': 'selfie_multiclass_256x256.tflite',
  selfie: 'selfie_segmenter.tflite',
  deeplab: 'deeplab_v3.tflite',
  'magic-touch': 'magic_touch.tflite',
};

interface SegMaskLike {
  width: number;
  height: number;
  getAsFloat32Array(): Float32Array;
  close?: () => void;
}

interface SegResultLike {
  confidenceMasks?: SegMaskLike[];
  close?: () => void;
}

interface SegmenterLike {
  segment(image: HTMLCanvasElement): SegResultLike;
}

interface FaceDetectorLike {
  detect(image: HTMLCanvasElement): {
    detections: Array<{
      boundingBox?: { originX: number; originY: number; width: number; height: number };
      categories?: Array<{ score?: number }>;
    }>;
  };
}

type VisionModule = typeof import('@mediapipe/tasks-vision');

let visionModule: Promise<VisionModule> | null = null;
let filesetPromise: Promise<unknown> | null = null;
const segmenterCache = new Map<SegmentEngine, Promise<SegmenterLike>>();
let faceDetectorPromise: Promise<FaceDetectorLike> | null = null;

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

function loadVision(): Promise<VisionModule> {
  if (!visionModule) visionModule = import('@mediapipe/tasks-vision');
  return visionModule;
}

function getFileset(): Promise<unknown> {
  if (!filesetPromise) {
    filesetPromise = (async () => {
      const vision = await loadVision();
      return vision.FilesetResolver.forVisionTasks(`${appBase()}/mediapipe/wasm`);
    })().catch((error) => {
      filesetPromise = null;
      throw error;
    });
  }
  return filesetPromise;
}

const MODEL_CACHE_NAME = 'photoeditooo-models-v1';

export async function loadCachedModelBuffer(
  url: string,
  onProgress?: (loadedBytes: number, totalBytes: number | null) => void
): Promise<Uint8Array> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached && cached.ok) {
        const buf = new Uint8Array(await cached.arrayBuffer());
        return buf;
      }
    } catch {
      // Cache Storage unavailable (e.g. private browsing) — fetch directly.
    }
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch AI model (${response.status})`);
  }

  const totalHeader = Number(response.headers.get('content-length') || 0);
  // The known size wins: Content-Length is missing or counts compressed bytes.
  const knownBytes = MODEL_BYTES[url.slice(url.lastIndexOf('/') + 1)];
  const totalBytes = knownBytes ?? (totalHeader > 0 ? totalHeader : null);
  let bytes: Uint8Array;

  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.(loaded, totalBytes);
      }
    }
    bytes = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    bytes = new Uint8Array(await response.arrayBuffer());
    onProgress?.(bytes.byteLength, bytes.byteLength);
  }

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      await cache.put(
        url,
        new Response(bytes.slice().buffer, {
          headers: { 'Content-Type': 'application/octet-stream' },
        })
      );
    } catch {
      // Ignore cache write errors (quota/private mode).
    }
  }

  return bytes;
}

async function createSegmenter(engine: SegmentEngine): Promise<SegmenterLike> {
  const vision = await loadVision();
  const fileset = await getFileset();
  const modelAssetPath = modelUrl(MODELS[engine]);
  const download = createDownloadReporter();
  const modelAssetBuffer = await loadCachedModelBuffer(modelAssetPath, download.report).finally(
    download.done
  );

  const build = (delegate: 'GPU' | 'CPU') =>
    vision.ImageSegmenter.createFromOptions(fileset as never, {
      baseOptions: { modelAssetBuffer: modelAssetBuffer.slice(), delegate },
      runningMode: 'IMAGE',
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });

  try {
    return (await build('GPU')) as unknown as SegmenterLike;
  } catch {
    // Headless / software-rendered browsers have no WebGL2 — fall back to CPU.
    return (await build('CPU')) as unknown as SegmenterLike;
  }
}

function getSegmenter(engine: SegmentEngine): Promise<SegmenterLike> {
  let pending = segmenterCache.get(engine);
  if (!pending) {
    pending = createSegmenter(engine);
    segmenterCache.set(engine, pending);
    pending.catch(() => segmenterCache.delete(engine));
  }
  return pending;
}

/** MediaPipe segmenters are stateful: never run two inferences at once. */
let queue: Promise<unknown> = Promise.resolve();

async function runSegmentation(
  canvas: HTMLCanvasElement,
  engine: SegmentEngine,
  onStage?: (stage: 'loading-model' | 'running-inference') => void
): Promise<RawAlphaMask | null> {
  onStage?.('loading-model');
  const segmenter = await getSegmenter(engine);
  onStage?.('running-inference');
  const result = segmenter.segment(canvas);

  try {
    const masks = result.confidenceMasks ?? [];
    const primary = masks[0];
    if (!primary) return null;

    const raw = primary.getAsFloat32Array();
    const width = primary.width;
    const height = primary.height;

    // Channel 0 is "background" for the multi-class models (deeplab_v3,
    // selfie_multiclass) but the single "person" channel for the binary
    // selfie_segmenter. Verify against the frame border, which is background
    // in virtually every real-world photo, instead of trusting model order.
    let borderSum = 0;
    let borderCount = 0;
    let centerSum = 0;
    let centerCount = 0;
    for (let y = 0; y < height; y += 2) {
      for (let x = 0; x < width; x += 2) {
        const value = raw[y * width + x];
        if (x < 3 || y < 3 || x >= width - 3 || y >= height - 3) {
          borderSum += value;
          borderCount++;
        } else if (x > width * 0.3 && x < width * 0.7 && y > height * 0.3 && y < height * 0.7) {
          centerSum += value;
          centerCount++;
        }
      }
    }

    const borderMean = borderCount ? borderSum / borderCount : 0;
    const centerMean = centerCount ? centerSum / centerCount : 0;
    // Border heavier than center => this channel is background.
    const channelIsBackground = borderMean > centerMean;

    const alpha = new Float32Array(raw.length);
    let sum = 0;
    for (let i = 0; i < raw.length; i++) {
      const value = channelIsBackground ? 1 - raw[i] : raw[i];
      const clamped = value < 0 ? 0 : value > 1 ? 1 : value;
      alpha[i] = clamped;
      sum += clamped;
    }

    return {
      alpha,
      width,
      height,
      engine,
      coverage: raw.length > 0 ? sum / raw.length : 0,
    };
  } finally {
    result.close?.();
  }
}

/** Runs one segmentation pass, serialised with any other in-flight pass. */
export function segmentSubject(
  canvas: HTMLCanvasElement,
  engine: SegmentEngine,
  onStage?: (stage: 'loading-model' | 'running-inference') => void
): Promise<RawAlphaMask | null> {
  if (!mediaPipeAvailable()) return noMediaPipe();
  const task = queue.then(
    () => runSegmentation(canvas, engine, onStage),
    () => runSegmentation(canvas, engine, onStage)
  );
  queue = task.catch(() => undefined);
  return task;
}

/** selfie_multiclass channels: 0 background, 1 hair, 2 body skin, 3 face skin, 4 clothes, 5 other. */
const SKIN_CHANNELS = [2, 3];

async function runSkin(
  canvas: HTMLCanvasElement,
  onStage?: (stage: 'loading-model' | 'running-inference') => void
): Promise<RawAlphaMask | null> {
  onStage?.('loading-model');
  const segmenter = await getSegmenter('selfie-multiclass');
  onStage?.('running-inference');
  const result = segmenter.segment(canvas);
  try {
    const masks = result.confidenceMasks ?? [];
    if (masks.length < 4) return null;
    const { width, height } = masks[0];
    const alpha = new Float32Array(width * height);
    for (const c of SKIN_CHANNELS) {
      const data = masks[c].getAsFloat32Array();
      for (let i = 0; i < alpha.length; i++) alpha[i] += data[i];
    }
    let sum = 0;
    for (let i = 0; i < alpha.length; i++) {
      alpha[i] = Math.min(1, Math.max(0, alpha[i]));
      sum += alpha[i];
    }
    return { alpha, width, height, engine: 'selfie-multiclass', coverage: alpha.length ? sum / alpha.length : 0 };
  } finally {
    result.close?.();
  }
}

/** Face and body skin confidence, with the 16 MB people model, on the shared queue. */
export function segmentSkin(
  canvas: HTMLCanvasElement,
  onStage?: (stage: 'loading-model' | 'running-inference') => void
): Promise<RawAlphaMask | null> {
  if (!mediaPipeAvailable()) return noMediaPipe();
  const task = queue.then(
    () => runSkin(canvas, onStage),
    () => runSkin(canvas, onStage)
  );
  queue = task.catch(() => undefined);
  return task;
}

/** Pre-loads the WASM runtime in the background (best effort). */
export function warmUpSegmentation(engine: SegmentEngine): void {
  if (!mediaPipeAvailable()) return;
  void getSegmenter(engine).catch(() => undefined);
}

const FACE_MODEL_FILE = 'blaze_face_short_range.tflite';

async function createFaceDetector(): Promise<FaceDetectorLike> {
  const vision = await loadVision();
  const fileset = await getFileset();
  const modelAssetPath = modelUrl(FACE_MODEL_FILE);
  const download = createDownloadReporter();
  const modelAssetBuffer = await loadCachedModelBuffer(modelAssetPath, download.report).finally(
    download.done
  );

  const build = (delegate: 'GPU' | 'CPU') =>
    vision.FaceDetector.createFromOptions(fileset as never, {
      baseOptions: { modelAssetBuffer: modelAssetBuffer.slice(), delegate },
      runningMode: 'IMAGE',
      minDetectionConfidence: 0.35,
    });

  try {
    return (await build('GPU')) as unknown as FaceDetectorLike;
  } catch {
    return (await build('CPU')) as unknown as FaceDetectorLike;
  }
}

function getFaceDetector(): Promise<FaceDetectorLike> {
  if (!faceDetectorPromise) {
    faceDetectorPromise = createFaceDetector();
    faceDetectorPromise.catch(() => {
      faceDetectorPromise = null;
    });
  }
  return faceDetectorPromise;
}

async function runFaceDetection(
  canvas: HTMLCanvasElement,
  onStage?: (stage: 'loading-model' | 'running-inference') => void
): Promise<DetectedFace[]> {
  onStage?.('loading-model');
  const detector = await getFaceDetector();
  onStage?.('running-inference');
  const result = detector.detect(canvas);
  const faces: DetectedFace[] = [];
  for (const det of result.detections ?? []) {
    const box = det.boundingBox;
    if (!box || box.width <= 0 || box.height <= 0) continue;
    faces.push({
      x: box.originX,
      y: box.originY,
      width: box.width,
      height: box.height,
      score: det.categories?.[0]?.score ?? 1,
    });
  }
  return faces;
}

/** Runs MediaPipe BlazeFace detection, serialized on the shared MediaPipe queue. */
export function detectFaces(
  canvas: HTMLCanvasElement,
  onStage?: (stage: 'loading-model' | 'running-inference') => void
): Promise<DetectedFace[]> {
  if (!mediaPipeAvailable()) return noMediaPipe();
  const task = queue.then(
    () => runFaceDetection(canvas, onStage),
    () => runFaceDetection(canvas, onStage)
  );
  queue = task.catch(() => undefined);
  return task;
}

/** A point in 0..1 image coordinates. */
export interface NormalizedPoint {
  x: number;
  y: number;
}

interface InteractiveSegmenterLike {
  segment(
    image: HTMLCanvasElement,
    roi: { keypoint?: NormalizedPoint; scribble?: NormalizedPoint[] }
  ): SegResultLike;
}

let interactivePromise: Promise<InteractiveSegmenterLike> | null = null;

async function createInteractiveSegmenter(): Promise<InteractiveSegmenterLike> {
  const vision = await loadVision();
  const fileset = await getFileset();
  const modelAssetPath = modelUrl(MODELS['magic-touch']);
  const download = createDownloadReporter();
  const modelAssetBuffer = await loadCachedModelBuffer(modelAssetPath, download.report).finally(
    download.done
  );

  const build = (delegate: 'GPU' | 'CPU') =>
    vision.InteractiveSegmenterLegacy.createFromOptions(fileset as never, {
      baseOptions: { modelAssetBuffer: modelAssetBuffer.slice(), delegate },
      outputCategoryMask: false,
      outputConfidenceMasks: true,
    });

  try {
    return (await build('GPU')) as unknown as InteractiveSegmenterLike;
  } catch {
    return (await build('CPU')) as unknown as InteractiveSegmenterLike;
  }
}

function getInteractiveSegmenter(): Promise<InteractiveSegmenterLike> {
  if (!interactivePromise) {
    interactivePromise = createInteractiveSegmenter();
    interactivePromise.catch(() => {
      interactivePromise = null;
    });
  }
  return interactivePromise;
}

async function runInteractive(
  canvas: HTMLCanvasElement,
  points: NormalizedPoint[],
  onStage?: (stage: 'loading-model' | 'running-inference') => void
): Promise<RawAlphaMask | null> {
  if (points.length === 0) return null;
  onStage?.('loading-model');
  const segmenter = await getInteractiveSegmenter();
  onStage?.('running-inference');
  const roi = points.length === 1 ? { keypoint: points[0] } : { scribble: points };
  const result = segmenter.segment(canvas, roi);
  try {
    const mask = result.confidenceMasks?.[0];
    if (!mask) return null;
    const raw = mask.getAsFloat32Array();
    const alpha = new Float32Array(raw.length);
    let sum = 0;
    for (let i = 0; i < raw.length; i++) {
      const v = raw[i] < 0 ? 0 : raw[i] > 1 ? 1 : raw[i];
      alpha[i] = v;
      sum += v;
    }
    return {
      alpha,
      width: mask.width,
      height: mask.height,
      engine: 'magic-touch',
      coverage: raw.length > 0 ? sum / raw.length : 0,
    };
  } finally {
    result.close?.();
  }
}

/**
 * Segments whatever object lies under the given points (any kind of object,
 * not only people), serialised on the shared MediaPipe queue.
 */
export function segmentAtPoints(
  canvas: HTMLCanvasElement,
  points: NormalizedPoint[],
  onStage?: (stage: 'loading-model' | 'running-inference') => void
): Promise<RawAlphaMask | null> {
  if (!mediaPipeAvailable()) return noMediaPipe();
  const task = queue.then(
    () => runInteractive(canvas, points, onStage),
    () => runInteractive(canvas, points, onStage)
  );
  queue = task.catch(() => undefined);
  return task;
}
