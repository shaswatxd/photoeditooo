import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';

export interface CloneStampOptions {
  size: number;
  opacity: number;
}

export class CloneStampTool extends BaseTool {
  public readonly name = 'clone-stamp';
  public options: CloneStampOptions;
  public sourceX: number | null = null;
  public sourceY: number | null = null;
  private isCloning: boolean = false;
  private anchorX: number = 0;
  private anchorY: number = 0;

  constructor(options?: Partial<CloneStampOptions>) {
    super();
    this.options = {
      size: options?.size ?? 24,
      opacity: options?.opacity ?? 1.0,
    };
  }

  public setSource(x: number, y: number): void {
    this.sourceX = x;
    this.sourceY = y;
  }

  public hasSource(): boolean {
    return this.sourceX !== null && this.sourceY !== null;
  }

  public onPointerDown(x: number, y: number, layer: Layer): void {
    if (layer.locked || !this.hasSource()) return;
    this.isCloning = true;
    this.anchorX = x;
    this.anchorY = y;

    this.clonePixels(x, y, layer);
  }

  public onPointerMove(x: number, y: number, layer: Layer): void {
    if (!this.isCloning || layer.locked || !this.hasSource()) return;
    this.clonePixels(x, y, layer);
  }

  public onPointerUp(_layer: Layer): void {
    this.isCloning = false;
  }

  private clonePixels(targetX: number, targetY: number, layer: Layer): void {
    if (this.sourceX === null || this.sourceY === null) return;

    const dx = targetX - this.anchorX;
    const dy = targetY - this.anchorY;
    // Source coordinates in layer space
    const srcLayerX = this.sourceX + dx - layer.x;
    const srcLayerY = this.sourceY + dy - layer.y;
    const dstLayerX = targetX - layer.x;
    const dstLayerY = targetY - layer.y;

    const ctx = layer.ctx;
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    const r = this.options.size / 2;

    // Circular clip path for smooth circular brush footprint
    ctx.beginPath();
    ctx.arc(dstLayerX, dstLayerY, r, 0, Math.PI * 2);
    ctx.clip();

    ctx.globalAlpha = this.options.opacity;

    try {
      ctx.drawImage(
        layer.canvas,
        srcLayerX - r,
        srcLayerY - r,
        this.options.size,
        this.options.size,
        dstLayerX - r,
        dstLayerY - r,
        this.options.size,
        this.options.size
      );
    } catch {
      // Ignore boundary errors
    }

    ctx.restore();
  }
}
