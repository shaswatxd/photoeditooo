import type { Point } from '../../types/editor';

/**
 * Marks with 1 every pixel of a `width` × `height` grid within `radius` of the
 * line through `points`. Follows the line, not just its points, so a fast stroke
 * with samples far apart leaves no gaps.
 */
export function strokeArea(points: Point[], radius: number, width: number, height: number): Uint8Array {
  const area = new Uint8Array(width * height);
  const r2 = radius * radius;
  const count = Math.max(1, points.length - 1);
  for (let i = 0; i < count && points.length > 0; i++) {
    const a = points[i];
    const b = points[i + 1] ?? a;
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x) - radius));
    const x1 = Math.min(width - 1, Math.ceil(Math.max(a.x, b.x) + radius));
    const y0 = Math.max(0, Math.floor(Math.min(a.y, b.y) - radius));
    const y1 = Math.min(height - 1, Math.ceil(Math.max(a.y, b.y) + radius));
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const p = y * width + x;
        if (area[p]) continue;
        const t = len2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / len2)) : 0;
        const ex = x - (a.x + dx * t), ey = y - (a.y + dy * t);
        if (ex * ex + ey * ey <= r2) area[p] = 1;
      }
  }
  return area;
}
