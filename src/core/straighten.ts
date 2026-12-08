import type { Layer } from './Layer';
import { createCanvas } from '../utils/canvasHelper';
import { CropTool } from './tools/CropTool';

/** Largest straighten angle offered, in degrees. */
export const MAX_STRAIGHTEN_DEG = 45;

/**
 * Scale of the largest rectangle with the document's own shape that fits inside the
 * document after it turns by `angleRad` about its center. Cropping to it removes the
 * empty corners the rotation leaves.
 */
export function inscribedScale(width: number, height: number, angleRad: number): number {
  const a = Math.abs(angleRad);
  const cos = Math.cos(a);
  const sin = Math.sin(a);
  return Math.min(width / (width * cos + height * sin), height / (width * sin + height * cos));
}

/** The centered crop that removes the empty corners, in document pixels. */
export function straightenCropRect(width: number, height: number, angleRad: number) {
  const s = inscribedScale(width, height, angleRad);
  const w = Math.max(1, Math.floor(width * s));
  const h = Math.max(1, Math.floor(height * s));
  return { x: Math.round((width - w) / 2), y: Math.round((height - h) / 2), width: w, height: h };
}

/** Draws `source` turned by `angleRad` about its center onto a new canvas sized to fit it. */
function rotatedCopy(source: HTMLCanvasElement, angleRad: number): HTMLCanvasElement {
  const w = source.width;
  const h = source.height;
  const cos = Math.abs(Math.cos(angleRad));
  const sin = Math.abs(Math.sin(angleRad));
  const bw = Math.max(1, Math.ceil(w * cos + h * sin));
  const bh = Math.max(1, Math.ceil(w * sin + h * cos));
  const out = createCanvas(bw, bh);
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(bw / 2, bh / 2);
    ctx.rotate(angleRad);
    ctx.drawImage(source, -w / 2, -h / 2);
  }
  return out;
}

/** Whether a layer's pixels are turned: photo layers yes; text, shapes, groups and adjustments no. */
export function rotatesWithStraighten(layer: Layer): boolean {
  return layer.type === 'raster' && !layer.isGroup;
}

/**
 * Turns every photo layer (and its mask) by `angleDeg` about the document center, then,
 * when `crop` is on, crops all layers to the largest rectangle without empty corners.
 * Text and shape layers stay level and editable; the crop still moves them.
 * Returns the document size afterwards.
 */
export function straightenLayers(
  layers: Layer[],
  docWidth: number,
  docHeight: number,
  angleDeg: number,
  crop: boolean
): { width: number; height: number } {
  const rad = (Math.max(-MAX_STRAIGHTEN_DEG, Math.min(MAX_STRAIGHTEN_DEG, angleDeg)) * Math.PI) / 180;
  if (Math.abs(rad) < 1e-6) return { width: docWidth, height: docHeight };

  const cx = docWidth / 2;
  const cy = docHeight / 2;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  for (const layer of layers) {
    if (!rotatesWithStraighten(layer)) continue;
    // The layer's center moves around the document center; the layer turns about its own.
    const lx = layer.x + layer.width / 2 - cx;
    const ly = layer.y + layer.height / 2 - cy;
    const ncx = cx + lx * cos - ly * sin;
    const ncy = cy + lx * sin + ly * cos;

    const pixels = rotatedCopy(layer.canvas, rad);
    const ctx = pixels.getContext('2d');
    if (!ctx) continue;
    if (layer.maskCanvas) {
      const mask = rotatedCopy(layer.maskCanvas, rad);
      layer.maskCanvas.width = 0;
      layer.maskCanvas = mask;
      layer.maskCtx = mask.getContext('2d') ?? null;
    }
    layer.canvas.width = 0;
    layer.canvas = pixels;
    layer.ctx = ctx;
    layer.width = pixels.width;
    layer.height = pixels.height;
    layer.x = Math.round(ncx - pixels.width / 2);
    layer.y = Math.round(ncy - pixels.height / 2);
    layer.invalidateRenderCache();
  }

  if (!crop) return { width: docWidth, height: docHeight };
  const rect = straightenCropRect(docWidth, docHeight, rad);
  const result = new CropTool().applyCrop(rect, layers);
  return { width: result.newWidth, height: result.newHeight };
}
