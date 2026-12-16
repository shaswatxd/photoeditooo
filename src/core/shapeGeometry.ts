import type { ShapeData, ShapeKind } from '../types/editor';
import { CUSTOM_SHAPES, getCustomShape } from '../utils/customShapes';

/**
 * Geometry shared by everything that draws an editable shape layer, so the
 * canvas render, the hit area and the SVG export all agree on where it is.
 */

export const SHAPE_KINDS: readonly ShapeKind[] = ['rect', 'ellipse', 'line', 'custom'];

export const isCustomShapeId = (id: unknown): id is string =>
  typeof id === 'string' && CUSTOM_SHAPES.some((shape) => shape.id === id);

/** Room a line's round caps need beyond its two end points. */
export const linePadding = (strokeWidth: number) => Math.max(1, Math.ceil(Math.max(0, strokeWidth) / 2));

export interface LineEnds {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** End points of a line shape in layer-local coordinates. */
export function lineEndpoints(data: ShapeData, width: number, height: number): LineEnds {
  const pad = linePadding(data.strokeWidth);
  const px = Math.min(pad, width / 2);
  const py = Math.min(pad, height / 2);
  const left = px;
  const right = width - px;
  const top = py;
  const bottom = height - py;
  return data.lineDirection === 'up'
    ? { x1: left, y1: bottom, x2: right, y2: top }
    : { x1: left, y1: top, x2: right, y2: bottom };
}

/**
 * The layer box for a line dragged from (x1, y1) to (x2, y2) in document
 * coordinates, padded so the stroke's caps are not clipped.
 */
export function lineLayerBox(x1: number, y1: number, x2: number, y2: number, strokeWidth: number) {
  const pad = linePadding(strokeWidth);
  const left = Math.min(x1, x2);
  const top = Math.min(y1, y2);
  return {
    x: Math.round(left - pad),
    y: Math.round(top - pad),
    width: Math.max(1, Math.round(Math.abs(x2 - x1) + pad * 2)),
    height: Math.max(1, Math.round(Math.abs(y2 - y1) + pad * 2)),
    lineDirection: (x2 - x1) * (y2 - y1) < 0 ? ('up' as const) : ('down' as const),
  };
}

/** Quarter turns folded into 0 to 3. */
const normalTurns = (turns: number) => ((Math.round(turns) % 4) + 4) % 4;

export interface ShapeOrientation {
  mirrored: boolean;
  quarterTurns: number;
}

/** Where a custom outline stands now: mirrored first, then turned clockwise. */
export function shapeOrientation(data: ShapeData): ShapeOrientation {
  return { mirrored: data.mirrored === true, quarterTurns: normalTurns(data.quarterTurns ?? 0) };
}

/**
 * The orientation after one more flip of the layer. A horizontal flip after
 * `t` clockwise turns equals mirroring first and turning back `t`; a vertical
 * flip is a horizontal flip plus a half turn.
 */
export function orientationAfterFlip(
  o: ShapeOrientation,
  direction: 'horizontal' | 'vertical'
): ShapeOrientation {
  const back = normalTurns(-o.quarterTurns);
  return {
    mirrored: !o.mirrored,
    quarterTurns: direction === 'horizontal' ? back : normalTurns(back + 2),
  };
}

/** The orientation after `turns` more clockwise quarter turns. */
export function orientationAfterTurns(o: ShapeOrientation, turns: number): ShapeOrientation {
  return { mirrored: o.mirrored, quarterTurns: normalTurns(o.quarterTurns + turns) };
}

/**
 * Maps a point of the upright outline's box (`baseW` × `baseH`) to where it
 * sits in the layer once mirrored and turned.
 */
export function orientPoint(
  o: ShapeOrientation,
  baseW: number,
  baseH: number,
  px: number,
  py: number
): { x: number; y: number } {
  let x = o.mirrored ? baseW - px : px;
  let y = py;
  let h = baseH;
  let w = baseW;
  for (let i = 0; i < o.quarterTurns; i++) {
    const nx = h - y;
    y = x;
    x = nx;
    const nw = h;
    h = w;
    w = nw;
  }
  return { x, y };
}

/**
 * Builds the shape's path on `ctx` (layer-local coordinates). Returns false when
 * the box is too small to hold anything once the stroke is inset.
 */
export function traceShapePath(
  ctx: CanvasRenderingContext2D,
  data: ShapeData,
  width: number,
  height: number
): boolean {
  if (data.kind === 'line') {
    const { x1, y1, x2, y2 } = lineEndpoints(data, width, height);
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    return true;
  }

  const inset = Math.max(0, (data.strokeWidth || 0) / 2);
  const x = inset;
  const y = inset;
  const w = width - inset * 2;
  const h = height - inset * 2;
  if (w <= 0 || h <= 0) return false;

  if (data.kind === 'ellipse') {
    ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
    return true;
  }
  if (data.kind === 'custom') {
    const o = shapeOrientation(data);
    if (!o.mirrored && o.quarterTurns === 0) {
      getCustomShape(data.customShapeId).draw(ctx, x, y, w, h);
      return true;
    }
    // Draw the upright outline in its own box, then mirror and turn it into
    // the layer box, so a flipped or turned shape stays that way when redrawn.
    const odd = o.quarterTurns % 2 === 1;
    const baseW = odd ? height : width;
    const baseH = odd ? width : height;
    const origin = orientPoint(o, baseW, baseH, 0, 0);
    const ax = orientPoint(o, baseW, baseH, 1, 0);
    const ay = orientPoint(o, baseW, baseH, 0, 1);
    // The path keeps the points where they were drawn; restoring only drops
    // the turn so the caller's fill and stroke use its own transform.
    ctx.save();
    ctx.transform(ax.x - origin.x, ax.y - origin.y, ay.x - origin.x, ay.y - origin.y, origin.x, origin.y);
    getCustomShape(data.customShapeId).draw(ctx, inset, inset, baseW - inset * 2, baseH - inset * 2);
    ctx.restore();
    return true;
  }

  const radius = Math.max(0, Math.min(data.cornerRadius ?? 0, Math.min(w, h) / 2));
  if (radius > 0) {
    ctx.moveTo(x + radius, y);
    ctx.lineTo(x + w - radius, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
    ctx.lineTo(x + w, y + h - radius);
    ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
    ctx.lineTo(x + radius, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
    ctx.lineTo(x, y + radius);
    ctx.quadraticCurveTo(x, y, x + radius, y);
    ctx.closePath();
  } else {
    ctx.rect(x, y, w, h);
  }
  return true;
}

/** A line is only ever a stroke; every other kind can also be filled. */
export const shapeHasFill = (kind: ShapeKind) => kind !== 'line';

/** Default layer name for a new shape, e.g. "Line" or "Heart". */
export function shapeBaseName(kind: ShapeKind, customShapeId?: string): string {
  if (kind === 'ellipse') return 'Ellipse';
  if (kind === 'line') return 'Line';
  if (kind === 'custom') return getCustomShape(customShapeId).name;
  return 'Rectangle';
}

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** "Heart 2" becomes "Star 2" when the outline changes; any other name stays. */
export function renameForShape(name: string, oldBase: string, newBase: string): string {
  const match = new RegExp(`^${escapeRegExp(oldBase)}( \\d+)?$`).exec(name);
  return match ? `${newBase}${match[1] ?? ''}` : name;
}
