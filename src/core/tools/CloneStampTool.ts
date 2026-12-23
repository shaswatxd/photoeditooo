import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { createCanvas } from '../../utils/canvasHelper';
import { StrokeBuffer } from './StrokeBuffer';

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
  /** True while the stroke that set the aligned offset is still being drawn. */
  private offsetIsNew: boolean = false;
  private buffer: StrokeBuffer | null = null;
  private spareBuffer: StrokeBuffer | null = null;
  private dab: HTMLCanvasElement | null = null;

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
        this.alignedOffsetX = Math.round(this.sourceX! - x);
        this.alignedOffsetY = Math.round(this.sourceY! - y);
        this.offsetIsNew = true;
      }
    }
    this.anchorX = x;
    this.anchorY = y;

    this.lastTargetX = x;
    this.lastTargetY = y;

    this.buffer = this.strokeBase && this.options.opacity < 1 ? StrokeBuffer.for(layer, this.spareBuffer) : null;
    if (this.buffer) this.spareBuffer = this.buffer;
    this.clonePixels(x, y, layer);
    this.flushBuffer(layer);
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
      this.clonePixels(curX, curY, layer);
    }
    this.flushBuffer(layer);

    this.lastTargetX = x;
    this.lastTargetY = y;
  }

  public onPointerUp(_layer: Layer): void {
    this.endStroke();
  }

  private endStroke(): void {
    this.isCloning = false;
    this.offsetIsNew = false;
    this.buffer?.clear();
    this.buffer = null;
    this.strokeBase = null;
  }

  public override reset(): void {
    // A cancelled stroke (a pinch, for example) only takes back an offset it set itself.
    if (this.offsetIsNew) {
      this.alignedOffsetX = null;
      this.alignedOffsetY = null;
    }
    this.endStroke();
  }

  /** Whole-pixel distance from where the brush is to where it copies from, or null before the first stroke. */
  public getOffset(): { x: number; y: number } | null {
    if (this.options.aligned && this.alignedOffsetX !== null && this.alignedOffsetY !== null) {
      return { x: this.alignedOffsetX, y: this.alignedOffsetY };
    }
    if (!this.isCloning || this.sourceX === null || this.sourceY === null) return null;
    return { x: Math.round(this.sourceX - this.anchorX), y: Math.round(this.sourceY - this.anchorY) };
  }

  private flushBuffer(layer: Layer): void {
    if (!this.buffer || !this.strokeBase) return;
    layer.invalidateRegionEdit();
    this.buffer.flush(layer.ctx, this.strokeBase, layer, this.options.opacity, this.paintOperation(layer), this.selectionMask);
  }

  private paintOperation(layer: Layer): GlobalCompositeOperation {
    return layer.lockTransparent ? 'source-atop' : 'source-over';
  }

  /** The dab's alpha shape, at the pointer's exact sub-pixel position in the dab square. */
  private shapeDab(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, size: number): void {
    const hardness = Math.max(0, Math.min(1, (this.options.hardness ?? 100) / 100));
    ctx.globalCompositeOperation = 'destination-in';
    if (hardness < 0.99 && r > 0.5) {
      const grad = ctx.createRadialGradient(cx, cy, r * hardness, cx, cy, r);
      grad.addColorStop(0, 'rgba(0,0,0,1)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);
    } else {
      ctx.fillStyle = '#000000';
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  private clonePixels(targetX: number, targetY: number, layer: Layer): void {
    const offset = this.getOffset();
    if (!offset) return;

    const fromAll = this.options.sample === 'all' && !!this.sampleCanvas;
    // Copy from the layer as it was before the stroke. Reading the live layer picks up
    // paint this stroke just laid down and repeats it in a trail.
    const source = fromAll ? this.sampleCanvas! : this.strokeBase ?? layer.canvas;
    const r = this.options.size / 2;
    const lx = targetX - layer.x;
    const ly = targetY - layer.y;
    // The dab square sits on whole pixels and moves by whole pixels, so copied
    // detail stays exactly as sharp as the source.
    const left = Math.floor(lx - r);
    const top = Math.floor(ly - r);
    const size = Math.ceil(r * 2) + 1;
    const sx = left + offset.x + (fromAll ? layer.x : 0);
    const sy = top + offset.y + (fromAll ? layer.y : 0);
    const x0 = Math.max(0, sx), y0 = Math.max(0, sy);
    const w = Math.min(source.width, sx + size) - x0;
    const h = Math.min(source.height, sy + size) - y0;
    if (w <= 0 || h <= 0) return;

    if (!this.dab || this.dab.width !== size) this.dab = createCanvas(size, size);
    const dab = this.dab.getContext('2d');
    if (!dab) return;
    dab.save();
    dab.globalCompositeOperation = 'source-over';
    dab.clearRect(0, 0, size, size);
    dab.drawImage(source, x0, y0, w, h, x0 - sx, y0 - sy, w, h);
    this.shapeDab(dab, lx - left, ly - top, r, size);
    dab.restore();

    layer.invalidateRegionEdit();
    const ctx = this.buffer?.ctx ?? layer.ctx;
    ctx.save();
    if (!this.buffer) {
      if (this.selectionMask?.hasSelection()) this.selectionMask.applyClip(ctx, layer.x, layer.y);
      ctx.globalCompositeOperation = this.paintOperation(layer);
      ctx.globalAlpha = this.options.opacity;
    }
    ctx.drawImage(this.dab, left, top);
    ctx.restore();
    this.buffer?.mark(lx, ly, r + 1);
    layer.markStamp(lx, ly, r + 1);
  }
}
