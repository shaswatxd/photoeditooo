import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';

export interface EraserOptions {
  size: number;
  opacity: number;
  hardness: number;
}

export class EraserTool extends BaseTool {
  public readonly name = 'eraser';
  public options: EraserOptions;
  private isErasing: boolean = false;
  private lastX: number = 0;
  private lastY: number = 0;

  constructor(options?: Partial<EraserOptions>) {
    super();
    this.options = {
      size: options?.size ?? 20,
      opacity: options?.opacity ?? 1.0,
      hardness: options?.hardness ?? 1.0,
    };
  }

  public onPointerDown(x: number, y: number, layer: Layer): void {
    if (layer.locked) return;
    this.isErasing = true;
    this.lastX = x;
    this.lastY = y;

    this.erasePoint(x, y, layer);
  }

  public onPointerMove(x: number, y: number, layer: Layer): void {
    if (!this.isErasing || layer.locked) return;

    const ctx = layer.ctx;
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = this.options.opacity;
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
    this.isErasing = false;
  }

  public reset(): void {
    this.isErasing = false;
    this.lastX = 0;
    this.lastY = 0;
  }

  private erasePoint(x: number, y: number, layer: Layer): void {
    const ctx = layer.ctx;
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    ctx.globalCompositeOperation = 'destination-out';
    ctx.globalAlpha = this.options.opacity;

    ctx.beginPath();
    ctx.arc(x - layer.x, y - layer.y, this.options.size / 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
