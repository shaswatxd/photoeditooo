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

  private toMaskGrayscale(color: string): string {
    if (!color) return '#000000';
    if (color.startsWith('#')) {
      const hex = color.slice(1);
      let r = 0, g = 0, b = 0;
      if (hex.length === 3) {
        r = parseInt(hex[0] + hex[0], 16) || 0;
        g = parseInt(hex[1] + hex[1], 16) || 0;
        b = parseInt(hex[2] + hex[2], 16) || 0;
      } else if (hex.length >= 6) {
        r = parseInt(hex.substring(0, 2), 16) || 0;
        g = parseInt(hex.substring(2, 4), 16) || 0;
        b = parseInt(hex.substring(4, 6), 16) || 0;
      }
      const gray = Math.round(r * 0.299 + g * 0.587 + b * 0.114);
      return `rgb(${gray}, ${gray}, ${gray})`;
    }
    return color;
  }

  private getTarget(layer: Layer): { ctx: CanvasRenderingContext2D; color: string } {
    layer.invalidateRenderCache();
    if (layer.editingTarget === 'mask' && layer.maskCtx) {
      return {
        ctx: layer.maskCtx,
        color: this.toMaskGrayscale(this.options.color),
      };
    }
    return {
      ctx: layer.ctx,
      color: this.options.color,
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

    const hardness = Math.max(0.05, Math.min(1.0, this.options.hardness ?? 0.9));
    const dist = Math.hypot(x - this.lastX, y - this.lastY);

    if (hardness < 0.95 && dist > 1) {
      const radius = Math.max(1, this.options.size / 2);
      const step = Math.max(1, radius * 0.25);
      const numSteps = Math.ceil(dist / step);
      for (let s = 1; s <= numSteps; s++) {
        const t = s / numSteps;
        const curX = this.lastX + (x - this.lastX) * t;
        const curY = this.lastY + (y - this.lastY) * t;
        this.drawPoint(curX, curY, layer);
      }
    } else {
      const { ctx, color } = this.getTarget(layer);
      ctx.save();
      if (this.selectionMask?.hasSelection()) {
        this.selectionMask.applyClip(ctx, layer.x, layer.y);
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = Math.max(0, Math.min(1, this.options.opacity));
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1, this.options.size);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      ctx.beginPath();
      ctx.moveTo(this.lastX - layer.x, this.lastY - layer.y);
      ctx.lineTo(x - layer.x, y - layer.y);
      ctx.stroke();

      ctx.restore();
    }

    this.lastX = x;
    this.lastY = y;
  }

  public onPointerUp(_layer: Layer): void {
    this.isDrawing = false;
  }

  public reset(): void {
    this.isDrawing = false;
    this.lastX = 0;
    this.lastY = 0;
  }

  private drawPoint(x: number, y: number, layer: Layer): void {
    const { ctx, color } = this.getTarget(layer);
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = Math.max(0, Math.min(1, this.options.opacity));

    const radius = Math.max(1, this.options.size / 2);
    const hardness = Math.max(0.05, Math.min(1.0, this.options.hardness ?? 0.9));

    if (hardness < 0.95 && typeof ctx.createRadialGradient === 'function') {
      try {
        const grad = ctx.createRadialGradient(
          x - layer.x,
          y - layer.y,
          radius * hardness,
          x - layer.x,
          y - layer.y,
          radius
        );
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'transparent');
        ctx.fillStyle = grad;
      } catch {
        ctx.fillStyle = color;
      }
    } else {
      ctx.fillStyle = color;
    }

    ctx.beginPath();
    ctx.arc(x - layer.x, y - layer.y, radius, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}
