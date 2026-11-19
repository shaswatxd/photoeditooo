/**
 * On-device subject segmentation backed by MediaPipe's Image Segmenter.
 *
 * Everything (WASM runtime + .tflite weights) is self-hosted from /public, so
 * the editor keeps working with no API keys, no uploads and a strict CSP.
 * The MediaPipe bundle is imported lazily — the main app bundle stays small and
 * the ~15 MB runtime is only fetched the first time a user runs an AI tool.
 */

export type SegmentEngine = 'selfie-multiclass' | 'selfie' | 'deeplab';

export interface RawAlphaMask {
  /** Foreground confidence per pixel (0..1), row-major. */
  alpha: Float32Array;
  width: number;
  height: number;
  engine: SegmentEngine;
  /** Foreground share of the frame — used to detect "no subject found". */
  coverage: number;
}

const MODELS: Record<SegmentEngine, string> = {
  'selfie-multiclass': 'selfie_multiclass_256x256.tflite',
  selfie: 'selfie_segmenter.tflite',
  deeplab: 'deeplab_v3.tflite',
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

type VisionModule = typeof import('@mediapipe/tasks-vision');

let visionModule: Promise<VisionModule> | null = null;
let filesetPromise: Promise<unknown> | null = null;
const segmenterCache = new Map<SegmentEngine, Promise<SegmenterLike>>();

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

async function createSegmenter(engine: SegmentEngine): Promise<SegmenterLike> {
  const vision = await loadVision();
  const fileset = await getFileset();
  const modelAssetPath = `${appBase()}/models/${MODELS[engine]}`;

  const build = (delegate: 'GPU' | 'CPU') =>
    vision.ImageSegmenter.createFromOptions(fileset as never, {
      baseOptions: { modelAssetPath, delegate },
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
  const task = queue.then(
    () => runSegmentation(canvas, engine, onStage),
    () => runSegmentation(canvas, engine, onStage)
  );
  queue = task.catch(() => undefined);
  return task;
}

/** Pre-loads the WASM runtime in the background (best effort). */
export function warmUpSegmentation(engine: SegmentEngine): void {
  void getSegmenter(engine).catch(() => undefined);
}
