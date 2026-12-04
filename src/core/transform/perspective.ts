/**
 * Four-corner (perspective) warp. A homography maps the source rectangle onto
 * any convex quadrilateral; pixels are filled by inverse mapping with bilinear
 * sampling.
 */

export interface Point {
  x: number;
  y: number;
}

/** Corners in the order top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point];

/** Row-major 3×3 matrix. */
export type Matrix3 = [number, number, number, number, number, number, number, number, number];

export const rectQuad = (width: number, height: number): Quad => [
  { x: 0, y: 0 },
  { x: width, y: 0 },
  { x: width, y: height },
  { x: 0, y: height },
];

/** A twisted or folded quad has no sensible perspective, so only convex ones pass. */
export function isConvexQuad(quad: Quad): boolean {
  let sign = 0;
  for (let i = 0; i < 4; i++) {
    const a = quad[i];
    const b = quad[(i + 1) % 4];
    const c = quad[(i + 2) % 4];
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (Math.abs(cross) < 1e-6) return false;
    if (sign !== 0 && Math.sign(cross) !== sign) return false;
    sign = Math.sign(cross);
  }
  return true;
}

export function quadBounds(quad: Quad): { x: number; y: number; width: number; height: number } {
  const xs = quad.map((p) => p.x);
  const ys = quad.map((p) => p.y);
  const x = Math.floor(Math.min(...xs) + 1e-6);
  const y = Math.floor(Math.min(...ys) + 1e-6);
  return {
    x,
    y,
    width: Math.max(1, Math.ceil(Math.max(...xs) - 1e-6) - x),
    height: Math.max(1, Math.ceil(Math.max(...ys) - 1e-6) - y),
  };
}

/** Homography taking the unit square onto the quad (Heckbert's closed form). */
function unitSquareToQuad([p0, p1, p2, p3]: Quad): Matrix3 {
  const sx = p0.x - p1.x + p2.x - p3.x;
  const sy = p0.y - p1.y + p2.y - p3.y;
  let g = 0;
  let h = 0;
  if (Math.abs(sx) > 1e-9 || Math.abs(sy) > 1e-9) {
    const dx1 = p1.x - p2.x;
    const dx2 = p3.x - p2.x;
    const dy1 = p1.y - p2.y;
    const dy2 = p3.y - p2.y;
    const det = dx1 * dy2 - dx2 * dy1;
    g = (sx * dy2 - dx2 * sy) / det;
    h = (dx1 * sy - sx * dy1) / det;
  }
  return [
    p1.x - p0.x + g * p1.x,
    p3.x - p0.x + h * p3.x,
    p0.x,
    p1.y - p0.y + g * p1.y,
    p3.y - p0.y + h * p3.y,
    p0.y,
    g,
    h,
    1,
  ];
}

/** Adjugate: an inverse up to scale, which is all a homography needs. */
function adjugate([a, b, c, d, e, f, g, h, i]: Matrix3): Matrix3 {
  return [
    e * i - f * h,
    c * h - b * i,
    b * f - c * e,
    f * g - d * i,
    a * i - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d,
  ];
}

export function applyMatrix(m: Matrix3, x: number, y: number): Point {
  const w = m[6] * x + m[7] * y + m[8];
  return { x: (m[0] * x + m[1] * y + m[2]) / w, y: (m[3] * x + m[4] * y + m[5]) / w };
}

/** Matrix taking a point of the quad back to unit-square (0…1) coordinates. */
export const quadToUnitSquare = (quad: Quad): Matrix3 => adjugate(unitSquareToQuad(quad));

/**
 * How much of the pixel centred on (x, y) the quad covers, judged from the
 * distance to its nearest edge. Smooths the outline without blurring inside it.
 */
function edgeCoverage(quad: Quad): (x: number, y: number) => number {
  const [a, b, c] = quad;
  const turn = Math.sign((b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)) || 1;
  const edges = quad.map((from, i) => {
    const to = quad[(i + 1) % 4];
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    return { from, nx: (-(to.y - from.y) / length) * turn, ny: ((to.x - from.x) / length) * turn };
  });
  return (x, y) => {
    let coverage = 1;
    for (const { from, nx, ny } of edges) {
      const inside = (x - from.x) * nx + (y - from.y) * ny + 0.5;
      if (inside < coverage) coverage = inside;
    }
    return coverage;
  };
}

/**
 * Warps RGBA pixels so the source rectangle lands on `quad`. The result covers
 * `quadBounds(quad)`; everything outside the quad is transparent.
 */
export function warpPixels(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  quad: Quad
): { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number; x: number; y: number } {
  const bounds = quadBounds(quad);
  const out = new Uint8ClampedArray(bounds.width * bounds.height * 4);
  const inverse = quadToUnitSquare(quad);
  const coverageAt = edgeCoverage(quad);

  for (let row = 0; row < bounds.height; row++) {
    for (let col = 0; col < bounds.width; col++) {
      const px = bounds.x + col + 0.5;
      const py = bounds.y + row + 0.5;
      const coverage = coverageAt(px, py);
      if (coverage <= 0) continue;
      const unit = applyMatrix(inverse, px, py);
      // Held inside the image, so edge pixels keep their full strength.
      const u = Math.max(0, Math.min(width - 1, unit.x * width - 0.5));
      const v = Math.max(0, Math.min(height - 1, unit.y * height - 0.5));

      const x0 = Math.floor(u);
      const y0 = Math.floor(v);
      const fx = u - x0;
      const fy = v - y0;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      // Weighted by alpha so transparent neighbours do not darken the edges.
      for (let dy = 0; dy < 2; dy++) {
        const sy = y0 + dy;
        if (sy >= height) continue;
        for (let dx = 0; dx < 2; dx++) {
          const sx = x0 + dx;
          if (sx >= width) continue;
          const s = (sy * width + sx) * 4;
          const alpha = (dx ? fx : 1 - fx) * (dy ? fy : 1 - fy) * source[s + 3];
          r += source[s] * alpha;
          g += source[s + 1] * alpha;
          b += source[s + 2] * alpha;
          a += alpha;
        }
      }
      if (a <= 0) continue;
      const t = (row * bounds.width + col) * 4;
      out[t] = r / a;
      out[t + 1] = g / a;
      out[t + 2] = b / a;
      out[t + 3] = a * coverage;
    }
  }
  return { data: out, ...bounds };
}
