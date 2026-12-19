import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { getCustomShape } from '../../utils/customShapes';

export type ShapeType = 'rect' | 'rounded-rect' | 'ellipse' | 'line' | 'custom';

export interface ShapeOptions {
  type: ShapeType;
  customShapeId?: string;
  fillColor: string;
  strokeColor: string;
  strokeWidth: number;
  cornerRadius?: number;
}

export class ShapeTool extends BaseTool {
  public readonly name = 'shape';
  public options: ShapeOptions;
  private startX: number = 0;
  private startY: number = 0;
  private isDrawing: boolean = false;

  constructor(options?: Partial<ShapeOptions>) {
    super();
    this.options = {
      type: options?.type ?? 'rect',
      customShapeId: options?.customShapeId ?? 'heart',
      fillColor: options?.fillColor ?? '#3b82f6',
      strokeColor: options?.strokeColor ?? '#1d4ed8',
      strokeWidth: options?.strokeWidth ?? 2,
      cornerRadius: options?.cornerRadius ?? 8,
    };
  }

  public onPointerDown(x: number, y: number, layer: Layer): void {
    if (layer.locked) return;
    this.startX = x;
    this.startY = y;
    this.isDrawing = true;
  }

  public onPointerMove(_x: number, _y: number, _layer: Layer): void {}

  public onPointerUp(layer: Layer, currentX?: number, currentY?: number): void {
    if (!this.isDrawing || layer.locked) return;
    this.isDrawing = false;
    if (currentX !== undefined && currentY !== undefined) {
      this.drawShape(this.startX, this.startY, currentX - this.startX, currentY - this.startY, layer);
    }
  }

  public drawShape(x: number, y: number, width: number, height: number, layer: Layer): void {
    const ctx = layer.ctx;
    layer.invalidateRenderCache();
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    ctx.fillStyle = this.options.fillColor;
    ctx.strokeStyle = this.options.strokeColor;
    ctx.lineWidth = this.options.strokeWidth;

    const rx = width < 0 ? x + width : x;
    const ry = height < 0 ? y + height : y;
    const rw = Math.abs(width);
    const rh = Math.abs(height);

    ctx.beginPath();
    if (this.options.type === 'rect') {
      ctx.rect(rx - layer.x, ry - layer.y, rw, rh);
    } else if (this.options.type === 'rounded-rect') {
      const radius = Math.max(
        0,
        Math.min(this.options.cornerRadius ?? 8, Math.min(rw, rh) / 2)
      );
      if (typeof ctx.roundRect === 'function') {
        ctx.roundRect(rx - layer.x, ry - layer.y, rw, rh, radius);
      } else {
        const lx = rx - layer.x;
        const ly = ry - layer.y;
        ctx.moveTo(lx + radius, ly);
        ctx.arcTo(lx + rw, ly, lx + rw, ly + rh, radius);
        ctx.arcTo(lx + rw, ly + rh, lx, ly + rh, radius);
        ctx.arcTo(lx, ly + rh, lx, ly, radius);
        ctx.arcTo(lx, ly, lx + rw, ly, radius);
        ctx.closePath();
      }
    } else if (this.options.type === 'ellipse') {
      const cx = rx - layer.x + rw / 2;
      const cy = ry - layer.y + rh / 2;
      ctx.ellipse(cx, cy, rw / 2, rh / 2, 0, 0, Math.PI * 2);
    } else if (this.options.type === 'line') {
      ctx.moveTo(x - layer.x, y - layer.y);
      ctx.lineTo(x + width - layer.x, y + height - layer.y);
    } else if (this.options.type === 'custom') {
      const shape = getCustomShape(this.options.customShapeId);
      shape.draw(ctx, rx - layer.x, ry - layer.y, rw, rh);
    }

    if (this.options.fillColor && this.options.fillColor !== 'transparent' && this.options.type !== 'line') {
      ctx.fill();
    }
    if (this.options.strokeWidth > 0 && this.options.strokeColor && this.options.strokeColor !== 'transparent') {
      ctx.stroke();
    }

    ctx.restore();
  }
}
