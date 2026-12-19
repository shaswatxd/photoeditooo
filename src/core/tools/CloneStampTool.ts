import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { createCanvas } from '../../utils/canvasHelper';

export interface CloneStampOptions {
  size: number;
  opacity: number;
  hardness: number; // 0 - 100 %
  aligned: boolean; // default true
  sample: 'current' | 'all'; // default 'current'
}

export class CloneStampTool extends BaseTool {
  public readonly name = 'clone-stamp';
  public options: CloneStampOptions;
  public sourceX: number | null = null;
  public sourceY: number | null = null;
  public sampleCanvas: HTMLCanvasElement | null = null;
  private isCloning: boolean = false;
  private anchorX: number = 0;
  private anchorY: number = 0;
  private lastTargetX: number = 0;
  private lastTargetY: number = 0;

  // Stored offset for aligned mode across separate strokes
  private alignedOffsetX: number | null = null;
  private alignedOffsetY: number | null = null;

  constructor(options?: Partial<CloneStampOptions>) {
    super();
    this.options = {
      size: options?.size ?? 24,
      opacity: options?.opacity ?? 1.0,
      hardness: options?.hardness ?? 80,
      aligned: options?.aligned ?? true,
      sample: options?.sample ?? 'current',
    };
  }

  public setSource(x: number, y: number): void {
    this.sourceX = x;
    this.sourceY = y;
    this.alignedOffsetX = null;
    this.alignedOffsetY = null;
  }

  public hasSource(): boolean {
    return this.sourceX !== null && this.sourceY !== null;
  }

  public onPointerDown(x: number, y: number, layer: Layer, _pressure?: number): void {
    if (layer.locked || !this.hasSource()) return;
    this.isCloning = true;

    if (this.options.aligned) {
      if (this.alignedOffsetX === null || this.alignedOffsetY === null) {
        this.alignedOffsetX = this.sourceX! - x;
        this.alignedOffsetY = this.sourceY! - y;
      }
      this.anchorX = x;
      this.anchorY = y;
    } else {
      this.anchorX = x;
      this.anchorY = y;
    }

    this.lastTargetX = x;
    this.lastTargetY = y;

    this.clonePixels(x, y, layer, this.sampleCanvas ?? undefined);
  }

  public onPointerMove(x: number, y: number, layer: Layer, _pressure?: number): void {
    if (!this.isCloning || layer.locked || !this.hasSource()) return;

    const dist = Math.hypot(x - this.lastTargetX, y - this.lastTargetY);
    const step = Math.max(2, (this.options.size / 2) * 0.25);
    const numSteps = Math.ceil(dist / step);

    for (let s = 1; s <= numSteps; s++) {
      const t = s / numSteps;
      const curX = this.lastTargetX + (x - this.lastTargetX) * t;
      const curY = this.lastTargetY + (y - this.lastTargetY) * t;
      this.clonePixels(curX, curY, layer, this.sampleCanvas ?? undefined);
    }

    this.lastTargetX = x;
    this.lastTargetY = y;
  }

  public onPointerUp(_layer: Layer): void {
    this.isCloning = false;
  }

  public override reset(): void {
    this.isCloning = false;
    this.alignedOffsetX = null;
    this.alignedOffsetY = null;
  }

  private clonePixels(targetX: number, targetY: number, layer: Layer, sampleCanvas?: HTMLCanvasElement): void {
    if (this.sourceX === null || this.sourceY === null) return;

    let srcDocX: number;
    let srcDocY: number;

    if (this.options.aligned && this.alignedOffsetX !== null && this.alignedOffsetY !== null) {
      srcDocX = targetX + this.alignedOffsetX;
      srcDocY = targetY + this.alignedOffsetY;
    } else {
      const dx = targetX - this.anchorX;
      const dy = targetY - this.anchorY;
      srcDocX = this.sourceX + dx;
      srcDocY = this.sourceY + dy;
    }

    // Source canvas can be full composite if sample is 'all'
    const sourceEl = (this.options.sample === 'all' && sampleCanvas) ? sampleCanvas : layer.canvas;
    const srcX = (this.options.sample === 'all') ? srcDocX : srcDocX - layer.x;
    const srcY = (this.options.sample === 'all') ? srcDocY : srcDocY - layer.y;

    const dstLayerX = targetX - layer.x;
    const dstLayerY = targetY - layer.y;

    const ctx = layer.ctx;
    layer.invalidateRegionEdit();
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    const r = this.options.size / 2;
    const hardness = Math.max(0, Math.min(1, (this.options.hardness ?? 100) / 100));

    let sx = srcX - r;
    let sy = srcY - r;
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
    if (sx + sw > sourceEl.width) {
      const excess = sx + sw - sourceEl.width;
      sw -= excess;
      dw -= excess;
    }
    if (sy + sh > sourceEl.height) {
      const excess = sy + sh - sourceEl.height;
      sh -= excess;
      dh -= excess;
    }

    if (sw > 0 && sh > 0 && dw > 0 && dh > 0) {
      try {
        if (hardness < 0.99 && r > 0.5) {
          // Soft feathered dab via radial alpha mask on a dab-sized scratch canvas.
          const diam = Math.max(1, Math.ceil(this.options.size));
          const dab = createCanvas(diam, diam);
          const dCtx = dab.getContext('2d');
          if (dCtx) {
            const localX = dxPos - (dstLayerX - r);
            const localY = dyPos - (dstLayerY - r);
            dCtx.drawImage(sourceEl, sx, sy, sw, sh, localX, localY, dw, dh);
            dCtx.globalCompositeOperation = 'destination-in';
            const inner = r * hardness;
            const grad = dCtx.createRadialGradient(r, r, inner, r, r, r);
            grad.addColorStop(0, 'rgba(0,0,0,1)');
            grad.addColorStop(1, 'rgba(0,0,0,0)');
            dCtx.fillStyle = grad;
            dCtx.fillRect(0, 0, diam, diam);
            ctx.globalAlpha = this.options.opacity;
            ctx.drawImage(dab, dstLayerX - r, dstLayerY - r);
          }
          dab.width = 0;
          dab.height = 0;
        } else {
          ctx.beginPath();
          ctx.arc(dstLayerX, dstLayerY, r, 0, Math.PI * 2);
          ctx.clip();
          ctx.globalAlpha = this.options.opacity;
          ctx.drawImage(sourceEl, sx, sy, sw, sh, dxPos, dyPos, dw, dh);
        }
      } catch {
        // Ignore boundary errors
      }
    }

    ctx.restore();
    layer.markStamp(dstLayerX, dstLayerY, r + 1);
  }
}
