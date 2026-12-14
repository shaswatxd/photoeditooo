/**
 * Optional AI fill for "Remove object" (MI-GAN, MIT licence, see public/models).
 * The model and its runtime are downloaded only when this is first used, and the
 * photo never leaves the device.
 */
import { loadCachedModelBuffer } from './MediaPipeSegmenter';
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

function runModel(request: MiganRequest): Promise<Uint8Array> {
  const worker = new Worker(new URL('../workers/migan.worker.ts', import.meta.url), { type: 'module' });
  return new Promise<Uint8Array>((resolve, reject) => {
    worker.onmessage = (event: MessageEvent<MiganResponse>) => {
      if (event.data.ok) resolve(event.data.image);
      else reject(new Error(event.data.error));
    };
    worker.onerror = (event) => reject(new Error(event.message || 'The AI engine could not start'));
    worker.postMessage(request);
  }).finally(() => worker.terminate());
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

  const download = createDownloadReporter();
  let model: Uint8Array;
  try {
    model = await loadCachedModelBuffer(MODEL_URL, download.report);
  } finally {
    download.done();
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
  for (let y = 0; y < box.height; y++)
    for (let x = 0; x < box.width; x++) {
      if (!hole[(box.y + y) * width + box.x + x]) continue;
      const i = (y * box.width + x) * 4;
      for (let c = 0; c < 3; c++) pixels.data[i + c] = result.data[i + c];
    }
  return { box, pixels };
}

/** Fingerprint of the hole pixels, to tell whether a fill is still on the layer. */
export function holeFingerprint(data: Uint8ClampedArray, hole: Uint8Array): number {
  let hash = 0x811c9dc5;
  for (let p = 0; p < hole.length; p++) {
    if (!hole[p]) continue;
    for (let c = 0; c < 4; c++) hash = Math.imul(hash ^ data[p * 4 + c], 0x01000193);
  }
  return hash >>> 0;
}
