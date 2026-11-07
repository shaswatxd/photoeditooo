import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';

export interface BrushOptions {
  size: number;
  color: string;
  opacity: number;
  hardness: number;
  /** Dab spacing as a fraction of the brush diameter. */
  spacing?: number;
  /** Scale the dab size with stylus pressure (default on). */
  pressureSize?: boolean;
  /** Scale opacity with stylus pressure (default on). */
  pressureOpacity?: boolean;
}

/**
 * Round brush with pressure and spacing.
 *
 * Pressure comes from `PointerEvent.pressure` and is only supplied for pen and
 * touch input: a mouse always reports 0.5 while a button is held, so passing it
 * through would halve every mouse stroke. With no pressure the brush behaves
 * exactly as before.
 */
export class BrushTool extends BaseTool {
  public readonly name = 'brush';
  public options: BrushOptions;
  private isDrawing: boolean = false;
  private lastX: number = 0;
  private lastY: number = 0;
  private pressure: number = 1;

  constructor(options?: Partial<BrushOptions>) {
    super();
    this.options = {
      size: options?.size ?? 12,
      color: options?.color ?? '#000000',
      opacity: options?.opacity ?? 1.0,
      hardness: options?.hardness ?? 0.9,
      spacing: options?.spacing ?? 0.25,
      pressureSize: options?.pressureSize ?? true,
      pressureOpacity: options?.pressureOpacity ?? true,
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

  private getTarget(layer: Layer): { ctx: CanvasRenderingContext2D; color: string; target: 'layer' | 'mask' } {
    layer.invalidateRenderCache();
    if (layer.editingTarget === 'mask' && layer.maskCtx) {
      return {
        ctx: layer.maskCtx,
        color: this.toMaskGrayscale(this.options.color),
        target: 'mask',
      };
    }
    return {
      ctx: layer.ctx,
      color: this.options.color,
      target: 'layer',
    };
  }

  /** Current stylus pressure, clamped to 0…1. */
  public getPressure(): number {
    return this.pressure;
  }

  /** Diameter actually stamped at the current pressure. */
  public getEffectiveSize(): number {
    const scaled = this.options.pressureSize === false ? 1 : 0.15 + 0.85 * this.pressure;
    return Math.max(1, this.options.size * scaled);
  }

  private getEffectiveOpacity(): number {
    const base = Math.max(0, Math.min(1, this.options.opacity));
    if (this.options.pressureOpacity === false) return base;
    return Math.max(0, Math.min(1, base * (0.25 + 0.75 * this.pressure)));
  }

  private getSpacing(): number {
    const raw = this.options.spacing ?? 0.25;
    return Math.max(0.05, Math.min(1, raw));
  }

  public onPointerDown(x: number, y: number, layer: Layer, pressure?: number): void {
    if (layer.locked) return;
    this.isDrawing = true;
    this.lastX = x;
    this.lastY = y;
    if (pressure !== undefined) this.applyPressure(pressure);

    this.drawPoint(x, y, layer);
  }

  public onPointerMove(x: number, y: number, layer: Layer, pressure?: number): void {
    if (!this.isDrawing || layer.locked) return;
    if (pressure !== undefined) this.applyPressure(pressure);

    const hardness = Math.max(0.05, Math.min(1.0, this.options.hardness ?? 0.9));
    const dist = Math.hypot(x - this.lastX, y - this.lastY);

    // A pressured or soft stroke is stamped dab by dab so the width can change
    // along the stroke; a mouse stroke on a hard brush keeps the cheap line path.
    const needsDabs = hardness < 0.95 || this.pressure < 0.999;

    if (needsDabs && dist > 0) {
      const radius = this.getEffectiveSize() / 2;
      const step = Math.max(0.5, radius * this.getSpacing());
      const numSteps = Math.max(1, Math.ceil(dist / step));
      for (let s = 1; s <= numSteps; s++) {
        const t = s / numSteps;
        this.drawPoint(
          this.lastX + (x - this.lastX) * t,
          this.lastY + (y - this.lastY) * t,
          layer
        );
      }
    } else {
      const { ctx, color, target } = this.getTarget(layer);
      ctx.save();
      if (this.selectionMask?.hasSelection()) {
        this.selectionMask.applyClip(ctx, layer.x, layer.y);
      }

      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = this.getEffectiveOpacity();
      ctx.strokeStyle = color;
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
        target
      );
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
    this.pressure = 1;
  }

  private applyPressure(pressure: number): void {
    const value = Number.isFinite(pressure) ? pressure : 1;
    this.pressure = Math.max(0, Math.min(1, value));
  }

  private drawPoint(x: number, y: number, layer: Layer): void {
    const { ctx, color, target } = this.getTarget(layer);
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = this.getEffectiveOpacity();

    const radius = this.getEffectiveSize() / 2;
    const hardness = Math.max(0.05, Math.min(1.0, this.options.hardness ?? 0.9));

    // Tell history what this dab touched, so the stroke is stored as a rect
    // instead of a full layer copy.
    layer.markStamp(x - layer.x, y - layer.y, radius + 1, target);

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
