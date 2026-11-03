import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';

export interface BrushOptions {
  size: number;
  color: string;
  opacity: number;
  hardness: number;
}

export class BrushTool extends BaseTool {
  public readonly name = 'brush';
  public options: BrushOptions;
  private isDrawing: boolean = false;
  private lastX: number = 0;
  private lastY: number = 0;

  constructor(options?: Partial<BrushOptions>) {
    super();
    this.options = {
      size: options?.size ?? 12,
      color: options?.color ?? '#000000',
      opacity: options?.opacity ?? 1.0,
      hardness: options?.hardness ?? 0.9,
    };
  }

  public onPointerDown(x: number, y: number, layer: Layer): void {
    if (layer.locked) return;
    this.isDrawing = true;
    this.lastX = x;
    this.lastY = y;

    this.drawPoint(x, y, layer);
  }

  public onPointerMove(x: number, y: number, layer: Layer): void {
    if (!this.isDrawing || layer.locked) return;

    const ctx = layer.ctx;
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = this.options.opacity;
    ctx.strokeStyle = this.options.color;
    ctx.lineWidth = this.options.size;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(this.lastX - layer.x, this.lastY - layer.y);
    ctx.lineTo(x - layer.x, y - layer.y);
    ctx.stroke();

    ctx.restore();

    this.lastX = x;
    this.lastY = y;
  }

  public onPointerUp(_layer: Layer): void {
    this.isDrawing = false;
  }

  private drawPoint(x: number, y: number, layer: Layer): void {
    const ctx = layer.ctx;
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = this.options.opacity;
    ctx.fillStyle = this.options.color;

    ctx.beginPath();
    ctx.arc(x - layer.x, y - layer.y, this.options.size / 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
