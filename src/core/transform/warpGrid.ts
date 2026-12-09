/**
 * Bicubic (Catmull-Rom) warp grid engine.
 *
 * Maps a source rectangle through a (cols+1) x (rows+1) mesh of control points
 * using smooth Catmull-Rom spline interpolation and triangle barycentric
 * inverse mapping with alpha-weighted bilinear pixel sampling.
 */

import type { Point } from './perspective';

export interface WarpGrid {
  cols: number;
  rows: number;
  /** Row-major control points, length = (rows + 1) * (cols + 1). */
  points: Point[];
}

export type WarpPreset = 'none' | 'arc' | 'arch' | 'bulge' | 'flag' | 'wave' | 'twist';

export const WARP_PRESETS: Array<{ id: WarpPreset; label: string }> = [
  { id: 'none', label: 'Custom' },
  { id: 'arc', label: 'Arc' },
  { id: 'arch', label: 'Arch' },
  { id: 'bulge', label: 'Bulge' },
  { id: 'flag', label: 'Flag' },
  { id: 'wave', label: 'Wave' },
  { id: 'twist', label: 'Twist' },
];

/** Creates an identity warp grid covering [offsetX, offsetX + width] x [offsetY, offsetY + height]. */
export function createWarpGrid(
  width: number,
  height: number,
  cols = 3,
  rows = 3,
  offsetX = 0,
  offsetY = 0
): WarpGrid {
  const c = Math.max(1, Math.min(8, Math.round(cols)));
  const r = Math.max(1, Math.min(8, Math.round(rows)));
  const points: Point[] = [];
  for (let row = 0; row <= r; row++) {
    const v = row / r;
    for (let col = 0; col <= c; col++) {
      const u = col / c;
      points.push({
        x: offsetX + u * width,
        y: offsetY + v * height,
      });
    }
  }
  return { cols: c, rows: r, points };
}

/** Builds a warp grid shaped by a preset and bend factor (-1 to 1). */
export function applyWarpPreset(
  width: number,
  height: number,
  preset: WarpPreset,
  bend = 0.25,
  cols = 3,
  rows = 3,
  offsetX = 0,
  offsetY = 0
): WarpGrid {
  const grid = createWarpGrid(width, height, cols, rows, offsetX, offsetY);
  if (preset === 'none' || Math.abs(bend) < 1e-4) {
    return grid;
  }

  const clampedBend = Math.max(-1, Math.min(1, bend));
  const cx = offsetX + width / 2;
  const cy = offsetY + height / 2;
  const minDim = Math.min(width, height);

  for (let row = 0; row <= grid.rows; row++) {
    const v = row / grid.rows; // 0..1
    const ny = v * 2 - 1; // -1..1
    for (let col = 0; col <= grid.cols; col++) {
      const u = col / grid.cols; // 0..1
      const nx = u * 2 - 1; // -1..1
      const idx = row * (grid.cols + 1) + col;
      let x = grid.points[idx].x;
      let y = grid.points[idx].y;

      switch (preset) {
        case 'arc': {
          // Smooth parabolic arch bending top & bottom together
          const curve = (1 - nx * nx) * clampedBend * height * 0.45;
          y -= curve;
          break;
        }
        case 'arch': {
          // Arch with slight horizontal fan-out at the apex
          const arch = Math.cos(nx * (Math.PI / 2)) * clampedBend * height * 0.5;
          y -= arch;
          x += nx * (1 - v) * clampedBend * width * 0.12;
          break;
        }
        case 'bulge': {
          // Radial inflate / pinch around center
          const r2 = nx * nx + ny * ny;
          const factor = Math.max(0, 1 - r2 * 0.5) * clampedBend * 0.45;
          x += (x - cx) * factor;
          y += (y - cy) * factor;
          break;
        }
        case 'flag': {
          // Sinusoidal flag wave along X
          const wave = Math.sin(u * Math.PI * 2) * clampedBend * height * 0.3;
          y += wave;
          break;
        }
        case 'wave': {
          // Combined horizontal & vertical wave
          const wy = Math.sin(u * Math.PI * 2) * clampedBend * height * 0.22;
          const wx = Math.sin(v * Math.PI * 2) * clampedBend * width * 0.12;
          x += wx;
          y += wy;
          break;
        }
        case 'twist': {
          // Swirl interior points around center
          const dist = Math.hypot(nx, ny);
          const falloff = Math.max(0, 1 - dist * 0.65);
          const angle = clampedBend * Math.PI * 0.65 * falloff;
          const dx = x - cx;
          const dy = y - cy;
          const cos = Math.cos(angle);
          const sin = Math.sin(angle);
          x = cx + dx * cos - dy * sin;
          y = cy + dx * sin + dy * cos;
          break;
        }
      }

      // Guard against NaN/Infinity on degenerate 0-size inputs
      if (Number.isFinite(x) && Number.isFinite(y) && minDim >= 0) {
        grid.points[idx] = { x, y };
      }
    }
  }

  return grid;
}

/** Catmull-Rom 1D interpolation between p1 and p2 given neighbors p0 and p3. */
function catmullRom(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * t +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * t3)
  );
}

/** Reads a grid point with linear extrapolation for out-of-range indices (smooth endpoints). */
function getGridPoint(grid: WarpGrid, col: number, row: number): Point {
  const stride = grid.cols + 1;
  if (col >= 0 && col <= grid.cols && row >= 0 && row <= grid.rows) {
    return grid.points[row * stride + col];
  }

  // Clamp and linearly reflect phantom control point outside boundary
  const c0 = Math.max(0, Math.min(grid.cols, col));
  const r0 = Math.max(0, Math.min(grid.rows, row));
  const cIn = col < 0 ? Math.min(grid.cols, 1) : col > grid.cols ? Math.max(0, grid.cols - 1) : c0;
  const rIn = row < 0 ? Math.min(grid.rows, 1) : row > grid.rows ? Math.max(0, grid.rows - 1) : r0;

  const edge = grid.points[r0 * stride + c0];
  const inner = grid.points[rIn * stride + cIn];
  return {
    x: 2 * edge.x - inner.x,
    y: 2 * edge.y - inner.y,
  };
}

/** Evaluates the smooth bicubic Catmull-Rom warp surface at normalized coordinates (u, v) in [0, 1]. */
export function evaluateWarpSurface(grid: WarpGrid, u: number, v: number): Point {
  const cu = Math.max(0, Math.min(1, u)) * grid.cols;
  const cv = Math.max(0, Math.min(1, v)) * grid.rows;

  const col = Math.min(grid.cols - 1, Math.floor(cu));
  const row = Math.min(grid.rows - 1, Math.floor(cv));
  const tu = cu - col;
  const tv = cv - row;

  const rx: [number, number, number, number] = [0, 0, 0, 0];
  const ry: [number, number, number, number] = [0, 0, 0, 0];

  for (let dr = -1; dr <= 2; dr++) {
    const p0 = getGridPoint(grid, col - 1, row + dr);
    const p1 = getGridPoint(grid, col, row + dr);
    const p2 = getGridPoint(grid, col + 1, row + dr);
    const p3 = getGridPoint(grid, col + 2, row + dr);
    rx[dr + 1] = catmullRom(p0.x, p1.x, p2.x, p3.x, tu);
    ry[dr + 1] = catmullRom(p0.y, p1.y, p2.y, p3.y, tu);
  }

  return {
    x: catmullRom(rx[0], rx[1], rx[2], rx[3], tv),
    y: catmullRom(ry[0], ry[1], ry[2], ry[3], tv),
  };
}

/** Computes integer pixel bounding box covering the curved warp surface. */
export function warpGridBounds(
  grid: WarpGrid,
  samplesPerCell = 4
): { x: number; y: number; width: number; height: number } {
  const stepsU = Math.max(4, grid.cols * samplesPerCell);
  const stepsV = Math.max(4, grid.rows * samplesPerCell);
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let iv = 0; iv <= stepsV; iv++) {
    const v = iv / stepsV;
    for (let iu = 0; iu <= stepsU; iu++) {
      const u = iu / stepsU;
      const pt = evaluateWarpSurface(grid, u, v);
      if (pt.x < minX) minX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y > maxY) maxY = pt.y;
    }
  }

  const x = Math.floor(minX + 1e-6);
  const y = Math.floor(minY + 1e-6);
  return {
    x,
    y,
    width: Math.max(1, Math.ceil(maxX - 1e-6) - x),
    height: Math.max(1, Math.ceil(maxY - 1e-6) - y),
  };
}

/** Returns true when all control points are still at their default unwarped positions. */
export function isIdentityWarpGrid(
  grid: WarpGrid,
  width: number,
  height: number,
  offsetX = 0,
  offsetY = 0
): boolean {
  const base = createWarpGrid(width, height, grid.cols, grid.rows, offsetX, offsetY);
  if (base.points.length !== grid.points.length) return false;
  for (let i = 0; i < base.points.length; i++) {
    if (
      Math.abs(grid.points[i].x - base.points[i].x) > 0.25 ||
      Math.abs(grid.points[i].y - base.points[i].y) > 0.25
    ) {
      return false;
    }
  }
  return true;
}

/**
 * Alpha-weighted bilinear sample from `source` at continuous pixel coords (u, v) in [0, 1].
 */
function sampleBilinear(
  source: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  u: number,
  v: number,
  out: Uint8ClampedArray,
  dstIdx: number
): void {
  const sx = Math.max(0, Math.min(srcW - 1, u * srcW - 0.5));
  const sy = Math.max(0, Math.min(srcH - 1, v * srcH - 0.5));
  const x0 = Math.floor(sx);
  const y0 = Math.floor(sy);
  const fx = sx - x0;
  const fy = sy - y0;

  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;

  for (let dy = 0; dy < 2; dy++) {
    const py = y0 + dy;
    if (py >= srcH) continue;
    const wy = dy ? fy : 1 - fy;
    for (let dx = 0; dx < 2; dx++) {
      const px = x0 + dx;
      if (px >= srcW) continue;
      const s = (py * srcW + px) * 4;
      const alpha = (dx ? fx : 1 - fx) * wy * source[s + 3];
      r += source[s] * alpha;
      g += source[s + 1] * alpha;
      b += source[s + 2] * alpha;
      a += alpha;
    }
  }

  if (a <= 0) return;
  out[dstIdx] = r / a;
  out[dstIdx + 1] = g / a;
  out[dstIdx + 2] = b / a;
  out[dstIdx + 3] = a;
}

function rasterizeTriangle(
  source: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  out: Uint8ClampedArray,
  boundsX: number,
  boundsY: number,
  outW: number,
  outH: number,
  x0: number,
  y0: number,
  u0: number,
  v0: number,
  x1: number,
  y1: number,
  u1: number,
  v1: number,
  x2: number,
  y2: number,
  u2: number,
  v2: number
): void {
  const denom = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (Math.abs(denom) < 1e-6) return;
  const invDenom = 1 / denom;

  const minCol = Math.max(0, Math.floor(Math.min(x0, x1, x2) - boundsX));
  const maxCol = Math.min(outW - 1, Math.ceil(Math.max(x0, x1, x2) - boundsX));
  const minRow = Math.max(0, Math.floor(Math.min(y0, y1, y2) - boundsY));
  const maxRow = Math.min(outH - 1, Math.ceil(Math.max(y0, y1, y2) - boundsY));

  const eps = -1e-4;
  for (let row = minRow; row <= maxRow; row++) {
    const py = boundsY + row + 0.5;
    for (let col = minCol; col <= maxCol; col++) {
      const px = boundsX + col + 0.5;
      const w0 = ((y1 - y2) * (px - x2) + (x2 - x1) * (py - y2)) * invDenom;
      if (w0 < eps) continue;
      const w1 = ((y2 - y0) * (px - x2) + (x0 - x2) * (py - y2)) * invDenom;
      if (w1 < eps) continue;
      const w2 = 1 - w0 - w1;
      if (w2 < eps) continue;

      const u = w0 * u0 + w1 * u1 + w2 * u2;
      const v = w0 * v0 + w1 * v1 + w2 * v2;
      sampleBilinear(source, srcW, srcH, u, v, out, (row * outW + col) * 4);
    }
  }
}

/**
 * Warps RGBA pixels through `grid`.
 * `subdivisions` controls mesh density per axis (default 20 for full-res quality; use ~10 for live preview).
 */
export function warpGridPixels(
  source: Uint8ClampedArray,
  width: number,
  height: number,
  grid: WarpGrid,
  subdivisions = 20
): { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number; x: number; y: number } {
  const steps = Math.max(4, Math.min(48, Math.round(subdivisions)));
  const stride = steps + 1;
  const pts = new Array<Point>(stride * stride);

  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (let iv = 0; iv <= steps; iv++) {
    const v = iv / steps;
    for (let iu = 0; iu <= steps; iu++) {
      const u = iu / steps;
      const p = evaluateWarpSurface(grid, u, v);
      pts[iv * stride + iu] = p;
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }

  const bx = Math.floor(minX + 1e-6);
  const by = Math.floor(minY + 1e-6);
  const bw = Math.max(1, Math.ceil(maxX - 1e-6) - bx);
  const bh = Math.max(1, Math.ceil(maxY - 1e-6) - by);
  const out = new Uint8ClampedArray(bw * bh * 4);

  for (let iv = 0; iv < steps; iv++) {
    const v0 = iv / steps;
    const v1 = (iv + 1) / steps;
    for (let iu = 0; iu < steps; iu++) {
      const u0 = iu / steps;
      const u1 = (iu + 1) / steps;

      const p00 = pts[iv * stride + iu];
      const p10 = pts[iv * stride + (iu + 1)];
      const p11 = pts[(iv + 1) * stride + (iu + 1)];
      const p01 = pts[(iv + 1) * stride + iu];

      // Split each curved sub-quad into 2 triangles (seam-free)
      rasterizeTriangle(
        source, width, height, out, bx, by, bw, bh,
        p00.x, p00.y, u0, v0,
        p10.x, p10.y, u1, v0,
        p11.x, p11.y, u1, v1
      );
      rasterizeTriangle(
        source, width, height, out, bx, by, bw, bh,
        p00.x, p00.y, u0, v0,
        p11.x, p11.y, u1, v1,
        p01.x, p01.y, u0, v1
      );
    }
  }

  return { data: out, width: bw, height: bh, x: bx, y: by };
}
