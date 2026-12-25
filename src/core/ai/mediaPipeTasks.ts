/**
 * The MediaPipe models themselves: loading, running and reading their masks.
 * Knows nothing about the page, so it runs in a worker or on the main thread.
 */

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

/** A point in 0..1 image coordinates. */
export interface NormalizedPoint {
  x: number;
  y: number;
}

const MODELS: Record<SegmentEngine, string> = {
  'selfie-multiclass': 'selfie_multiclass_256x256.tflite',
  selfie: 'selfie_segmenter.tflite',
  deeplab: 'deeplab_v3.tflite',
  'magic-touch': 'magic_touch.tflite',
};

/** What the models can read, in a worker and on the page. */
export type ModelImage = HTMLCanvasElement | ImageBitmap;
export type OnStage = (stage: 'loading-model' | 'running-inference') => void;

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
  segment(image: ModelImage): SegResultLike;
}

interface FaceDetectorLike {
  detect(image: ModelImage): {
    detections: Array<{
      boundingBox?: { originX: number; originY: number; width: number; height: number };
      categories?: Array<{ score?: number }>;
    }>;
  };
}

interface InteractiveSegmenterLike {
  segment(
    image: ModelImage,
    roi: { keypoint?: NormalizedPoint; scribble?: NormalizedPoint[] }
  ): SegResultLike;
}

/** selfie_multiclass channels: 0 background, 1 hair, 2 body skin, 3 face skin, 4 clothes, 5 other. */
const SKIN_CHANNELS = [2, 3];

const FACE_MODEL_FILE = 'blaze_face_short_range.tflite';

type VisionModule = typeof import('@mediapipe/tasks-vision');

type Delegate = 'GPU' | 'CPU';

/** What differs between a worker and the page. */
export interface MediaPipeHost {
  loadVision(): Promise<VisionModule>;
  /** Downloads the WASM runtime and says where it is. */
  loadRuntime(): Promise<{ wasmLoaderPath: string; wasmBinaryPath: string }>;
  /** Where models run, best first. */
  delegates: readonly [Delegate, Delegate];
  /** Bytes of a file in /public/models. */
  loadModel(file: string): Promise<Uint8Array>;
}

/** Version of the runtime in /public/mediapipe. In its address, so an update is never mixed with a kept older file. */
export const RUNTIME_VERSION = '1.3.0';

/** Addresses of the runtime. A module worker can only load its ES module build. */
export function runtimeFiles(base: string, module: boolean) {
  const file = `${base}/mediapipe/wasm/vision_wasm${module ? '_module' : ''}_internal`;
  return { wasmLoaderPath: `${file}.js?v=${RUNTIME_VERSION}`, wasmBinaryPath: `${file}.wasm?v=${RUNTIME_VERSION}` };
}

export type MediaPipeTasks = ReturnType<typeof createMediaPipeTasks>;

/** Call one task at a time: MediaPipe models are stateful. */
export function createMediaPipeTasks(host: MediaPipeHost) {
  /** Builds on the preferred chip, or on the other one when that fails. */
  async function buildOnFirst<T>(build: (delegate: Delegate) => Promise<T>): Promise<T> {
    const [first, second] = host.delegates;
    try {
      return await build(first);
    } catch {
      return build(second);
    }
  }

  let filesetPromise: Promise<unknown> | null = null;
  const segmenterCache = new Map<SegmentEngine, Promise<SegmenterLike>>();
  let faceDetectorPromise: Promise<FaceDetectorLike> | null = null;

  function getFileset(): Promise<unknown> {
    if (!filesetPromise) {
      filesetPromise = host.loadRuntime().catch((error) => {
        filesetPromise = null;
        throw error;
      });
    }
    return filesetPromise;
  }

  async function createSegmenter(engine: SegmentEngine): Promise<SegmenterLike> {
    const vision = await host.loadVision();
    const fileset = await getFileset();
    const modelAssetBuffer = await host.loadModel(MODELS[engine]);

    const build = (delegate: Delegate) =>
      vision.ImageSegmenter.createFromOptions(fileset as never, {
        baseOptions: { modelAssetBuffer: modelAssetBuffer.slice(), delegate },
        runningMode: 'IMAGE',
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });

    return (await buildOnFirst(build)) as unknown as SegmenterLike;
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

  async function runSegmentation(
    image: ModelImage,
    engine: SegmentEngine,
    onStage?: OnStage
  ): Promise<RawAlphaMask | null> {
    onStage?.('loading-model');
    const segmenter = await getSegmenter(engine);
    onStage?.('running-inference');
    const result = segmenter.segment(image);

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

  async function runSkin(
    image: ModelImage,
    onStage?: OnStage
  ): Promise<RawAlphaMask | null> {
    onStage?.('loading-model');
    const segmenter = await getSegmenter('selfie-multiclass');
    onStage?.('running-inference');
    const result = segmenter.segment(image);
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

  async function createFaceDetector(): Promise<FaceDetectorLike> {
    const vision = await host.loadVision();
    const fileset = await getFileset();
    const modelAssetBuffer = await host.loadModel(FACE_MODEL_FILE);

    const build = (delegate: Delegate) =>
      vision.FaceDetector.createFromOptions(fileset as never, {
        baseOptions: { modelAssetBuffer: modelAssetBuffer.slice(), delegate },
        runningMode: 'IMAGE',
        minDetectionConfidence: 0.35,
      });

    return (await buildOnFirst(build)) as unknown as FaceDetectorLike;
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
    image: ModelImage,
    onStage?: OnStage
  ): Promise<DetectedFace[]> {
    onStage?.('loading-model');
    const detector = await getFaceDetector();
    onStage?.('running-inference');
    const result = detector.detect(image);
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

  let interactivePromise: Promise<InteractiveSegmenterLike> | null = null;

  async function createInteractiveSegmenter(): Promise<InteractiveSegmenterLike> {
    const vision = await host.loadVision();
    const fileset = await getFileset();
    const modelAssetBuffer = await host.loadModel(MODELS['magic-touch']);

    const build = (delegate: Delegate) =>
      vision.InteractiveSegmenterLegacy.createFromOptions(fileset as never, {
        baseOptions: { modelAssetBuffer: modelAssetBuffer.slice(), delegate },
        outputCategoryMask: false,
        outputConfidenceMasks: true,
      });

    return (await buildOnFirst(build)) as unknown as InteractiveSegmenterLike;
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
    image: ModelImage,
    points: NormalizedPoint[],
    onStage?: OnStage
  ): Promise<RawAlphaMask | null> {
    if (points.length === 0) return null;
    onStage?.('loading-model');
    const segmenter = await getInteractiveSegmenter();
    onStage?.('running-inference');
    const roi = points.length === 1 ? { keypoint: points[0] } : { scribble: points };
    const result = segmenter.segment(image, roi);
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

  return {
    segment: runSegmentation,
    skin: runSkin,
    faces: runFaceDetection,
    points: runInteractive,
  };
}
