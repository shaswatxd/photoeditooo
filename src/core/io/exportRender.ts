import { Compositor } from '../Compositor';
import type { Layer } from '../Layer';
import type { SelectionMask } from '../SelectionMask';
import { createCanvas, getCanvasLimits, type CanvasLimits } from '../../utils/canvasHelper';
import { crc32 } from './zipBuilder';

export interface PixelRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Largest size at or below `width`×`height`, same shape, that this browser can
 * hold in one canvas. A bigger canvas fails to draw and saves a blank file.
 */
export function fitCanvasLimits(
  width: number,
  height: number,
  limits: Pick<CanvasLimits, 'maxDimension' | 'maxArea'> = getCanvasLimits()
): { width: number; height: number } {
  let w = Math.max(1, Math.round(width));
  let h = Math.max(1, Math.round(height));
  const side = Math.min(1, limits.maxDimension / w, limits.maxDimension / h);
  const area = Math.min(1, Math.sqrt(limits.maxArea / (w * h)));
  const scale = Math.min(side, area);
  if (scale < 1) {
    w = Math.max(1, Math.floor(w * scale));
    h = Math.max(1, Math.floor(h * scale));
  }
  return { width: w, height: h };
}

/** The layer and, for a group, every layer nested inside it, in stack order. */
export function layerSubtree(layer: Layer, all: Layer[]): Layer[] {
  const byId = new Map(all.map((l) => [l.id, l]));
  const isInside = (candidate: Layer): boolean => {
    const visited = new Set<string>([candidate.id]);
    let gid = candidate.groupId;
    while (gid) {
      if (visited.has(gid)) return false;
      visited.add(gid);
      if (gid === layer.id) return true;
      gid = byId.get(gid)?.groupId ?? null;
    }
    return false;
  };
  return all.filter((l) => l.id === layer.id || isInside(l));
}

/**
 * Renders one layer on its own, at document size, the way the canvas shows it:
 * with its mask, smart filters and layer styles, and for a group its children.
 * A hidden layer is still rendered, since it was picked by name.
 */
export function renderLayerAlone(
  layer: Layer,
  all: Layer[],
  docWidth: number,
  docHeight: number
): HTMLCanvasElement {
  const canvas = createCanvas(docWidth, docHeight);
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  const wasVisible = layer.visible;
  layer.visible = true;
  try {
    Compositor.compositeLayers(layerSubtree(layer, all), ctx, docWidth, docHeight);
  } finally {
    layer.visible = wasVisible;
  }
  return canvas;
}

/** Whole-pixel box around the selection, kept inside the document. */
export function selectionExportRect(
  bounds: PixelRect | null,
  docWidth: number,
  docHeight: number
): PixelRect | null {
  if (!bounds) return null;
  const x0 = Math.max(0, Math.floor(bounds.x));
  const y0 = Math.max(0, Math.floor(bounds.y));
  const x1 = Math.min(docWidth, Math.ceil(bounds.x + bounds.width));
  const y1 = Math.min(docHeight, Math.ceil(bounds.y + bounds.height));
  if (x1 <= x0 || y1 <= y0) return null;
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/**
 * The selected part of the merged image, cropped to the selection's box. Pixels
 * outside an ellipse, lasso or feathered selection become transparent, so the
 * file has the selection's own shape.
 */
export function renderSelectionArea(
  layers: Layer[],
  selection: SelectionMask,
  docWidth: number,
  docHeight: number
): HTMLCanvasElement | null {
  const rect = selectionExportRect(selection.getBounds(), docWidth, docHeight);
  if (!rect) return null;

  const full = createCanvas(docWidth, docHeight);
  const fCtx = full.getContext('2d');
  if (!fCtx) return null;
  Compositor.compositeLayers(layers, fCtx, docWidth, docHeight);

  const out = createCanvas(rect.width, rect.height);
  const oCtx = out.getContext('2d');
  if (!oCtx) return null;
  const image = fCtx.getImageData(rect.x, rect.y, rect.width, rect.height);
  const mask = selection.getMaskData(docWidth, docHeight);
  const px = image.data;
  for (let y = 0; y < rect.height; y++) {
    const maskRow = (rect.y + y) * docWidth + rect.x;
    const pxRow = y * rect.width * 4;
    for (let x = 0; x < rect.width; x++) {
      const m = mask[maskRow + x];
      if (m === 255) continue;
      const a = pxRow + x * 4 + 3;
      px[a] = Math.round((px[a] * m) / 255);
    }
  }
  oCtx.putImageData(image, 0, 0);
  return out;
}

/** Smallest box holding every pixel that isn't fully transparent, or null. */
export function opaqueBounds(canvas: HTMLCanvasElement): PixelRect | null {
  const ctx = canvas.getContext('2d');
  if (!ctx || canvas.width === 0 || canvas.height === 0) return null;
  const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
  let minX = canvas.width, minY = canvas.height, maxX = -1, maxY = -1;
  for (let y = 0; y < canvas.height; y++) {
    const row = y * canvas.width * 4;
    for (let x = 0; x < canvas.width; x++) {
      if (data[row + x * 4 + 3] === 0) continue;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** Copies `rect` of `source` onto a canvas of that size. */
export function cropCanvas(source: HTMLCanvasElement, rect: PixelRect): HTMLCanvasElement {
  const out = createCanvas(rect.width, rect.height);
  out.getContext('2d')?.drawImage(
    source,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    0,
    0,
    rect.width,
    rect.height
  );
  return out;
}

const PNG_SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];

/**
 * Adds a pHYs chunk (print resolution) after the PNG's IHDR, replacing any
 * existing one. Returns the bytes unchanged when they aren't a PNG.
 */
export function withPngDpi(png: Uint8Array, dpi: number): Uint8Array {
  if (png.length < 33 || PNG_SIGNATURE.some((b, i) => png[i] !== b)) return png;
  const ppm = Math.max(1, Math.round(dpi / 0.0254));

  const chunk = new Uint8Array(4 + 4 + 9 + 4);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  view.setUint32(8, ppm);
  view.setUint32(12, ppm);
  chunk[16] = 1; // unit: metre
  view.setUint32(17, crc32(chunk.subarray(4, 17)));

  // Walk the chunks: keep everything except an old pHYs, and insert ours after IHDR.
  const parts: Uint8Array[] = [png.subarray(0, 8)];
  let offset = 8;
  const src = new DataView(png.buffer, png.byteOffset, png.byteLength);
  while (offset + 12 <= png.length) {
    const length = src.getUint32(offset);
    const end = offset + 12 + length;
    if (end > png.length) return png;
    const type = String.fromCharCode(png[offset + 4], png[offset + 5], png[offset + 6], png[offset + 7]);
    if (type !== 'pHYs') parts.push(png.subarray(offset, end));
    if (type === 'IHDR') parts.push(chunk);
    offset = end;
  }

  const total = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}
