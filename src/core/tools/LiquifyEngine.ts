export type LiquifyToolType =
  | 'forward-warp'
  | 'reconstruct'
  | 'smooth'
  | 'twirl-cw'
  | 'twirl-ccw'
  | 'pucker'
  | 'bloat'
  | 'push-left'
  | 'freeze'
  | 'thaw';

export interface LiquifyBrush {
  size: number;     // 10 - 300 px
  density: number;  // 1 - 100 % (falloff exponent)
  pressure: number; // 1 - 100 % (strength per step)
}

/** Pixel rectangle, right and bottom exclusive. */
export interface LiquifyRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export class LiquifyMesh {
  public readonly width: number;
  public readonly height: number;
  public readonly spacing: number;
  public readonly cols: number;
  public readonly rows: number;

  public dx: Float32Array;
  public dy: Float32Array;
  public freeze: Float32Array;

  constructor(width: number, height: number, spacing: number = 8) {
    this.width = width;
    this.height = height;
    this.spacing = Math.max(4, spacing);
    this.cols = Math.ceil(width / this.spacing) + 1;
    this.rows = Math.ceil(height / this.spacing) + 1;

    const count = this.cols * this.rows;
    this.dx = new Float32Array(count);
    this.dy = new Float32Array(count);
    this.freeze = new Float32Array(count);
  }

  public clone(): LiquifyMesh {
    const copy = new LiquifyMesh(this.width, this.height, this.spacing);
    copy.dx.set(this.dx);
    copy.dy.set(this.dy);
    copy.freeze.set(this.freeze);
    return copy;
  }

  public reset(): void {
    this.dx.fill(0);
    this.dy.fill(0);
  }

  public resetFreeze(): void {
    this.freeze.fill(0);
  }

  /**
   * Applies an interactive brush stroke step to the mesh displacement vertices.
   * Returns the pixel area whose warp may have changed, for a partial re-render.
   */
  public applyBrush(
    tool: LiquifyToolType,
    cx: number,
    cy: number,
    deltaX: number,
    deltaY: number,
    brush: LiquifyBrush
  ): LiquifyRect {
    const r = brush.size / 2;
    const rSq = r * r;
    const strength = (brush.pressure / 100) * 0.8;
    const densityFactor = 1 + (100 - brush.density) / 50;

    const minCol = Math.max(0, Math.floor((cx - r) / this.spacing));
    const maxCol = Math.min(this.cols - 1, Math.ceil((cx + r) / this.spacing));
    const minRow = Math.max(0, Math.floor((cy - r) / this.spacing));
    const maxRow = Math.min(this.rows - 1, Math.ceil((cy + r) / this.spacing));
    // A vertex shapes the pixels of the four cells around it.
    const dirty: LiquifyRect = {
      x0: Math.max(0, (minCol - 1) * this.spacing),
      y0: Math.max(0, (minRow - 1) * this.spacing),
      x1: Math.min(this.width, (maxCol + 1) * this.spacing + 1),
      y1: Math.min(this.height, (maxRow + 1) * this.spacing + 1),
    };

    for (let row = minRow; row <= maxRow; row++) {
      const vy = row * this.spacing;
      const dyCenter = vy - cy;

      for (let col = minCol; col <= maxCol; col++) {
        const vx = col * this.spacing;
        const dxCenter = vx - cx;
        const distSq = dxCenter * dxCenter + dyCenter * dyCenter;

        if (distSq > rSq) continue;

        const idx = row * this.cols + col;
        const frozenAmount = this.freeze[idx];

        // Freeze and Thaw brushes modify the freeze mask directly
        if (tool === 'freeze') {
          const falloff = Math.pow(1 - Math.sqrt(distSq) / r, densityFactor);
          this.freeze[idx] = Math.min(1, this.freeze[idx] + falloff * (brush.pressure / 100));
          continue;
        }
        if (tool === 'thaw') {
          const falloff = Math.pow(1 - Math.sqrt(distSq) / r, densityFactor);
          this.freeze[idx] = Math.max(0, this.freeze[idx] - falloff * (brush.pressure / 100));
          continue;
        }

        // If vertex is 100% frozen, skip deformation
        if (frozenAmount >= 0.99) continue;
        const effectFactor = (1 - frozenAmount) * Math.pow(1 - Math.sqrt(distSq) / r, densityFactor) * strength;

        switch (tool) {
          case 'forward-warp': {
            this.dx[idx] += deltaX * effectFactor;
            this.dy[idx] += deltaY * effectFactor;
            break;
          }
          case 'reconstruct': {
            this.dx[idx] *= Math.max(0, 1 - effectFactor * 0.5);
            this.dy[idx] *= Math.max(0, 1 - effectFactor * 0.5);
            break;
          }
          case 'smooth': {
            // Average displacement with valid neighbor vertices
            let avgX = 0;
            let avgY = 0;
            let n = 0;
            if (col > 0) { avgX += this.dx[idx - 1]; avgY += this.dy[idx - 1]; n++; }
            if (col < this.cols - 1) { avgX += this.dx[idx + 1]; avgY += this.dy[idx + 1]; n++; }
            if (row > 0) { avgX += this.dx[idx - this.cols]; avgY += this.dy[idx - this.cols]; n++; }
            if (row < this.rows - 1) { avgX += this.dx[idx + this.cols]; avgY += this.dy[idx + this.cols]; n++; }
            if (n > 0) {
              avgX /= n;
              avgY /= n;
              this.dx[idx] += (avgX - this.dx[idx]) * effectFactor * 0.5;
              this.dy[idx] += (avgY - this.dy[idx]) * effectFactor * 0.5;
            }
            break;
          }
          case 'pucker': {
            // Shrink towards center
            const dirX = cx - vx;
            const dirY = cy - vy;
            this.dx[idx] += dirX * effectFactor * 0.2;
            this.dy[idx] += dirY * effectFactor * 0.2;
            break;
          }
          case 'bloat': {
            // Expand away from center
            const dirX = vx - cx;
            const dirY = vy - cy;
            this.dx[idx] += dirX * effectFactor * 0.2;
            this.dy[idx] += dirY * effectFactor * 0.2;
            break;
          }
          case 'twirl-cw': {
            // Rotate clockwise (tangent = -dy, dx)
            const angle = effectFactor * 0.3;
            const curX = this.dx[idx] + vx - cx;
            const curY = this.dy[idx] + vy - cy;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            const rotX = curX * cos - curY * sin;
            const rotY = curX * sin + curY * cos;
            this.dx[idx] = rotX - (vx - cx);
            this.dy[idx] = rotY - (vy - cy);
            break;
          }
          case 'twirl-ccw': {
            // Rotate counter-clockwise
            const angle = -effectFactor * 0.3;
            const curX = this.dx[idx] + vx - cx;
            const curY = this.dy[idx] + vy - cy;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            const rotX = curX * cos - curY * sin;
            const rotY = curX * sin + curY * cos;
            this.dx[idx] = rotX - (vx - cx);
            this.dy[idx] = rotY - (vy - cy);
            break;
          }
          case 'push-left': {
            // Push to the left of the stroke. With y pointing down, the left of
            // (dx, dy) is (dy, -dx): dragging up pushes pixels left, as in Photoshop.
            const speed = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
            if (speed > 0.001) {
              const perpX = deltaY / speed;
              const perpY = -deltaX / speed;
              this.dx[idx] += perpX * speed * effectFactor;
              this.dy[idx] += perpY * speed * effectFactor;
            }
            break;
          }
        }
      }
    }
    return dirty;
  }

  /**
   * Warps the source ImageData into destination ImageData using smooth inverse mapping.
   * `region` limits the work to part of the image. `keep` is an optional
   * layer-sized mask (0-255): where it is below 255 the result is blended back
   * towards the source, so a selection limits the warp.
   */
  public renderWarp(
    source: ImageData,
    destination: ImageData,
    region?: LiquifyRect,
    keep?: Uint8Array
  ): void {
    const sw = source.width;
    const sh = source.height;
    const xStart = region ? Math.max(0, Math.floor(region.x0)) : 0;
    const xEnd = region ? Math.min(sw, Math.ceil(region.x1)) : sw;
    const yStart = region ? Math.max(0, Math.floor(region.y0)) : 0;
    const yEnd = region ? Math.min(sh, Math.ceil(region.y1)) : sh;
    this.warpRows(source, destination, xStart, xEnd, yStart, yEnd, 0, keep);
  }

  /**
   * Renders one horizontal strip `[yStart..yEnd)` of a full-resolution `source`
   * image from a preview-sized mesh, scaling coordinates automatically so large
   * photos do not need a second full-resolution destination buffer in memory.
   */
  public renderScaledStrip(
    source: ImageData,
    stripDestination: ImageData,
    yStart: number,
    yEnd: number,
    keep?: Uint8Array
  ): void {
    const sw = source.width;
    const clampedStart = Math.max(0, Math.floor(yStart));
    const clampedEnd = Math.min(source.height, Math.ceil(yEnd));
    if (clampedEnd <= clampedStart) return;
    this.warpRows(source, stripDestination, 0, sw, clampedStart, clampedEnd, clampedStart, keep);
  }

  private warpRows(
    source: ImageData,
    destination: ImageData,
    xStart: number,
    xEnd: number,
    yStart: number,
    yEnd: number,
    dstOffsetY: number,
    keep?: Uint8Array
  ): void {
    const sw = source.width;
    const sh = source.height;
    const src = source.data;
    const dst = destination.data;
    const sp = this.spacing;
    const scaleX = sw / Math.max(1, this.width);
    const scaleY = sh / Math.max(1, this.height);

    for (let y = yStart; y < yEnd; y++) {
      const gy = Math.min(this.rows - 1, Math.max(0, y / scaleY / sp));
      const r0 = Math.floor(gy);
      const r1 = Math.min(this.rows - 1, r0 + 1);
      const ty = gy - r0;

      const rowOffset0 = r0 * this.cols;
      const rowOffset1 = r1 * this.cols;
      const srcRowOffset = y * sw;
      const dstRowOffset = (y - dstOffsetY) * sw;

      for (let x = xStart; x < xEnd; x++) {
        const gx = Math.min(this.cols - 1, Math.max(0, x / scaleX / sp));
        const c0 = Math.floor(gx);
        const c1 = Math.min(this.cols - 1, c0 + 1);
        const tx = gx - c0;

        // Bilinear interpolation of displacement vector from 4 grid corners
        const idx00 = rowOffset0 + c0;
        const idx10 = rowOffset0 + c1;
        const idx01 = rowOffset1 + c0;
        const idx11 = rowOffset1 + c1;

        const dx0 = this.dx[idx00] * (1 - tx) + this.dx[idx10] * tx;
        const dx1 = this.dx[idx01] * (1 - tx) + this.dx[idx11] * tx;
        const interpDx = (dx0 * (1 - ty) + dx1 * ty) * scaleX;

        const dy0 = this.dy[idx00] * (1 - tx) + this.dy[idx10] * tx;
        const dy1 = this.dy[idx01] * (1 - tx) + this.dy[idx11] * tx;
        const interpDy = (dy0 * (1 - ty) + dy1 * ty) * scaleY;

        // Inverse sample coordinate
        const sx = x - interpDx;
        const sy = y - interpDy;

        const dstIdx = (dstRowOffset + x) * 4;

        if (sx < 0 || sx >= sw - 1 || sy < 0 || sy >= sh - 1) {
          // Nearest/clamp fallback at boundary
          const cx = Math.max(0, Math.min(sw - 1, Math.round(sx)));
          const cy = Math.max(0, Math.min(sh - 1, Math.round(sy)));
          const srcIdx = (cy * sw + cx) * 4;
          dst[dstIdx] = src[srcIdx];
          dst[dstIdx + 1] = src[srcIdx + 1];
          dst[dstIdx + 2] = src[srcIdx + 2];
          dst[dstIdx + 3] = src[srcIdx + 3];
        } else {
          // Bilinear interpolation on pixels for artifact-free warping
          const x0 = Math.floor(sx);
          const y0 = Math.floor(sy);
          const fx = sx - x0;
          const fy = sy - y0;

          const p00 = (y0 * sw + x0) * 4;
          const p10 = p00 + 4;
          const p01 = ((y0 + 1) * sw + x0) * 4;
          const p11 = p01 + 4;

          const w00 = (1 - fx) * (1 - fy);
          const w10 = fx * (1 - fy);
          const w01 = (1 - fx) * fy;
          const w11 = fx * fy;

          dst[dstIdx] = Math.round(src[p00] * w00 + src[p10] * w10 + src[p01] * w01 + src[p11] * w11);
          dst[dstIdx + 1] = Math.round(src[p00 + 1] * w00 + src[p10 + 1] * w10 + src[p01 + 1] * w01 + src[p11 + 1] * w11);
          dst[dstIdx + 2] = Math.round(src[p00 + 2] * w00 + src[p10 + 2] * w10 + src[p01 + 2] * w01 + src[p11 + 2] * w11);
          dst[dstIdx + 3] = Math.round(src[p00 + 3] * w00 + src[p10 + 3] * w10 + src[p01 + 3] * w01 + src[p11 + 3] * w11);
        }

        if (keep) {
          const k = keep[srcRowOffset + x];
          if (k < 255) {
            const o = (srcRowOffset + x) * 4;
            const t = k / 255;
            for (let c = 0; c < 4; c++) {
              dst[dstIdx + c] = Math.round(src[o + c] + (dst[dstIdx + c] - src[o + c]) * t);
            }
          }
        }
      }
    }
  }

  /**
   * Draws wireframe deformation mesh on preview overlay canvas.
   */
  public drawMeshOverlay(ctx: CanvasRenderingContext2D, strokeColor: string = 'rgba(0, 220, 255, 0.45)'): void {
    ctx.save();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 0.75;
    ctx.beginPath();

    // Horizontal grid lines
    for (let r = 0; r < this.rows; r++) {
      const rowOffset = r * this.cols;
      for (let c = 0; c < this.cols; c++) {
        const idx = rowOffset + c;
        const x = c * this.spacing + this.dx[idx];
        const y = r * this.spacing + this.dy[idx];
        if (c === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
    }

    // Vertical grid lines
    for (let c = 0; c < this.cols; c++) {
      for (let r = 0; r < this.rows; r++) {
        const idx = r * this.cols + c;
        const x = c * this.spacing + this.dx[idx];
        const y = r * this.spacing + this.dy[idx];
        if (r === 0) {
          ctx.moveTo(x, y);
        } else {
          ctx.lineTo(x, y);
        }
      }
    }

    ctx.stroke();
    ctx.restore();
  }
}
