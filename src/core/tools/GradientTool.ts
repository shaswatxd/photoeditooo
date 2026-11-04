import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { BlendMode, Point } from '../../types/editor';

export interface GradientStop {
  offset: number;
  color: string;
}

export interface GradientOptions {
  type: 'linear' | 'radial';
  opacity: number;
  reverse: boolean;
  blendMode: BlendMode;
  stops?: GradientStop[];
}

export class GradientTool extends BaseTool {
  public readonly name = 'gradient';
  public options: GradientOptions;
  public startPoint: Point | null = null;
  public currentPoint: Point | null = null;

  constructor(options?: Partial<GradientOptions>) {
    super();
    this.options = {
      type: options?.type ?? 'linear',
      opacity: options?.opacity ?? 1.0,
      reverse: options?.reverse ?? false,
      blendMode: options?.blendMode ?? 'source-over',
      stops: options?.stops,
    };
  }

  public onPointerDown(x: number, y: number, _layer: Layer): void {
    this.startPoint = { x, y };
    this.currentPoint = { x, y };
  }

  public onPointerMove(x: number, y: number, _layer: Layer): void {
    if (this.startPoint) {
      this.currentPoint = { x, y };
    }
  }

  public onPointerUp(layer: Layer): void {
    if (layer.locked || !this.startPoint || !this.currentPoint) {
      this.reset();
      return;
    }

    this.render(this.startPoint, this.currentPoint, layer);
    this.reset();
  }

  public reset(): void {
    this.startPoint = null;
    this.currentPoint = null;
  }

  public render(start: Point, end: Point, layer: Layer, defaultStops?: GradientStop[]): void {
    if (layer.locked) return;

    // Convert doc coordinates to layer-local coordinates
    const localStartX = start.x - layer.x;
    const localStartY = start.y - layer.y;
    const localEndX = end.x - layer.x;
    const localEndY = end.y - layer.y;

    const ctx = layer.ctx;
    ctx.save();

    // Apply active selection clipping if present
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    ctx.globalAlpha = Math.max(0, Math.min(1, this.options.opacity));
    ctx.globalCompositeOperation = this.options.blendMode;

    let grad: CanvasGradient;
    if (this.options.type === 'radial') {
      const radius = Math.max(1, Math.hypot(localEndX - localStartX, localEndY - localStartY));
      grad = ctx.createRadialGradient(
        localStartX,
        localStartY,
        0,
        localStartX,
        localStartY,
        radius
      );
    } else {
      // Linear gradient
      // If start and end are identical, nudge end slightly to avoid degenerate gradient
      const ex = localEndX === localStartX && localEndY === localStartY ? localEndX + 1 : localEndX;
      grad = ctx.createLinearGradient(localStartX, localStartY, ex, localEndY);
    }

    const stops = this.options.stops && this.options.stops.length >= 2
      ? this.options.stops
      : (defaultStops && defaultStops.length >= 2
          ? defaultStops
          : [
              { offset: 0, color: '#000000' },
              { offset: 1, color: '#ffffff' },
            ]);

    for (const stop of stops) {
      const offset = this.options.reverse ? 1 - stop.offset : stop.offset;
      const clampedOffset = Math.max(0, Math.min(1, offset));
      grad.addColorStop(clampedOffset, stop.color);
    }

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, layer.width, layer.height);
    ctx.restore();
  }
}
