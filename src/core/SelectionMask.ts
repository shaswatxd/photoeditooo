import { Rect, Point } from '../types/editor';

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
      return this.maskData[idx] === 1;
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
