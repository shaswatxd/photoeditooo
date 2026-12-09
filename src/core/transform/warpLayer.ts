import type { Layer } from '../Layer';
import { createCanvas, getCanvasLimits } from '../../utils/canvasHelper';
import { perspectiveBlocker } from './perspectiveLayer';
import { warpGridBounds, warpGridPixels, type WarpGrid } from './warpGrid';

const MAX_RESULT_PIXELS = 40_000_000;

function warpCanvasByGrid(source: HTMLCanvasElement, grid: WarpGrid): HTMLCanvasElement {
  const pixels = source.getContext('2d')!.getImageData(0, 0, source.width, source.height);
  const subdivisions = Math.max(12, Math.min(32, Math.round(Math.max(source.width, source.height) / 40)));
  const warped = warpGridPixels(pixels.data, source.width, source.height, grid, subdivisions);
  const canvas = createCanvas(warped.width, warped.height);
  const ctx = canvas.getContext('2d')!;
  const image = ctx.createImageData(warped.width, warped.height);
  image.data.set(warped.data);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Warps a layer (and its mask, if present) through `grid`, given in the
 * layer's own pixel coordinates. Text and shape layers are rasterized.
 */
export function applyWarpGridToLayer(layer: Layer, grid: WarpGrid): void {
  const blocker = perspectiveBlocker(layer);
  if (blocker) throw new Error(blocker);

  const bounds = warpGridBounds(grid);
  const { maxDimension } = getCanvasLimits();
  if (
    bounds.width > maxDimension ||
    bounds.height > maxDimension ||
    bounds.width * bounds.height > MAX_RESULT_PIXELS
  ) {
    throw new Error('The warped result would be too large. Pull the control points closer.');
  }

  const canvas = warpCanvasByGrid(layer.canvas, grid);
  const mask = layer.maskCanvas ? warpCanvasByGrid(layer.maskCanvas, grid) : null;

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
