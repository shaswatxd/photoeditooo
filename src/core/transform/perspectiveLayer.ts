import type { Layer } from '../Layer';
import { createCanvas, getCanvasLimits } from '../../utils/canvasHelper';
import { isConvexQuad, quadBounds, warpPixels, type Quad } from './perspective';

/** Keeps one warp from allocating hundreds of megabytes. */
const MAX_RESULT_PIXELS = 40_000_000;

function warpCanvas(source: HTMLCanvasElement, quad: Quad): HTMLCanvasElement {
  const pixels = source.getContext('2d')!.getImageData(0, 0, source.width, source.height);
  const warped = warpPixels(pixels.data, source.width, source.height, quad);
  const canvas = createCanvas(warped.width, warped.height);
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(warped.width, warped.height);
  image.data.set(warped.data);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Why this layer cannot be warped, or null when it can. */
export function perspectiveBlocker(layer: Layer | undefined): string | null {
  if (!layer) return 'Select a layer first.';
  if (layer.isGroup || layer.type === 'adjustment') return 'This layer has no pixels to distort.';
  if (layer.locked || layer.lockPixels || layer.lockPosition) return 'The layer is locked.';
  return null;
}

/**
 * Warps a layer (and its mask) so its corners move to `quad`, given in the
 * layer's own pixel coordinates. Text and shape layers become raster.
 * Throws with a message for the user when the shape cannot be applied.
 */
export function applyPerspectiveToLayer(layer: Layer, quad: Quad): void {
  const blocker = perspectiveBlocker(layer);
  if (blocker) throw new Error(blocker);
  if (!isConvexQuad(quad)) throw new Error('The corners cross over. Drag them back into a simple shape.');

  const bounds = quadBounds(quad);
  const { maxDimension } = getCanvasLimits();
  if (
    bounds.width > maxDimension ||
    bounds.height > maxDimension ||
    bounds.width * bounds.height > MAX_RESULT_PIXELS
  ) {
    throw new Error('The result would be too large. Pull the corners closer.');
  }

  const canvas = warpCanvas(layer.canvas, quad);
  const mask = layer.maskCanvas ? warpCanvas(layer.maskCanvas, quad) : null;

  layer.rasterize();
  layer.canvas = canvas;
  layer.ctx = canvas.getContext('2d')!;
  if (mask) {
    layer.maskCanvas = mask;
    layer.maskCtx = mask.getContext('2d');
  }
  layer.width = canvas.width;
  layer.height = canvas.height;
  layer.x += bounds.x;
  layer.y += bounds.y;
  layer.invalidateRenderCache();
}
