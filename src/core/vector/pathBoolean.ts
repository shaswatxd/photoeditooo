import polygonClipping, { type Polygon, type Ring } from 'polygon-clipping';
import type { PathAnchor, Point, VectorPath } from '../../types/editor';

export type BooleanPathOp = 'union' | 'subtract' | 'intersect' | 'exclude';

function isStraightEnough(p0: Point, cp1: Point, cp2: Point, p3: Point, tol: number): boolean {
  const dx = p3.x - p0.x;
  const dy = p3.y - p0.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return (
      Math.hypot(cp1.x - p0.x, cp1.y - p0.y) <= tol &&
      Math.hypot(cp2.x - p0.x, cp2.y - p0.y) <= tol
    );
  }
  const invLen = 1 / Math.sqrt(lenSq);
  const d1 = Math.abs((cp1.x - p0.x) * dy - (cp1.y - p0.y) * dx) * invLen;
  const d2 = Math.abs((cp2.x - p0.x) * dy - (cp2.y - p0.y) * dx) * invLen;
  return d1 <= tol && d2 <= tol;
}

function subdivideCubic(
  p0: Point,
  cp1: Point,
  cp2: Point,
  p3: Point,
  tol: number,
  depth: number,
  out: Array<[number, number]>
): void {
  if (depth >= 6 || isStraightEnough(p0, cp1, cp2, p3, tol)) {
    out.push([p3.x, p3.y]);
    return;
  }

  const m01 = { x: (p0.x + cp1.x) / 2, y: (p0.y + cp1.y) / 2 };
  const m12 = { x: (cp1.x + cp2.x) / 2, y: (cp1.y + cp2.y) / 2 };
  const m23 = { x: (cp2.x + p3.x) / 2, y: (cp2.y + p3.y) / 2 };
  const m012 = { x: (m01.x + m12.x) / 2, y: (m01.y + m12.y) / 2 };
  const m123 = { x: (m12.x + m23.x) / 2, y: (m12.y + m23.y) / 2 };
  const mid = { x: (m012.x + m123.x) / 2, y: (m012.y + m123.y) / 2 };

  subdivideCubic(p0, m01, m012, mid, tol, depth + 1, out);
  subdivideCubic(mid, m123, m23, p3, tol, depth + 1, out);
}

/** Flattens a VectorPath (including cubic Bézier handles) into a closed polygon ring. */
export function vectorPathToPolygon(path: VectorPath, tolerance = 0.5): Polygon | null {
  if (path.anchors.length < 3) return null;

  const ring: Array<[number, number]> = [[path.anchors[0].x, path.anchors[0].y]];
  const count = path.anchors.length;

  for (let i = 0; i < count; i++) {
    const curr = path.anchors[i];
    const next = path.anchors[(i + 1) % count];
    const cp1 = curr.cp2 ?? { x: curr.x, y: curr.y };
    const cp2 = next.cp1 ?? { x: next.x, y: next.y };
    subdivideCubic(curr, cp1, cp2, next, tolerance, 0, ring);
  }

  // Ensure closed ring for polygon-clipping
  const first = ring[0];
  const last = ring[ring.length - 1];
  if (Math.hypot(first[0] - last[0], first[1] - last[1]) > 1e-6) {
    ring.push([first[0], first[1]]);
  }

  return ring.length >= 4 ? [ring] : null;
}

/** Converts a polygon-clipping ring into a closed VectorPath with collinear cleanup. */
function ringToVectorPath(ring: Ring, name: string): VectorPath | null {
  const pts: Point[] = [];
  for (let i = 0; i < ring.length; i++) {
    const [x, y] = ring[i];
    const prev = pts[pts.length - 1];
    if (prev && Math.hypot(x - prev.x, y - prev.y) < 1e-4) continue;
    pts.push({ x, y });
  }
  if (pts.length > 1) {
    const first = pts[0];
    const last = pts[pts.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-4) {
      pts.pop();
    }
  }
  if (pts.length < 3) return null;

  // Remove strictly collinear intermediate vertices
  const simplified: Point[] = [];
  for (let i = 0; i < pts.length; i++) {
    const prev = pts[(i - 1 + pts.length) % pts.length];
    const curr = pts[i];
    const next = pts[(i + 1) % pts.length];
    const cross = Math.abs(
      (curr.x - prev.x) * (next.y - curr.y) - (curr.y - prev.y) * (next.x - curr.x)
    );
    if (cross > 1e-3) {
      simplified.push(curr);
    }
  }

  const finalPts = simplified.length >= 3 ? simplified : pts;
  const anchors: PathAnchor[] = finalPts.map((p) => ({
    x: p.x,
    y: p.y,
    cp1: { x: p.x, y: p.y },
    cp2: { x: p.x, y: p.y },
  }));

  return {
    id: 'path_' + Math.random().toString(36).substring(2, 9),
    name,
    anchors,
    closed: true,
  };
}

/** Computes unsigned polygon area (shoelace formula) for a list of anchors. */
export function pathPolygonArea(anchors: PathAnchor[]): number {
  if (anchors.length < 3) return 0;
  let sum = 0;
  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const b = anchors[(i + 1) % anchors.length];
    sum += a.x * b.y - b.x * a.y;
  }
  return Math.abs(sum) / 2;
}

const OP_LABELS: Record<BooleanPathOp, string> = {
  union: 'Union',
  subtract: 'Subtract',
  intersect: 'Intersect',
  exclude: 'Exclude',
};

/**
 * Performs a boolean geometry operation (`union`, `subtract`, `intersect`, `exclude`)
 * between two VectorPaths using the Martinez-Rueda-Feito polygon clipping engine.
 */
export function computeBooleanPaths(
  op: BooleanPathOp,
  pathA: VectorPath,
  pathB: VectorPath,
  tolerance = 0.5
): VectorPath[] {
  const polyA = vectorPathToPolygon(pathA, tolerance);
  const polyB = vectorPathToPolygon(pathB, tolerance);
  if (!polyA || !polyB) return [];

  let result;
  switch (op) {
    case 'union':
      result = polygonClipping.union(polyA, polyB);
      break;
    case 'subtract':
      result = polygonClipping.difference(polyA, polyB);
      break;
    case 'intersect':
      result = polygonClipping.intersection(polyA, polyB);
      break;
    case 'exclude':
      result = polygonClipping.xor(polyA, polyB);
      break;
  }

  const out: VectorPath[] = [];
  const baseLabel = `${OP_LABELS[op]} (${pathA.name}, ${pathB.name})`;
  let counter = 0;
  for (const polygon of result) {
    for (let rIdx = 0; rIdx < polygon.length; rIdx++) {
      counter++;
      const suffix = result.length === 1 && polygon.length === 1 ? '' : ` #${counter}`;
      const vp = ringToVectorPath(polygon[rIdx], `${baseLabel}${suffix}`);
      if (vp) out.push(vp);
    }
  }
  return out;
}
