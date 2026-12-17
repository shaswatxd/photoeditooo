import type { Layer } from './Layer';
import type { Guide } from '../types/editor';
import { createCanvas } from '../utils/canvasHelper';

/** Where the old picture sits on a resized canvas: 0 = left/top, 0.5 = centre, 1 = right/bottom. */
export interface CanvasAnchor {
  x: 0 | 0.5 | 1;
  y: 0 | 0.5 | 1;
}

/** How far the old canvas's top-left corner moves when the canvas becomes `newW`×`newH`. */
export function anchorOffset(oldW: number, oldH: number, newW: number, newH: number, anchor: CanvasAnchor): { dx: number; dy: number } {
  return { dx: Math.round((newW - oldW) * anchor.x), dy: Math.round((newH - oldH) * anchor.y) };
}

/**
 * Moves guides by the canvas shift and drops the ones that now fall outside
 * the canvas, the way crop and trim treat them.
 */
export function shiftGuides(guides: readonly Guide[], dx: number, dy: number, width: number, height: number): Guide[] {
  return guides
    .map((g) => ({ ...g, pos: g.type === 'v' ? g.pos + dx : g.pos + dy }))
    .filter((g) => g.pos >= 0 && g.pos <= (g.type === 'v' ? width : height));
}

/** Scales guides with the canvas, for a resize that stretches the picture. */
export function scaleGuides(guides: readonly Guide[], scaleX: number, scaleY: number): Guide[] {
  return guides.map((g) => ({ ...g, pos: Math.round(g.pos * (g.type === 'v' ? scaleX : scaleY)) }));
}

/**
 * Puts the layers on a new canvas without scaling them. Every layer moves by
 * (`dx`, `dy`). A layer that exactly covered the old canvas, such as the
 * background, is redrawn at the new canvas size so it still covers it: the new
 * area is transparent and its mask, if any, shows it.
 */
export function reframeLayers(layers: readonly Layer[], oldW: number, oldH: number, newW: number, newH: number, dx: number, dy: number): void {
  for (const layer of layers) {
    const coversCanvas = layer.x === 0 && layer.y === 0 && layer.width === oldW && layer.height === oldH;
    if (!coversCanvas || layer.type === 'text' || layer.type === 'shape' || layer.isGroup) {
      layer.x += dx;
      layer.y += dy;
      continue;
    }
    const canvas = createCanvas(newW, newH);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      layer.x += dx;
      layer.y += dy;
      continue;
    }
    ctx.drawImage(layer.canvas, dx, dy);
    layer.canvas = canvas;
    layer.ctx = ctx;
    layer.width = newW;
    layer.height = newH;
    if (layer.maskCanvas) {
      const mask = createCanvas(newW, newH);
      const maskCtx = mask.getContext('2d');
      if (maskCtx) {
        maskCtx.fillStyle = '#ffffff';
        maskCtx.fillRect(0, 0, newW, newH);
        maskCtx.drawImage(layer.maskCanvas, dx, dy);
        layer.maskCanvas = mask;
        layer.maskCtx = maskCtx;
      }
    }
    layer.invalidateRenderCache();
  }
}
