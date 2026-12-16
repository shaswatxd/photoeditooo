import type { Layer } from './Layer';
import { createCanvas } from '../utils/canvasHelper';
import { orientationAfterFlip, orientationAfterTurns, shapeOrientation } from './shapeGeometry';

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

/**
 * A flip or a quarter turn changes how a shape's outline sits in its box: a
 * line moves onto the other diagonal and a custom outline is mirrored or
 * turned. Its data has to follow, or the next edit would redraw it the old way
 * round. Rectangles and ellipses look the same either way, so they keep theirs.
 */
function keepShapeInStep(
  layer: Layer,
  change: { flip: 'horizontal' | 'vertical' } | { turns: number }
): void {
  const data = layer.shapeData;
  if (layer.type !== 'shape' || !data) return;
  if (data.kind === 'line') {
    const odd = 'flip' in change || change.turns % 2 !== 0;
    if (odd) layer.shapeData = { ...data, lineDirection: data.lineDirection === 'up' ? 'down' : 'up' };
    return;
  }
  if (data.kind !== 'custom') return;
  const before = shapeOrientation(data);
  const after =
    'flip' in change ? orientationAfterFlip(before, change.flip) : orientationAfterTurns(before, change.turns);
  layer.shapeData = { ...data, mirrored: after.mirrored, quarterTurns: after.quarterTurns };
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
  keepShapeInStep(layer, { turns: 1 });
  layer.invalidateRenderCache();
}

/** Mirrors the layer's pixels and mask in place. */
export function flipLayerPixels(layer: Layer, direction: 'horizontal' | 'vertical'): void {
  const horizontal = direction === 'horizontal';
  flipCanvas(layer.canvas, layer.ctx, horizontal);
  if (layer.maskCanvas && layer.maskCtx) {
    flipCanvas(layer.maskCanvas, layer.maskCtx, horizontal);
  }
  keepShapeInStep(layer, { flip: direction });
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
