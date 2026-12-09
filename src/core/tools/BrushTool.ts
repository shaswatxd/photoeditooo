import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { createCanvas } from '../../utils/canvasHelper';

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
  /** Paint laid down by each dab, 0…1 (default 1). */
  flow?: number;
  /** Stroke stabilisation, 0 (follow the pointer exactly) … 1 (heaviest lag). */
  smoothing?: number;
  /** Symmetry painting mode around canvas center. */
  symmetry?: 'off' | 'vertical' | 'horizontal' | 'quad' | 'radial-6';
  /** Brush tip preset. */
  preset?: 'round' | 'airbrush' | 'calligraphy' | 'chalk' | 'splatter' | 'custom';
  /** Alpha shape stamped by the 'custom' preset. */
  tip?: HTMLCanvasElement | null;
  /** Document dimensions for symmetry axes (falls back to layer dimensions). */
  docWidth?: number;
  docHeight?: number;
}

/**
 * Round & preset brush with pressure, spacing, and multi-axis symmetry.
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
  private tinted: { tip: HTMLCanvasElement; color: string; canvas: HTMLCanvasElement } | null = null;
  /** Latest raw pointer position; a smoothed stroke trails behind it. */
  private targetX: number = 0;
  private targetY: number = 0;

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
      symmetry: options?.symmetry ?? 'off',
      preset: options?.preset ?? 'round',
      tip: options?.tip,
      docWidth: options?.docWidth,
      docHeight: options?.docHeight,
      flow: options?.flow ?? 1,
      smoothing: options?.smoothing ?? 0,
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

  private getFlow(): number {
    return Math.max(0.01, Math.min(1, this.options.flow ?? 1));
  }

  private getEffectiveOpacity(): number {
    const base = Math.max(0, Math.min(1, this.options.opacity)) * this.getFlow();
    if (this.options.pressureOpacity === false) return base;
    return Math.max(0, Math.min(1, base * (0.25 + 0.75 * this.pressure)));
  }

  private getSpacing(): number {
    const raw = this.options.spacing ?? 0.25;
    return Math.max(0.05, Math.min(1, raw));
  }

  private getSymmetryPoints(x: number, y: number, layer: Layer): { x: number; y: number }[] {
    const sym = this.options.symmetry ?? 'off';
    if (sym === 'off') return [{ x, y }];

    const cx = (this.options.docWidth ?? layer.width) / 2;
    const cy = (this.options.docHeight ?? layer.height) / 2;

    if (sym === 'vertical') {
      return [
        { x, y },
        { x: cx * 2 - x, y },
      ];
    }
    if (sym === 'horizontal') {
      return [
        { x, y },
        { x, y: cy * 2 - y },
      ];
    }
    if (sym === 'quad') {
      return [
        { x, y },
        { x: cx * 2 - x, y },
        { x, y: cy * 2 - y },
        { x: cx * 2 - x, y: cy * 2 - y },
      ];
    }
    if (sym === 'radial-6') {
      const pts: { x: number; y: number }[] = [];
      const dx = x - cx;
      const dy = y - cy;
      for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        const cos = Math.cos(angle);
        const sin = Math.sin(angle);
        pts.push({
          x: cx + dx * cos - dy * sin,
          y: cy + dx * sin + dy * cos,
        });
      }
      return pts;
    }
    return [{ x, y }];
  }

  public onPointerDown(x: number, y: number, layer: Layer, pressure?: number): void {
    if (layer.locked) return;
    this.isDrawing = true;
    this.lastX = x;
    this.lastY = y;
    this.targetX = x;
    this.targetY = y;
    if (pressure !== undefined) this.applyPressure(pressure);

    const pts = this.getSymmetryPoints(x, y, layer);
    for (const pt of pts) {
      this.drawPoint(pt.x, pt.y, layer);
    }
  }

  public onPointerMove(x: number, y: number, layer: Layer, pressure?: number): void {
    if (!this.isDrawing || layer.locked) return;
    if (pressure !== undefined) this.applyPressure(pressure);

    this.targetX = x;
    this.targetY = y;
    // Never fully stall: even at 100% the brush closes 10% of the gap per event.
    const follow = 1 - 0.9 * Math.max(0, Math.min(1, this.options.smoothing ?? 0));
    this.strokeTo(this.lastX + (x - this.lastX) * follow, this.lastY + (y - this.lastY) * follow, layer);
  }

  private strokeTo(x: number, y: number, layer: Layer): void {
    const hardness = Math.max(0.05, Math.min(1.0, this.options.hardness ?? 0.9));
    const dist = Math.hypot(x - this.lastX, y - this.lastY);
    const preset = this.options.preset ?? 'round';

    // A pressured, soft, or preset stroke is stamped dab by dab; a mouse stroke
    // on a standard hard round brush keeps the fast line path.
    const needsDabs =
      hardness < 0.95 ||
      this.pressure < 0.999 ||
      this.getFlow() < 1 ||
      (preset !== 'round' && preset !== 'airbrush');

    if (needsDabs && dist > 0) {
      const radius = this.getEffectiveSize() / 2;
      const step = Math.max(0.5, radius * this.getSpacing());
      const numSteps = Math.max(1, Math.ceil(dist / step));
      for (let s = 1; s <= numSteps; s++) {
        const t = s / numSteps;
        const ix = this.lastX + (x - this.lastX) * t;
        const iy = this.lastY + (y - this.lastY) * t;
        const pts = this.getSymmetryPoints(ix, iy, layer);
        for (const pt of pts) {
          this.drawPoint(pt.x, pt.y, layer);
        }
      }
    } else {
      const fromPts = this.getSymmetryPoints(this.lastX, this.lastY, layer);
      const toPts = this.getSymmetryPoints(x, y, layer);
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

      for (let i = 0; i < toPts.length; i++) {
        const p0 = fromPts[i] || fromPts[0];
        const p1 = toPts[i];
        ctx.beginPath();
        ctx.moveTo(p0.x - layer.x, p0.y - layer.y);
        ctx.lineTo(p1.x - layer.x, p1.y - layer.y);
        ctx.stroke();

        layer.markSegment(
          p0.x - layer.x,
          p0.y - layer.y,
          p1.x - layer.x,
          p1.y - layer.y,
          this.getEffectiveSize() + 2,
          target
        );
      }

      ctx.restore();
    }

    this.lastX = x;
    this.lastY = y;
  }

  public onPointerUp(layer: Layer): void {
    // Finish a smoothed stroke where the pointer was lifted.
    if (this.isDrawing && !layer.locked && (this.targetX !== this.lastX || this.targetY !== this.lastY)) {
      this.strokeTo(this.targetX, this.targetY, layer);
    }
    this.isDrawing = false;
  }

  public override reset(): void {
    this.isDrawing = false;
    this.lastX = 0;
    this.lastY = 0;
    this.pressure = 1;
  }

  private applyPressure(pressure: number): void {
    const value = Number.isFinite(pressure) ? pressure : 1;
    this.pressure = Math.max(0, Math.min(1, value));
  }

  /** The custom tip filled with the paint colour, reused between dabs. */
  private tintedTip(tip: HTMLCanvasElement, color: string): HTMLCanvasElement {
    if (this.tinted?.tip === tip && this.tinted.color === color) return this.tinted.canvas;
    const canvas = createCanvas(tip.width, tip.height);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(tip, 0, 0);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    this.tinted = { tip, color, canvas };
    return canvas;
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
    const preset = this.options.preset ?? 'round';
    const lx = x - layer.x;
    const ly = y - layer.y;

    // Tell history what this dab touched, so the stroke is stored as a rect
    // instead of a full layer copy.
    const dirtyMargin = preset === 'splatter' ? radius * 1.6 + 2 : radius + 1;
    layer.markStamp(lx, ly, dirtyMargin, target);

    if (hardness < 0.95 && typeof ctx.createRadialGradient === 'function' && preset !== 'calligraphy') {
      try {
        const grad = ctx.createRadialGradient(
          lx,
          ly,
          radius * hardness,
          lx,
          ly,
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

    const tip = preset === 'custom' ? this.options.tip : null;
    if (tip) {
      // The longer side of the tip spans the brush diameter.
      const scale = (radius * 2) / Math.max(tip.width, tip.height);
      const width = tip.width * scale;
      const height = tip.height * scale;
      ctx.drawImage(this.tintedTip(tip, color), lx - width / 2, ly - height / 2, width, height);
    } else if (preset === 'calligraphy' && typeof ctx.ellipse === 'function') {
      ctx.beginPath();
      ctx.ellipse(lx, ly, radius, Math.max(1, radius * 0.32), -Math.PI / 4, 0, Math.PI * 2);
      ctx.fill();
    } else if (preset === 'splatter') {
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(1, radius * 0.65), 0, Math.PI * 2);
      ctx.fill();
      // Deterministic-fast micro-droplets around the dab
      const seed = Math.abs(Math.sin(lx * 12.9898 + ly * 78.233) * 43758.5453);
      for (let i = 0; i < 3; i++) {
        const angle = ((seed * (i + 1)) % 1) * Math.PI * 2;
        const dist = radius * (0.55 + ((seed * (i + 3)) % 0.85));
        const dropR = Math.max(0.8, radius * (0.15 + ((seed * (i + 5)) % 0.2)));
        ctx.beginPath();
        ctx.arc(lx + Math.cos(angle) * dist, ly + Math.sin(angle) * dist, dropR, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (preset === 'chalk') {
      ctx.globalAlpha = this.getEffectiveOpacity() * 0.75;
      for (let i = 0; i < 3; i++) {
        const ox = ((i - 1) * radius) * 0.25;
        const oy = (((i * 2) % 3) - 1) * radius * 0.25;
        ctx.beginPath();
        ctx.arc(lx + ox, ly + oy, Math.max(1, radius * 0.75), 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.beginPath();
      ctx.arc(lx, ly, radius, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }
}
