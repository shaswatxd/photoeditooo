import { Convolution } from '../filters/Convolution';
import { Adjustments } from '../filters/Adjustments';

export type FilterId =
  | 'gaussian-blur'
  | 'box-blur'
  | 'motion-blur'
  | 'sharpen'
  | 'high-pass'
  | 'noise'
  | 'mosaic'
  | 'edge-detect'
  | 'emboss'
  | 'posterize'
  | 'solarize'
  | 'vignette';

export const FILTER_IDS: readonly FilterId[] = [
  'gaussian-blur',
  'box-blur',
  'motion-blur',
  'sharpen',
  'high-pass',
  'noise',
  'mosaic',
  'edge-detect',
  'emboss',
  'posterize',
  'solarize',
  'vignette',
];

export interface FilterParams {
  blurRadius?: number;
  motionAngle?: number;
  motionDistance?: number;
  noiseAmount?: number;
  mosaicSize?: number;
  posterizeLevels?: number;
  solarizeThreshold?: number;
  vignetteStrength?: number;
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
}

export interface FilterJobPayload {
  filter: FilterId;
  params: FilterParams;
}

/** A unit of pixel work that can run in the worker or on the main thread. */
export type ImageJob =
  | ({ kind: 'filter' } & FilterJobPayload)
  | { kind: 'adjustments'; adjustments: ProAdjustmentParams };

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
      Convolution.applyGaussianBlur(imgData);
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
    case 'sharpen':
      Convolution.applySharpen(imgData);
      break;
    case 'high-pass':
      Convolution.applyHighPass(imgData);
      break;
    case 'noise':
      Convolution.applyNoise(imgData, params.noiseAmount ?? 30);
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
  Adjustments.applyProAdjustments(imgData, job.adjustments);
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
