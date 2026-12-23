import type { Point, Rect, ToolOptions } from '../types/editor';

/** What a press on the crop box grabs. */
export type CropHandle = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'move';

export interface CropBounds {
  width: number;
  height: number;
}

export const CROP_ASPECTS: { id: ToolOptions['cropAspect']; label: string }[] = [
  { id: 'free', label: 'Free' },
  { id: 'original', label: 'Original' },
  { id: '1:1', label: '1:1 square' },
  { id: '4:5', label: '4:5 portrait' },
  { id: '2:3', label: '2:3 portrait' },
  { id: '3:4', label: '3:4 portrait' },
  { id: '9:16', label: '9:16 story' },
  { id: '3:2', label: '3:2' },
  { id: '4:3', label: '4:3' },
  { id: '16:9', label: '16:9' },
];

/** Smallest box side, in document pixels. */
const MIN_SIDE = 4;

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/** Width divided by height, or null when the shape is free. */
export function cropRatio(aspect: ToolOptions['cropAspect'], bounds: CropBounds): number | null {
  if (aspect === 'free') return null;
  if (aspect === 'original') return bounds.width / bounds.height;
  const [w, h] = aspect.split(':').map(Number);
  return w / h;
}

export function fullCropBox(bounds: CropBounds): Rect {
  return { x: 0, y: 0, width: bounds.width, height: bounds.height };
}

export function isFullCropBox(box: Rect, bounds: CropBounds): boolean {
  return box.x <= 0 && box.y <= 0 && box.width >= bounds.width && box.height >= bounds.height;
}

/** Whole pixels, inside the picture. */
function tidy(left: number, top: number, right: number, bottom: number, bounds: CropBounds): Rect {
  const x = clamp(Math.round(left), 0, bounds.width - 1);
  const y = clamp(Math.round(top), 0, bounds.height - 1);
  return {
    x,
    y,
    width: clamp(Math.round(right) - x, 1, bounds.width - x),
    height: clamp(Math.round(bottom) - y, 1, bounds.height - y),
  };
}

/**
 * The part of the box under a point. The whole edge can be grabbed, not only its
 * middle. `tolerance` is in document pixels; inside a small box it shrinks, so there
 * is always room left in the middle to move the box.
 */
export function hitTestCropBox(box: Rect, at: Point, tolerance: number): CropHandle | null {
  const right = box.x + box.width;
  const bottom = box.y + box.height;
  if (at.x < box.x - tolerance || at.x > right + tolerance) return null;
  if (at.y < box.y - tolerance || at.y > bottom + tolerance) return null;

  const inX = Math.min(tolerance, box.width / 4);
  const inY = Math.min(tolerance, box.height / 4);
  const horizontal = at.x <= box.x + inX ? 'w' : at.x >= right - inX ? 'e' : '';
  const vertical = at.y <= box.y + inY ? 'n' : at.y >= bottom - inY ? 's' : '';
  return ((vertical + horizontal) as CropHandle) || 'move';
}

/** The box after dragging `handle` by (dx, dy) from where it was when the drag began. */
export function dragCropBox(
  start: Rect,
  handle: CropHandle,
  dx: number,
  dy: number,
  ratio: number | null,
  bounds: CropBounds
): Rect {
  if (handle === 'move') {
    return {
      ...start,
      x: clamp(Math.round(start.x + dx), 0, Math.max(0, bounds.width - start.width)),
      y: clamp(Math.round(start.y + dy), 0, Math.max(0, bounds.height - start.height)),
    };
  }

  const west = handle.includes('w');
  const east = handle.includes('e');
  const north = handle.includes('n');
  const south = handle.includes('s');
  let left = start.x;
  let top = start.y;
  let right = start.x + start.width;
  let bottom = start.y + start.height;
  const minW = Math.min(MIN_SIDE, start.width);
  const minH = Math.min(MIN_SIDE, start.height);
  if (west) left = clamp(left + dx, 0, right - minW);
  if (east) right = clamp(right + dx, left + minW, bounds.width);
  if (north) top = clamp(top + dy, 0, bottom - minH);
  if (south) bottom = clamp(bottom + dy, top + minH, bounds.height);
  if (!ratio) return tidy(left, top, right, bottom, bounds);

  // Fixed shape: the opposite corner stays put; from an edge, the box grows evenly to both sides.
  const midX = start.x + start.width / 2;
  const midY = start.y + start.height / 2;
  const sideways = west || east;
  const upDown = north || south;
  const roomW = west ? right : east ? bounds.width - left : 2 * Math.min(midX, bounds.width - midX);
  const roomH = north ? bottom : south ? bounds.height - top : 2 * Math.min(midY, bounds.height - midY);
  const wanted =
    sideways && upDown ? Math.max(right - left, (bottom - top) * ratio) : sideways ? right - left : (bottom - top) * ratio;
  const width = Math.min(wanted, roomW, roomH * ratio);
  const height = width / ratio;
  const x = west ? right - width : east ? left : midX - width / 2;
  const y = north ? bottom - height : south ? top : midY - height / 2;
  return tidy(x, y, x + width, y + height, bounds);
}

/** A new box drawn from one point to another. */
export function drawCropBox(from: Point, to: Point, ratio: number | null, bounds: CropBounds): Rect {
  const x0 = clamp(from.x, 0, bounds.width);
  const y0 = clamp(from.y, 0, bounds.height);
  const x1 = clamp(to.x, 0, bounds.width);
  const y1 = clamp(to.y, 0, bounds.height);
  let width = Math.abs(x1 - x0);
  let height = Math.abs(y1 - y0);
  if (ratio) {
    const roomW = x1 < x0 ? x0 : bounds.width - x0;
    const roomH = y1 < y0 ? y0 : bounds.height - y0;
    width = Math.min(Math.max(width, height * ratio), roomW, roomH * ratio);
    height = width / ratio;
  }
  const left = x1 < x0 ? x0 - width : x0;
  const top = y1 < y0 ? y0 - height : y0;
  return tidy(left, top, left + width, top + height, bounds);
}

/** The box changed to a new shape: about the same size and place, inside the picture. */
export function reshapeCropBox(box: Rect, ratio: number | null, bounds: CropBounds): Rect {
  if (!ratio) return box;
  const width = Math.min(Math.sqrt(box.width * box.height * ratio), bounds.width, bounds.height * ratio);
  const height = width / ratio;
  const x = clamp(box.x + (box.width - width) / 2, 0, bounds.width - width);
  const y = clamp(box.y + (box.height - height) / 2, 0, bounds.height - height);
  return tidy(x, y, x + width, y + height, bounds);
}
