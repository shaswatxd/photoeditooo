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
  private lastTargetX: number = 0;
  private lastTargetY: number = 0;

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
    this.lastTargetX = x;
    this.lastTargetY = y;

    this.clonePixels(x, y, layer);
  }

  public onPointerMove(x: number, y: number, layer: Layer): void {
    if (!this.isCloning || layer.locked || !this.hasSource()) return;

    const dist = Math.hypot(x - this.lastTargetX, y - this.lastTargetY);
    const step = Math.max(2, (this.options.size / 2) * 0.3);
    const numSteps = Math.ceil(dist / step);

    for (let s = 1; s <= numSteps; s++) {
      const t = s / numSteps;
      const curX = this.lastTargetX + (x - this.lastTargetX) * t;
      const curY = this.lastTargetY + (y - this.lastTargetY) * t;
      this.clonePixels(curX, curY, layer);
    }

    this.lastTargetX = x;
    this.lastTargetY = y;
  }

  public onPointerUp(_layer: Layer): void {
    this.isCloning = false;
  }

  public reset(): void {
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
    layer.invalidateRenderCache();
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

    let sx = srcLayerX - r;
    let sy = srcLayerY - r;
    let sw = this.options.size;
    let sh = this.options.size;
    let dxPos = dstLayerX - r;
    let dyPos = dstLayerY - r;
    let dw = sw;
    let dh = sh;

    // Clamping to canvas bounds to prevent IndexSizeError
    if (sx < 0) {
      const trim = -sx;
      sx = 0;
      sw -= trim;
      dxPos += trim;
      dw -= trim;
    }
    if (sy < 0) {
      const trim = -sy;
      sy = 0;
      sh -= trim;
      dyPos += trim;
      dh -= trim;
    }
    if (sx + sw > layer.canvas.width) {
      const excess = sx + sw - layer.canvas.width;
      sw -= excess;
      dw -= excess;
    }
    if (sy + sh > layer.canvas.height) {
      const excess = sy + sh - layer.canvas.height;
      sh -= excess;
      dh -= excess;
    }

    if (sw > 0 && sh > 0 && dw > 0 && dh > 0) {
      try {
        ctx.drawImage(
          layer.canvas,
          sx,
          sy,
          sw,
          sh,
          dxPos,
          dyPos,
          dw,
          dh
        );
      } catch {
        // Ignore boundary errors
      }
    }

    ctx.restore();

    layer.markStamp(dstLayerX, dstLayerY, r + 1);
  }
}
