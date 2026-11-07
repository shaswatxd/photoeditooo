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
  private pressure: number = 1;

  constructor(options?: Partial<EraserOptions>) {
    super();
    this.options = {
      size: options?.size ?? 20,
      opacity: options?.opacity ?? 1.0,
      hardness: options?.hardness ?? 1.0,
    };
  }

  private getTarget(layer: Layer): { ctx: CanvasRenderingContext2D; isMask: boolean } {
    layer.invalidateRenderCache();
    if (layer.editingTarget === 'mask' && layer.maskCtx) {
      return { ctx: layer.maskCtx, isMask: true };
    }
    return { ctx: layer.ctx, isMask: false };
  }
  public onPointerDown(x: number, y: number, layer: Layer, pressure?: number): void {
    if (layer.locked) return;
    this.isErasing = true;
    this.lastX = x;
    this.lastY = y;
    if (pressure !== undefined) this.pressure = Math.max(0, Math.min(1, pressure));

    this.erasePoint(x, y, layer);
  }

  public onPointerMove(x: number, y: number, layer: Layer, pressure?: number): void {
    if (!this.isErasing || layer.locked) return;
    if (pressure !== undefined) this.pressure = Math.max(0, Math.min(1, pressure));

    // A light stylus press erases a narrower band: stamp dabs so the width can
    // taper instead of one constant-width line.
    if (this.pressure < 0.999) {
      const dist = Math.hypot(x - this.lastX, y - this.lastY);
      const step = Math.max(0.5, (this.getEffectiveSize() / 2) * 0.25);
      const numSteps = Math.max(1, Math.ceil(dist / step));
      for (let s = 1; s <= numSteps; s++) {
        const t = s / numSteps;
        this.erasePoint(this.lastX + (x - this.lastX) * t, this.lastY + (y - this.lastY) * t, layer);
      }
      this.lastX = x;
      this.lastY = y;
      return;
    }

    const { ctx, isMask } = this.getTarget(layer);
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    if (isMask) {
      // In Photoshop, erasing on a mask reveals the layer (paints opaque white)
      ctx.globalCompositeOperation = 'source-over';
      ctx.strokeStyle = '#ffffff';
    } else {
      ctx.globalCompositeOperation = 'destination-out';
    }
    ctx.globalAlpha = this.options.opacity;
    ctx.lineWidth = this.getEffectiveSize();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.beginPath();
    ctx.moveTo(this.lastX - layer.x, this.lastY - layer.y);
    ctx.lineTo(x - layer.x, y - layer.y);
    ctx.stroke();

    ctx.restore();

    layer.markSegment(
      this.lastX - layer.x,
      this.lastY - layer.y,
      x - layer.x,
      y - layer.y,
      this.getEffectiveSize() + 2,
      isMask ? 'mask' : 'layer'
    );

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
    this.pressure = 1;
  }

  /** Diameter actually erased at the current pressure. */
  public getEffectiveSize(): number {
    return Math.max(1, this.options.size * (0.15 + 0.85 * this.pressure));
  }

  private erasePoint(x: number, y: number, layer: Layer): void {
    const { ctx, isMask } = this.getTarget(layer);
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    if (isMask) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = '#ffffff';
    } else {
      ctx.globalCompositeOperation = 'destination-out';
    }
    ctx.globalAlpha = this.options.opacity;

    ctx.beginPath();
    ctx.arc(x - layer.x, y - layer.y, this.getEffectiveSize() / 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    layer.markStamp(
      x - layer.x,
      y - layer.y,
      this.getEffectiveSize() / 2 + 1,
      isMask ? 'mask' : 'layer'
    );
  }
}
