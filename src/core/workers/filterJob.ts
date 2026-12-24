import { Convolution } from '../filters/Convolution';
import { Adjustments } from '../filters/Adjustments';
import { applyDetailEnhance, type DetailEnhanceParams } from '../filters/detailEnhance';

export type FilterId =
  | 'gaussian-blur'
  | 'box-blur'
  | 'motion-blur'
  | 'surface-blur'
  | 'lens-blur'
  | 'radial-blur'
  | 'sharpen'
  | 'unsharp-mask'
  | 'high-pass'
  | 'median'
  | 'reduce-noise'
  | 'dust-scratches'
  | 'noise'
  | 'film-grain'
  | 'mosaic'
  | 'edge-detect'
  | 'emboss'
  | 'posterize'
  | 'solarize'
  | 'vignette'
  | 'glow'
  | 'chromatic-aberration'
  | 'lens-distortion';

export const FILTER_IDS: readonly FilterId[] = [
  'gaussian-blur',
  'box-blur',
  'motion-blur',
  'surface-blur',
  'lens-blur',
  'radial-blur',
  'sharpen',
  'unsharp-mask',
  'high-pass',
  'median',
  'reduce-noise',
  'dust-scratches',
  'noise',
  'film-grain',
  'mosaic',
  'edge-detect',
  'emboss',
  'posterize',
  'solarize',
  'vignette',
  'glow',
  'chromatic-aberration',
  'lens-distortion',
];

export interface FilterParams {
  /** Gaussian blur size. Missing in projects from before it could be set: those keep the old light blur. */
  gaussianRadius?: number;
  blurRadius?: number;
  motionAngle?: number;
  motionDistance?: number;
  noiseAmount?: number;
  mosaicSize?: number;
  posterizeLevels?: number;
  solarizeThreshold?: number;
  vignetteStrength?: number;
  surfaceThreshold?: number;
  lensBrightness?: number;
  radialMode?: 'spin' | 'zoom';
  radialAmount?: number;
  unsharpAmount?: number;
  unsharpThreshold?: number;
  dustThreshold?: number;
  filmGrainAmount?: number;
  glowIntensity?: number;
  glowThreshold?: number;
  aberrationShiftX?: number;
  aberrationShiftY?: number;
  distortionAmount?: number;
}

export interface ProAdjustmentParams {
  exposure: number;
  contrast: number;
  highlights: number;
  shadows: number;
  brightness: number;
  temperature: number;
  tint: number;
  vibrance: number;
  saturation: number;
  hue: number;
  whites?: number;
  blacks?: number;
  gamma?: number;
  clarity?: number;
}

export interface FilterJobPayload {
  filter: FilterId;
  params: FilterParams;
}

/** A unit of pixel work that can run in the worker or on the main thread. */
export type ImageJob =
  | ({ kind: 'filter' } & FilterJobPayload)
  | { kind: 'adjustments'; adjustments: ProAdjustmentParams }
  | { kind: 'detail'; params: DetailEnhanceParams };

export interface ImageJobRequest {
  id: string;
  width: number;
  height: number;
  buffer: ArrayBuffer;
  job: ImageJob;
}

export interface ImageJobSuccess {
  id: string;
  buffer: ArrayBuffer;
  durationMs: number;
}

export interface ImageJobFailure {
  id: string;
  error: string;
}

export type ImageJobResponse = ImageJobSuccess | ImageJobFailure;

/**
 * Minimal ImageData shape accepted by the filter kernels. Lets the same code
 * run in a worker, on the main thread fallback, and in headless tests.
 */
interface ImageDataLike {
  data: Uint8ClampedArray;
  width: number;
  height: number;
}

function asImageData(pixels: Uint8ClampedArray, width: number, height: number): ImageData {
  if (typeof ImageData !== 'undefined') {
    // The kernels never share the backing buffer across threads, so narrowing
    // ArrayBufferLike to ArrayBuffer here is safe.
    return new ImageData(pixels as unknown as Uint8ClampedArray<ArrayBuffer>, width, height);
  }
  return { data: pixels, width, height } as unknown as ImageData;
}

/**
 * Applies one gallery filter to an RGBA buffer in place. This is the single
 * implementation shared by the worker, the synchronous fallback and the live
 * preview, so what the preview shows is exactly what Apply produces.
 */
export function applyFilterToPixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  filter: FilterId,
  params: FilterParams = {}
): void {
  const imgData = asImageData(pixels, width, height);

  switch (filter) {
    case 'gaussian-blur':
      if (params.gaussianRadius === undefined) Convolution.applyGaussianBlur(imgData);
      else Convolution.applyGaussianBlurRadius(imgData, params.gaussianRadius);
      break;
    case 'box-blur':
      Convolution.applyBoxBlur(imgData, params.blurRadius ?? 4);
      break;
    case 'motion-blur':
      Convolution.applyMotionBlur(
        imgData,
        params.motionAngle ?? 0,
        params.motionDistance ?? 12
      );
      break;
    case 'surface-blur':
      Convolution.applySurfaceBlur(
        imgData,
        params.blurRadius ?? 5,
        params.surfaceThreshold ?? 25
      );
      break;
    case 'lens-blur':
      Convolution.applyLensBlur(
        imgData,
        params.blurRadius ?? 6,
        params.lensBrightness ?? 0
      );
      break;
    case 'radial-blur':
      Convolution.applyRadialBlur(
        imgData,
        params.radialMode ?? 'spin',
        params.radialAmount ?? 10
      );
      break;
    case 'sharpen':
      Convolution.applySharpen(imgData);
      break;
    case 'unsharp-mask':
      Convolution.applyUnsharpMask(
        imgData,
        params.blurRadius ?? 2,
        params.unsharpAmount ?? 100,
        params.unsharpThreshold ?? 0
      );
      break;
    case 'high-pass':
      Convolution.applyHighPass(imgData);
      break;
    case 'median':
      Convolution.applyMedian(imgData, params.blurRadius ?? 2);
      break;
    case 'reduce-noise':
      Convolution.applyReduceNoise(imgData, params.noiseAmount ?? 5);
      break;
    case 'dust-scratches':
      Convolution.applyDustAndScratches(
        imgData,
        params.blurRadius ?? 2,
        params.dustThreshold ?? 15
      );
      break;
    case 'noise':
      Convolution.applyNoise(imgData, params.noiseAmount ?? 30);
      break;
    case 'film-grain':
      Convolution.applyFilmGrain(imgData, params.filmGrainAmount ?? 20);
      break;
    case 'mosaic':
      Convolution.applyMosaic(imgData, Math.max(2, Math.round(params.mosaicSize ?? 10)));
      break;
    case 'edge-detect':
      Convolution.applyEdgeDetect(imgData);
      break;
    case 'emboss':
      Convolution.applyEmboss(imgData);
      break;
    case 'posterize':
      Adjustments.applyPosterize(imgData, params.posterizeLevels ?? 4);
      break;
    case 'solarize':
      Adjustments.applySolarize(imgData, params.solarizeThreshold ?? 128);
      break;
    case 'vignette':
      Convolution.applyVignette(imgData, params.vignetteStrength ?? 0.6);
      break;
    case 'glow':
      Convolution.applyGlow(
        imgData,
        params.blurRadius ?? 8,
        params.glowIntensity ?? 0.5,
        params.glowThreshold ?? 160
      );
      break;
    case 'chromatic-aberration':
      Convolution.applyChromaticAberration(
        imgData,
        params.aberrationShiftX ?? 4,
        params.aberrationShiftY ?? 0
      );
      break;
    case 'lens-distortion':
      Convolution.applyLensDistortion(
        imgData,
        params.distortionAmount ?? 20
      );
      break;
    default:
      throw new Error(`Unknown filter: ${String(filter)}`);
  }
}

export function applyJobToPixels(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  job: ImageJob
): void {
  if (job.kind === 'filter') {
    applyFilterToPixels(pixels, width, height, job.filter, job.params);
    return;
  }

  const imgData = asImageData(pixels, width, height);
  if (job.kind === 'detail') applyDetailEnhance(imgData, job.params);
  else Adjustments.applyProAdjustments(imgData, job.adjustments);
}

export function runFilterRequest(request: ImageJobRequest): ImageJobSuccess {
  const startedAt =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();

  const pixels = new Uint8ClampedArray(request.buffer);
  applyJobToPixels(pixels, request.width, request.height, request.job);

  const finishedAt =
    typeof performance !== 'undefined' && typeof performance.now === 'function'
      ? performance.now()
      : Date.now();

  return {
    id: request.id,
    buffer: pixels.buffer,
    durationMs: Math.round(finishedAt - startedAt),
  };
}

/** Types the kernels can consume without allocating a DOM ImageData. */
export type { ImageDataLike };
