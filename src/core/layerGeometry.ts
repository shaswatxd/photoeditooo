import type { Layer } from './Layer';
import { createCanvas } from '../utils/canvasHelper';

/**
 * Whole-layer quarter turns and flips. Pixels and the layer mask always move
 * together: transforming only the pixels used to leave the mask at the old
 * orientation (and, for a quarter turn, the old dimensions).
 */

function rotateCanvasCW(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D): void {
  const w = canvas.width;
  const h = canvas.height;
  const copy = createCanvas(w, h);
  copy.getContext('2d')?.drawImage(canvas, 0, 0);
  canvas.width = h;
  canvas.height = w;
  ctx.save();
  ctx.translate(h, 0);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(copy, 0, 0);
  ctx.restore();
  copy.width = 0;
  copy.height = 0;
}

function flipCanvas(canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D, horizontal: boolean): void {
  const w = canvas.width;
  const h = canvas.height;
  const copy = createCanvas(w, h);
  copy.getContext('2d')?.drawImage(canvas, 0, 0);
  ctx.save();
  ctx.clearRect(0, 0, w, h);
  if (horizontal) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  } else {
    ctx.translate(0, h);
    ctx.scale(1, -1);
  }
  ctx.drawImage(copy, 0, 0);
  ctx.restore();
  copy.width = 0;
  copy.height = 0;
}

/** Rotates the layer's pixels and mask 90° clockwise; width and height swap. */
export function rotateLayerPixelsCW(layer: Layer): void {
  rotateCanvasCW(layer.canvas, layer.ctx);
  if (layer.maskCanvas && layer.maskCtx) {
    rotateCanvasCW(layer.maskCanvas, layer.maskCtx);
  }
  const w = layer.width;
  layer.width = layer.height;
  layer.height = w;
  layer.invalidateRenderCache();
}

/** Mirrors the layer's pixels and mask in place. */
export function flipLayerPixels(layer: Layer, direction: 'horizontal' | 'vertical'): void {
  const horizontal = direction === 'horizontal';
  flipCanvas(layer.canvas, layer.ctx, horizontal);
  if (layer.maskCanvas && layer.maskCtx) {
    flipCanvas(layer.maskCanvas, layer.maskCtx, horizontal);
  }
  layer.invalidateRenderCache();
}

/**
 * New top-left of a layer after the document turns 90° clockwise `turns`
 * times. `docW`/`docH` are the document size before the first turn; the
 * layer size is also its pre-turn size.
 */
export function rotatedLayerOrigin(
  x: number,
  y: number,
  layerW: number,
  layerH: number,
  docW: number,
  docH: number,
  turns: number
): { x: number; y: number } {
  let px = x;
  let py = y;
  let lw = layerW;
  let lh = layerH;
  let dw = docW;
  let dh = docH;
  for (let i = 0; i < ((turns % 4) + 4) % 4; i++) {
    const nx = dh - (py + lh);
    const ny = px;
    px = nx;
    py = ny;
    [lw, lh] = [lh, lw];
    [dw, dh] = [dh, dw];
  }
  return { x: px, y: py };
}
