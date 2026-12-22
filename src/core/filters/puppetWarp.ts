/**
 * Puppet warp: pins on the image, drag some and the picture bends around
 * them while staying as rigid as it can (moving least squares, rigid variant,
 * Schaefer et al. 2006). Pins that are not moved hold their part in place.
 */

export interface Pin {
  x: number;
  y: number;
}

/**
 * Rigid MLS map of point (x, y), for controls `p` that move to `q`.
 * Returns where (x, y) goes.
 */
export function mlsRigid(p: readonly Pin[], q: readonly Pin[], x: number, y: number): Pin {
  const n = p.length;
  if (n === 0) return { x, y };
  let sw = 0;
  let px = 0;
  let py = 0;
  let qx = 0;
  let qy = 0;
  const w = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const dx = p[i].x - x;
    const dy = p[i].y - y;
    const d2 = dx * dx + dy * dy;
    if (d2 < 1e-8) return { x: q[i].x, y: q[i].y };
    w[i] = 1 / d2;
    sw += w[i];
    px += w[i] * p[i].x;
    py += w[i] * p[i].y;
    qx += w[i] * q[i].x;
    qy += w[i] * q[i].y;
  }
  px /= sw;
  py /= sw;
  qx /= sw;
  qy /= sw;
  if (n === 1) return { x: x + q[0].x - p[0].x, y: y + q[0].y - p[0].y };

  const dx = x - px;
  const dy = y - py;
  let fx = 0;
  let fy = 0;
  for (let i = 0; i < n; i++) {
    const phx = p[i].x - px;
    const phy = p[i].y - py;
    const qhx = q[i].x - qx;
    const qhy = q[i].y - qy;
    // u = q̂x·p̂ + q̂y·(−p̂⊥), with p̂⊥ = (−p̂y, p̂x)
    const ux = qhx * phx + qhy * phy;
    const uy = qhx * phy - qhy * phx;
    fx += w[i] * (ux * dx + uy * dy);
    fy += w[i] * (ux * dy - uy * dx);
  }
  const len = Math.hypot(fx, fy);
  const dl = Math.hypot(dx, dy);
  if (len < 1e-12) return { x: x + qx - px, y: y + qy - py };
  return { x: (fx / len) * dl + qx, y: (fy / len) * dl + qy };
}

/**
 * Warps `src` so the pins at `from` end up at `to`. Works backwards: each
 * output pixel asks where it came from, on a coarse grid (`grid` px) that is
 * then interpolated. Pixels that come from outside the image are transparent.
 */
export function warpImage(
  src: ImageData,
  from: readonly Pin[],
  to: readonly Pin[],
  grid = 8
): Uint8ClampedArray<ArrayBuffer> {
  const { width: w, height: h, data } = src;
  const out = new Uint8ClampedArray(new ArrayBuffer(w * h * 4));
  const gw = Math.ceil(w / grid) + 1;
  const gh = Math.ceil(h / grid) + 1;
  const mx = new Float32Array(gw * gh);
  const my = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) {
      // Backward: controls are the moved pins, they map back to the originals.
      const s = mlsRigid(to, from, gx * grid, gy * grid);
      mx[gy * gw + gx] = s.x;
      my[gy * gw + gx] = s.y;
    }

  for (let y = 0; y < h; y++) {
    const gyf = y / grid;
    const gy0 = Math.min(gh - 2, Math.floor(gyf));
    const ty = gyf - gy0;
    for (let x = 0; x < w; x++) {
      const gxf = x / grid;
      const gx0 = Math.min(gw - 2, Math.floor(gxf));
      const tx = gxf - gx0;
      const i00 = gy0 * gw + gx0;
      const i10 = i00 + 1;
      const i01 = i00 + gw;
      const i11 = i01 + 1;
      const sx = (mx[i00] * (1 - tx) + mx[i10] * tx) * (1 - ty) + (mx[i01] * (1 - tx) + mx[i11] * tx) * ty;
      const sy = (my[i00] * (1 - tx) + my[i10] * tx) * (1 - ty) + (my[i01] * (1 - tx) + my[i11] * tx) * ty;
      // Bilinear sample of the source.
      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      if (x0 < -1 || y0 < -1 || x0 >= w || y0 >= h) continue;
      const fx = sx - x0;
      const fy = sy - y0;
      const o = (y * w + x) * 4;
      let a = 0;
      const acc = [0, 0, 0];
      for (let k = 0; k < 4; k++) {
        const xx = x0 + (k & 1);
        const yy = y0 + (k >> 1);
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const wk = (k & 1 ? fx : 1 - fx) * (k >> 1 ? fy : 1 - fy);
        const si = (yy * w + xx) * 4;
        const aw = wk * data[si + 3];
        a += aw;
        acc[0] += aw * data[si];
        acc[1] += aw * data[si + 1];
        acc[2] += aw * data[si + 2];
      }
      if (a <= 0) continue;
      out[o] = acc[0] / a;
      out[o + 1] = acc[1] / a;
      out[o + 2] = acc[2] / a;
      out[o + 3] = a;
    }
  }
  return out;
}

/** Fixed pins around the frame (corners and edge midpoints, plus thirds), so a bend stays local. */
export function edgePins(width: number, height: number): Pin[] {
  const pins: Pin[] = [];
  const xs = [0, width / 3, width / 2, (2 * width) / 3, width];
  const ys = [0, height / 3, height / 2, (2 * height) / 3, height];
  for (const x of xs) {
    pins.push({ x, y: 0 }, { x, y: height });
  }
  for (const y of ys.slice(1, -1)) {
    pins.push({ x: 0, y }, { x: width, y });
  }
  return pins;
}
