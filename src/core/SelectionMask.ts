import { Rect, Point } from '../types/editor';
import { createCanvas } from '../utils/canvasHelper';

export type SelectionType = 'rect' | 'ellipse' | 'lasso' | 'mask';

export class SelectionMask {
  public type: SelectionType | null = null;
  public rect: Rect | null = null;
  public points: Point[] = [];
  public active: boolean = false;
  public maskData: Uint8Array | null = null;
  public maskCanvas: HTMLCanvasElement | null = null;

  public setRect(x: number, y: number, width: number, height: number): void {
    const rx = width < 0 ? x + width : x;
    const ry = height < 0 ? y + height : y;
    const rw = Math.abs(width);
    const rh = Math.abs(height);

    this.type = 'rect';
    this.rect = { x: rx, y: ry, width: rw, height: rh };
    this.points = [
      { x: rx, y: ry },
      { x: rx + rw, y: ry },
      { x: rx + rw, y: ry + rh },
      { x: rx, y: ry + rh },
    ];
    this.active = rw > 0 && rh > 0;
  }

  public selectAll(width: number, height: number): void {
    this.setRect(0, 0, width, height);
  }

  public expand(amount: number, docWidth: number, docHeight: number): void {
    if (!this.rect || !this.hasSelection()) return;
    const nx = Math.max(0, this.rect.x - amount);
    const ny = Math.max(0, this.rect.y - amount);
    const nw = Math.min(docWidth - nx, this.rect.width + amount * 2);
    const nh = Math.min(docHeight - ny, this.rect.height + amount * 2);

    if (this.type === 'ellipse') {
      this.setEllipse(nx, ny, nw, nh);
    } else {
      this.setRect(nx, ny, nw, nh);
    }
  }

  public contract(amount: number): void {
    if (!this.rect || !this.hasSelection()) return;
    const nx = this.rect.x + amount;
    const ny = this.rect.y + amount;
    const nw = Math.max(1, this.rect.width - amount * 2);
    const nh = Math.max(1, this.rect.height - amount * 2);

    if (this.type === 'ellipse') {
      this.setEllipse(nx, ny, nw, nh);
    } else {
      this.setRect(nx, ny, nw, nh);
    }
  }

  public invert(docWidth: number, docHeight: number): void {
    if (!this.hasSelection()) {
      this.selectAll(docWidth, docHeight);
      return;
    }

    const maskData = new Uint8Array(docWidth * docHeight);
    for (let y = 0; y < docHeight; y++) {
      for (let x = 0; x < docWidth; x++) {
        maskData[y * docWidth + x] = this.isInside(x, y) ? 0 : 1;
      }
    }

    this.type = 'mask';
    this.rect = { x: 0, y: 0, width: docWidth, height: docHeight };
    this.maskData = maskData;
    this.points = [];
    this.active = true;
  }

  /**
   * Generates a full document mask buffer (values 0 or 255) from the current selection.
   */
  public getMaskData(docWidth: number, docHeight: number): Uint8Array {
    const data = new Uint8Array(docWidth * docHeight);
    if (!this.hasSelection()) return data;

    for (let y = 0; y < docHeight; y++) {
      for (let x = 0; x < docWidth; x++) {
        if (this.isInside(x, y)) {
          data[y * docWidth + x] = 255;
        }
      }
    }
    return data;
  }

  /**
   * Recreates this.maskCanvas and updates this.rect from this.maskData.
   */
  public syncFromMaskData(maskData: Uint8Array, docWidth: number, docHeight: number): void {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let anyActive = false;

    for (let y = 0; y < docHeight; y++) {
      for (let x = 0; x < docWidth; x++) {
        if (maskData[y * docWidth + x] > 0) {
          anyActive = true;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (!anyActive) {
      this.clear();
      return;
    }

    const canvas = createCanvas(docWidth, docHeight);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const imgData = ctx.createImageData(docWidth, docHeight);
      const d = imgData.data;
      for (let i = 0; i < maskData.length; i++) {
        const val = maskData[i];
        const idx = i * 4;
        d[idx] = 255;
        d[idx + 1] = 255;
        d[idx + 2] = 255;
        d[idx + 3] = val;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    this.type = 'mask';
    this.rect = { x: 0, y: 0, width: docWidth, height: docHeight };
    this.maskData = maskData;
    this.maskCanvas = canvas;
    this.points = [];
    this.active = true;
  }

  /**
   * Modifies selection into a border band of specified pixel width.
   * Uses morphological gradient (dilation minus erosion).
   */
  public border(width: number, docWidth: number, docHeight: number): void {
    if (!this.hasSelection()) return;
    const currentMask = this.getMaskData(docWidth, docHeight);
    const borderData = new Uint8Array(docWidth * docHeight);
    const r = Math.max(1, Math.round(width / 2));

    for (let y = 0; y < docHeight; y++) {
      for (let x = 0; x < docWidth; x++) {
        let hasInside = false;
        let hasOutside = false;

        const yMin = Math.max(0, y - r);
        const yMax = Math.min(docHeight - 1, y + r);
        const xMin = Math.max(0, x - r);
        const xMax = Math.min(docWidth - 1, x + r);

        for (let ny = yMin; ny <= yMax; ny++) {
          for (let nx = xMin; nx <= xMax; nx++) {
            if ((nx - x) * (nx - x) + (ny - y) * (ny - y) <= r * r) {
              const val = currentMask[ny * docWidth + nx];
              if (val > 128) hasInside = true;
              else hasOutside = true;
              if (hasInside && hasOutside) break;
            }
          }
          if (hasInside && hasOutside) break;
        }

        if (hasInside && hasOutside) {
          borderData[y * docWidth + x] = 255;
        }
      }
    }

    this.syncFromMaskData(borderData, docWidth, docHeight);
  }

  /**
   * Feathers the selection edge with a separable Gaussian / box blur.
   */
  public feather(radius: number, docWidth: number, docHeight: number): void {
    if (!this.hasSelection() || radius <= 0) return;
    const currentMask = this.getMaskData(docWidth, docHeight);
    const r = Math.max(1, Math.min(50, Math.round(radius)));
    const temp = new Float32Array(docWidth * docHeight);
    const output = new Uint8Array(docWidth * docHeight);

    // Horizontal box pass
    for (let y = 0; y < docHeight; y++) {
      let sum = 0;
      let count = 0;
      const yOffset = y * docWidth;

      for (let x = -r; x <= r; x++) {
        if (x >= 0 && x < docWidth) {
          sum += currentMask[yOffset + x];
          count++;
        }
      }

      for (let x = 0; x < docWidth; x++) {
        temp[yOffset + x] = sum / count;
        const removeX = x - r;
        const addX = x + r + 1;
        if (removeX >= 0) {
          sum -= currentMask[yOffset + removeX];
          count--;
        }
        if (addX < docWidth) {
          sum += currentMask[yOffset + addX];
          count++;
        }
      }
    }

    // Vertical box pass
    for (let x = 0; x < docWidth; x++) {
      let sum = 0;
      let count = 0;

      for (let y = -r; y <= r; y++) {
        if (y >= 0 && y < docHeight) {
          sum += temp[y * docWidth + x];
          count++;
        }
      }

      for (let y = 0; y < docHeight; y++) {
        output[y * docWidth + x] = Math.round(sum / count);
        const removeY = y - r;
        const addY = y + r + 1;
        if (removeY >= 0) {
          sum -= temp[removeY * docWidth + x];
          count--;
        }
        if (addY < docHeight) {
          sum += temp[addY * docWidth + x];
          count++;
        }
      }
    }

    this.syncFromMaskData(output, docWidth, docHeight);
  }

  /**
   * Smooths the selection by removing single-pixel spikes and jagged edges.
   */
  public smooth(radius: number, docWidth: number, docHeight: number): void {
    if (!this.hasSelection()) return;
    const currentMask = this.getMaskData(docWidth, docHeight);
    const r = Math.max(1, Math.min(5, Math.round(radius)));
    const smoothed = new Uint8Array(docWidth * docHeight);

    for (let y = 0; y < docHeight; y++) {
      for (let x = 0; x < docWidth; x++) {
        let insideCount = 0;
        let totalCount = 0;
        const yMin = Math.max(0, y - r);
        const yMax = Math.min(docHeight - 1, y + r);
        const xMin = Math.max(0, x - r);
        const xMax = Math.min(docWidth - 1, x + r);

        for (let ny = yMin; ny <= yMax; ny++) {
          for (let nx = xMin; nx <= xMax; nx++) {
            totalCount++;
            if (currentMask[ny * docWidth + nx] > 128) {
              insideCount++;
            }
          }
        }

        smoothed[y * docWidth + x] = insideCount >= totalCount / 2 ? 255 : 0;
      }
    }

    this.syncFromMaskData(smoothed, docWidth, docHeight);
  }

  public setEllipse(x: number, y: number, width: number, height: number): void {
    const rx = width < 0 ? x + width : x;
    const ry = height < 0 ? y + height : y;
    const rw = Math.abs(width);
    const rh = Math.abs(height);

    this.type = 'ellipse';
    this.rect = { x: rx, y: ry, width: rw, height: rh };
    this.active = rw > 0 && rh > 0;
  }

  public setLasso(points: Point[]): void {
    this.type = 'lasso';
    this.points = [...points];
    this.active = points.length >= 3;

    if (this.active) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      this.rect = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    } else {
      this.rect = null;
    }
  }

  public setMask(rect: Rect, maskData: Uint8Array, maskCanvas: HTMLCanvasElement): void {
    this.type = 'mask';
    this.rect = { ...rect };
    this.maskData = maskData;
    this.maskCanvas = maskCanvas;
    this.points = [];
    this.active = rect.width > 0 && rect.height > 0;
  }

  public getBounds(): Rect | null {
    if (this.rect) return { ...this.rect };
    if (this.points.length > 0) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of this.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    }
    return null;
  }

  public clear(): void {
    this.type = null;
    this.rect = null;
    this.points = [];
    this.active = false;
    this.maskData = null;
    if (this.maskCanvas) {
      try {
        this.maskCanvas.width = 0;
        this.maskCanvas.height = 0;
      } catch {}
      this.maskCanvas = null;
    }
  }

  public hasSelection(): boolean {
    return this.active && this.rect !== null && this.rect.width > 0 && this.rect.height > 0;
  }

  public isInside(x: number, y: number): boolean {
    if (!this.hasSelection() || !this.rect) return true;

    if (this.type === 'rect') {
      return (
        x >= this.rect.x &&
        x <= this.rect.x + this.rect.width &&
        y >= this.rect.y &&
        y <= this.rect.y + this.rect.height
      );
    }

    if (this.type === 'ellipse') {
      const cx = this.rect.x + this.rect.width / 2;
      const cy = this.rect.y + this.rect.height / 2;
      const rx = this.rect.width / 2;
      const ry = this.rect.height / 2;
      if (rx === 0 || ry === 0) return false;
      const normX = (x - cx) / rx;
      const normY = (y - cy) / ry;
      return normX * normX + normY * normY <= 1;
    }

    if (this.type === 'lasso' && this.points.length >= 3) {
      // Ray casting algorithm
      let inside = false;
      for (let i = 0, j = this.points.length - 1; i < this.points.length; j = i++) {
        const xi = this.points[i].x, yi = this.points[i].y;
        const xj = this.points[j].x, yj = this.points[j].y;
        const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    }

    if (this.type === 'mask') {
      if (
        x < this.rect.x ||
        y < this.rect.y ||
        x >= this.rect.x + this.rect.width ||
        y >= this.rect.y + this.rect.height
      ) {
        return false;
      }
      if (!this.maskData) return true;
      const ix = Math.floor(x - this.rect.x);
      const iy = Math.floor(y - this.rect.y);
      const idx = iy * this.rect.width + ix;
      const val = this.maskData[idx] ?? 0;
      return val > 128 || val === 1;
    }

    return true;
  }

  public isPointInside(x: number, y: number): boolean {
    return this.isInside(x, y);
  }

  public clipContext(ctx: CanvasRenderingContext2D, offsetX: number = 0, offsetY: number = 0): void {
    this.applyClip(ctx, offsetX, offsetY);
  }

  public applyClip(ctx: CanvasRenderingContext2D, offsetX: number = 0, offsetY: number = 0): void {
    if (!this.hasSelection() || !this.rect) return;

    ctx.beginPath();
    if (this.type === 'rect') {
      ctx.rect(
        this.rect.x - offsetX,
        this.rect.y - offsetY,
        this.rect.width,
        this.rect.height
      );
    } else if (this.type === 'ellipse') {
      const cx = this.rect.x - offsetX + this.rect.width / 2;
      const cy = this.rect.y - offsetY + this.rect.height / 2;
      const rx = Math.max(0, this.rect.width / 2);
      const ry = Math.max(0, this.rect.height / 2);
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    } else if (this.type === 'lasso' && this.points.length > 0) {
      ctx.moveTo(this.points[0].x - offsetX, this.points[0].y - offsetY);
      for (let i = 1; i < this.points.length; i++) {
        ctx.lineTo(this.points[i].x - offsetX, this.points[i].y - offsetY);
      }
      ctx.closePath();
    } else if (this.type === 'mask') {
      ctx.rect(
        this.rect.x - offsetX,
        this.rect.y - offsetY,
        this.rect.width,
        this.rect.height
      );
    }
    ctx.clip();
  }
}
