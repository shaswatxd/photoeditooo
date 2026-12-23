import type { Point, TransformState } from '../../types/editor';
import type { CropHandle } from '../../core/cropBox';
import { warpGridBounds } from '../../core/transform/warpGrid';

/** A grab point of the free transform box, a perspective corner (p0 to p3) or a warp mesh point (w:index). */
export type TransformHandle =
  | 'nw'
  | 'n'
  | 'ne'
  | 'e'
  | 'se'
  | 's'
  | 'sw'
  | 'w'
  | 'rotate'
  | 'move'
  | 'p0'
  | 'p1'
  | 'p2'
  | 'p3'
  | `w:${number}`
  | null;

/**
 * Which transform handle sits under a document-space point. The grab distance
 * is in screen pixels, so it is divided by the zoom.
 */
export function hitTestTransformHandle(ts: TransformState, docPos: Point, zoom: number): TransformHandle {
  if (!ts.active) return null;

  const tol = 14 / zoom;

  if (ts.mode === 'perspective' && ts.quad) {
    for (let i = 0; i < 4; i++) {
      if (Math.hypot(docPos.x - ts.quad[i].x, docPos.y - ts.quad[i].y) <= tol) {
        return `p${i}` as 'p0' | 'p1' | 'p2' | 'p3';
      }
    }
    // Point-in-convex-quad test for dragging whole perspective quad
    let sign = 0;
    let inside = true;
    for (let i = 0; i < 4; i++) {
      const a = ts.quad[i];
      const b = ts.quad[(i + 1) % 4];
      const cross = (b.x - a.x) * (docPos.y - a.y) - (b.y - a.y) * (docPos.x - a.x);
      if (Math.abs(cross) > 1e-6) {
        if (sign === 0) sign = Math.sign(cross);
        else if (Math.sign(cross) !== sign) {
          inside = false;
          break;
        }
      }
    }
    return inside ? 'move' : null;
  }

  if (ts.mode === 'warp' && ts.warpGrid) {
    let bestIdx = -1;
    let bestDist = tol;
    for (let i = 0; i < ts.warpGrid.points.length; i++) {
      const pt = ts.warpGrid.points[i];
      const d = Math.hypot(docPos.x - pt.x, docPos.y - pt.y);
      if (d <= bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0) return `w:${bestIdx}`;

    const bounds = warpGridBounds(ts.warpGrid, 2);
    if (
      docPos.x >= bounds.x &&
      docPos.x <= bounds.x + bounds.width &&
      docPos.y >= bounds.y &&
      docPos.y <= bounds.y + bounds.height
    ) {
      return 'move';
    }
    return null;
  }

  const tw = ts.width * ts.scaleX;
  const th = ts.height * ts.scaleY;
  const cx = ts.x + tw / 2;
  const cy = ts.y + th / 2;
  const w2 = Math.abs(tw) / 2;
  const h2 = Math.abs(th) / 2;

  // Rotate docPos backwards to aligned box coordinates
  const dx = docPos.x - cx;
  const dy = docPos.y - cy;
  const cos = Math.cos(-ts.rotation);
  const sin = Math.sin(-ts.rotation);
  const unrotX = dx * cos - dy * sin;
  const unrotY = dx * sin + dy * cos;

  const rotDist = 24 / zoom;

  // Check rotation pin
  if (Math.hypot(unrotX, unrotY - (-h2 - rotDist)) <= 14 / zoom) {
    return 'rotate';
  }

  // Check 8 handles
  if (Math.hypot(unrotX - -w2, unrotY - -h2) <= tol) return 'nw';
  if (Math.hypot(unrotX - 0, unrotY - -h2) <= tol) return 'n';
  if (Math.hypot(unrotX - w2, unrotY - -h2) <= tol) return 'ne';
  if (Math.hypot(unrotX - w2, unrotY - 0) <= tol) return 'e';
  if (Math.hypot(unrotX - w2, unrotY - h2) <= tol) return 'se';
  if (Math.hypot(unrotX - 0, unrotY - h2) <= tol) return 's';
  if (Math.hypot(unrotX - -w2, unrotY - h2) <= tol) return 'sw';
  if (Math.hypot(unrotX - -w2, unrotY - 0) <= tol) return 'w';

  // Check inside bounding box
  if (Math.abs(unrotX) <= w2 && Math.abs(unrotY) <= h2) {
    return 'move';
  }

  return null;
}

const RESIZE_CURSORS: Record<string, string> = {
  nw: 'cursor-nwse-resize',
  se: 'cursor-nwse-resize',
  ne: 'cursor-nesw-resize',
  sw: 'cursor-nesw-resize',
  n: 'cursor-ns-resize',
  s: 'cursor-ns-resize',
  e: 'cursor-ew-resize',
  w: 'cursor-ew-resize',
};

/** Cursor for a transform handle; `dragging` is true while one is held. */
export function transformCursorClass(handle: TransformHandle, dragging: boolean): string {
  if (handle === 'rotate') return 'cursor-alias';
  if (handle && RESIZE_CURSORS[handle]) return RESIZE_CURSORS[handle];
  if (handle === 'move') return 'cursor-move';
  if (handle?.startsWith('p') || handle?.startsWith('w:'))
    return dragging ? 'cursor-grabbing' : 'cursor-grab';
  return 'cursor-default';
}

export interface ViewportCursorInput {
  splitActive: boolean;
  transformActive: boolean;
  draggedHandle: TransformHandle;
  hoveredHandle: TransformHandle;
  spacePressed: boolean;
  tool: string;
  /** Part of the crop box under the pointer, or being dragged. */
  cropHandle?: CropHandle | null;
  /** The pointer is over a selection that a drag would move. */
  overSelection?: boolean;
}

/** Cursor class for the canvas area, from the most specific state to the tool's own cursor. */
export function viewportCursorClass(input: ViewportCursorInput): string {
  if (input.splitActive) return 'cursor-ew-resize';
  if (input.transformActive) {
    return transformCursorClass(input.draggedHandle || input.hoveredHandle, Boolean(input.draggedHandle));
  }
  if (input.spacePressed || input.tool === 'hand') return 'cursor-grab active:cursor-grabbing';
  if (input.cropHandle) return transformCursorClass(input.cropHandle, false);
  if (input.overSelection) return 'cursor-move';
  if (input.tool === 'zoom') return 'cursor-zoom-in';
  if (input.tool === 'move') return 'cursor-move';
  if (input.tool === 'text') return 'cursor-text';
  return 'cursor-crosshair';
}
