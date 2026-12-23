import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { createCanvas } from '../../utils/canvasHelper';
import { StrokeBuffer } from './StrokeBuffer';
import { renderTexture, type TextureKind } from '../textures';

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
  /** Paper-like grain in the paint: valleys of the texture take less paint. */
  texture?: { kind: TextureKind; depth: number; scale: number } | null;
  /** Document dimensions for symmetry axes (falls back to layer dimensions). */
  docWidth?: number;
  docHeight?: number;
}

/**
 * A seamless tile (`size` × `size`) of the fine grain in a texture drawn at
 * twice that size: 0 (valley) … 1 (peak), mostly spread over the middle.
 *
 * Large soft blotches would wipe out whole stretches of a stroke, so each pixel
 * is compared with the blurred texture around it. The four quarters of the big
 * texture are then cross-faded so the tile repeats without a seam; the weights
 * keep the grain equally strong everywhere.
 */
export function brushGrain(data: Uint8ClampedArray, size: number, radius = 6): Float32Array {
  const big = size * 2;
  const gray = new Float32Array(big * big);
  for (let p = 0; p < gray.length; p++) gray[p] = data[p * 4];
  const box = (src: Float32Array, horizontal: boolean) => {
    const out = new Float32Array(src.length);
    const span = radius * 2 + 1;
    for (let a = 0; a < big; a++) {
      const at = (b: number) => {
        const w = Math.max(0, Math.min(big - 1, b));
        return horizontal ? src[a * big + w] : src[w * big + a];
      };
      let sum = 0;
      for (let b = -radius; b <= radius; b++) sum += at(b);
      for (let b = 0; b < big; b++) {
        out[horizontal ? a * big + b : b * big + a] = sum / span;
        sum += at(b + radius + 1) - at(b - radius);
      }
    }
    return out;
  };
  const blur = box(box(gray, true), false);
  const D = (x: number, y: number) => gray[y * big + x] - blur[y * big + x];

  const tile = new Float32Array(size * size);
  let sq = 0;
  for (let y = 0; y < size; y++) {
    const wy = (y + 0.5) / size;
    for (let x = 0; x < size; x++) {
      const wx = (x + 0.5) / size;
      const a = wx * wy, b = (1 - wx) * wy, c = wx * (1 - wy), d = (1 - wx) * (1 - wy);
      const v =
        (a * D(x, y) + b * D(x + size, y) + c * D(x, y + size) + d * D(x + size, y + size)) /
        Math.sqrt(a * a + b * b + c * c + d * d);
      tile[y * size + x] = v;
      sq += v * v;
    }
  }
  const spread = Math.sqrt(sq / tile.length) || 1;
  for (let p = 0; p < tile.length; p++) tile[p] = Math.max(0, Math.min(1, 0.5 + tile[p] / (4 * spread)));
  return tile;
}

/** `color` with alpha 0, for gradients that fade it out without darkening. */
export function clearOf(color: string): string {
  const c = color.trim();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})([0-9a-f]{2})?$/i.exec(c);
  if (hex) {
    const h = hex[1].length === 3 ? hex[1].replace(/./g, (d) => d + d) : hex[1];
    return `rgba(${parseInt(h.slice(0, 2), 16)}, ${parseInt(h.slice(2, 4), 16)}, ${parseInt(h.slice(4, 6), 16)}, 0)`;
  }
  const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i.exec(c);
  if (rgb) return `rgba(${rgb[1]}, ${rgb[2]}, ${rgb[3]}, 0)`;
  return 'transparent';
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
  public readonly name: string = 'brush';
  public options: BrushOptions;
  private isDrawing: boolean = false;
  /** Set while a see-through stroke is drawn on its own first (see StrokeBuffer). */
  private buffer: StrokeBuffer | null = null;
  private spareBuffer: StrokeBuffer | null = null;
  private lastX: number = 0;
  private lastY: number = 0;
  /** The sample before (lastX, lastY): strokes curve through samples, not corner at them. */
  private prevX: number = 0;
  private prevY: number = 0;
  /** Distance walked since the last dab, so spacing stays even across segments. */
  private carry: number = 0;
  private scratch: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;
  private grain: { key: string; pattern: CanvasPattern } | null = null;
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
      texture: options?.texture ?? null,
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

  protected getTarget(layer: Layer): { ctx: CanvasRenderingContext2D; color: string; target: 'layer' | 'mask' } {
    layer.invalidateRegionEdit();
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

  /** How the paint lands on the layer or mask. */
  protected paintOperation(layer: Layer, target: 'layer' | 'mask'): GlobalCompositeOperation {
    return target === 'layer' && layer.lockTransparent ? 'source-atop' : 'source-over';
  }

  private strokeOpacity(): number {
    return Math.max(0, Math.min(1, this.options.opacity));
  }

  /** Starts a separate buffer when the stroke is see-through and the original pixels are at hand. */
  private beginBuffer(layer: Layer): void {
    this.buffer =
      this.strokeBase && this.strokeOpacity() < 1 ? StrokeBuffer.for(layer, this.spareBuffer) : null;
    if (this.buffer) this.spareBuffer = this.buffer;
  }

  private flushBuffer(layer: Layer): void {
    if (!this.buffer || !this.strokeBase) return;
    const { ctx, target } = this.getTarget(layer);
    this.buffer.flush(ctx, this.strokeBase, layer, this.strokeOpacity(), this.paintOperation(layer, target), this.selectionMask);
  }

  /**
   * Where dabs are drawn: the stroke's own buffer, or the layer itself with the
   * selection and transparency lock applied. Call between `save` and `restore`.
   */
  private prepare(ctx: CanvasRenderingContext2D, layer: Layer, target: 'layer' | 'mask'): void {
    if (this.buffer) return;
    if (this.selectionMask?.hasSelection()) this.selectionMask.applyClip(ctx, layer.x, layer.y);
    ctx.globalCompositeOperation = this.paintOperation(layer, target);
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
    // A buffered stroke gets its opacity once, as a whole; dabs carry flow and pressure.
    const base = (this.buffer ? 1 : this.strokeOpacity()) * this.getFlow();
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
    this.prevX = x;
    this.prevY = y;
    this.carry = 0;
    this.targetX = x;
    this.targetY = y;
    if (pressure !== undefined) this.applyPressure(pressure);
    this.beginBuffer(layer);

    const pts = this.getSymmetryPoints(x, y, layer);
    for (const pt of pts) {
      this.drawPoint(pt.x, pt.y, layer);
    }
    this.flushBuffer(layer);
  }

  public onPointerMove(x: number, y: number, layer: Layer, pressure?: number): void {
    if (!this.isDrawing || layer.locked) return;
    if (pressure !== undefined) this.applyPressure(pressure);

    this.targetX = x;
    this.targetY = y;
    // Never fully stall: even at 100% the brush closes 10% of the gap per event.
    const follow = 1 - 0.9 * Math.max(0, Math.min(1, this.options.smoothing ?? 0));
    this.strokeTo(this.lastX + (x - this.lastX) * follow, this.lastY + (y - this.lastY) * follow, layer);
    this.flushBuffer(layer);
  }

  private textured(): boolean {
    const t = this.options.texture;
    return !!t && t.depth > 0;
  }

  /**
   * Takes the stroke to (x, y). Samples are joined by curves (each from the
   * midpoint before a sample, bending through it, to the midpoint after), so a
   * fast curve stays round instead of turning into a polygon. The last half
   * segment is drawn by the next call or on release.
   */
  private strokeTo(x: number, y: number, layer: Layer): void {
    const mx0 = (this.prevX + this.lastX) / 2, my0 = (this.prevY + this.lastY) / 2;
    const mx1 = (this.lastX + x) / 2, my1 = (this.lastY + y) / 2;
    this.curve(mx0, my0, this.lastX, this.lastY, mx1, my1, layer);
    this.prevX = this.lastX;
    this.prevY = this.lastY;
    this.lastX = x;
    this.lastY = y;
  }

  /** Draws the quadratic curve (x0, y0) → (x1, y1) bending toward (cx, cy). */
  private curve(x0: number, y0: number, cx: number, cy: number, x1: number, y1: number, layer: Layer): void {
    const hardness = Math.max(0.05, Math.min(1.0, this.options.hardness ?? 0.9));
    const preset = this.options.preset ?? 'round';
    const length = (Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy) + Math.hypot(x1 - x0, y1 - y0)) / 2;
    if (length <= 0) return;

    // A pressured, soft, textured or preset stroke is stamped dab by dab; a mouse
    // stroke on a standard hard round brush keeps the fast line path.
    const needsDabs =
      hardness < 0.95 ||
      this.pressure < 0.999 ||
      this.getFlow() < 1 ||
      this.textured() ||
      (preset !== 'round' && preset !== 'airbrush');

    if (needsDabs) {
      const radius = this.getEffectiveSize() / 2;
      const step = Math.max(0.5, radius * this.getSpacing());
      // Walk the curve in short straight pieces, dropping a dab every `step`.
      const pieces = Math.max(1, Math.ceil(length / Math.max(0.5, step / 2)));
      let px = x0, py = y0;
      for (let i = 1; i <= pieces; i++) {
        const t = i / pieces, u = 1 - t;
        const qx = u * u * x0 + 2 * u * t * cx + t * t * x1;
        const qy = u * u * y0 + 2 * u * t * cy + t * t * y1;
        const seg = Math.hypot(qx - px, qy - py);
        let along = step - this.carry;
        while (along <= seg) {
          const f = seg > 0 ? along / seg : 1;
          for (const pt of this.getSymmetryPoints(px + (qx - px) * f, py + (qy - py) * f, layer)) {
            this.drawPoint(pt.x, pt.y, layer);
          }
          along += step;
        }
        this.carry = seg - (along - step);
        px = qx;
        py = qy;
      }
      return;
    }

    const from = this.getSymmetryPoints(x0, y0, layer);
    const ctrl = this.getSymmetryPoints(cx, cy, layer);
    const to = this.getSymmetryPoints(x1, y1, layer);
    const { ctx: layerCtx, color, target } = this.getTarget(layer);
    const ctx = this.buffer?.ctx ?? layerCtx;

    ctx.save();
    this.prepare(ctx, layer, target);
    ctx.globalAlpha = this.getEffectiveOpacity();
    ctx.strokeStyle = color;
    ctx.lineWidth = this.getEffectiveSize();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    for (let i = 0; i < to.length; i++) {
      const p0 = from[i] || from[0];
      const pc = ctrl[i] || ctrl[0];
      const p1 = to[i];
      ctx.beginPath();
      ctx.moveTo(p0.x - layer.x, p0.y - layer.y);
      if (typeof ctx.quadraticCurveTo === 'function') ctx.quadraticCurveTo(pc.x - layer.x, pc.y - layer.y, p1.x - layer.x, p1.y - layer.y);
      else ctx.lineTo(p1.x - layer.x, p1.y - layer.y);
      ctx.stroke();

      // The curve stays inside the triangle of its three points.
      const margin = this.getEffectiveSize() + 2;
      layer.markSegment(p0.x - layer.x, p0.y - layer.y, pc.x - layer.x, pc.y - layer.y, margin, target);
      layer.markSegment(pc.x - layer.x, pc.y - layer.y, p1.x - layer.x, p1.y - layer.y, margin, target);
      for (const p of [p0, pc, p1]) this.buffer?.mark(p.x - layer.x, p.y - layer.y, margin / 2);
    }

    ctx.restore();
  }

  public onPointerUp(layer: Layer): void {
    if (this.isDrawing && !layer.locked) {
      // Finish a smoothed stroke where the pointer was lifted…
      if (this.targetX !== this.lastX || this.targetY !== this.lastY) this.strokeTo(this.targetX, this.targetY, layer);
      // …and draw the last half segment, which waits for a next sample while drawing.
      const mx = (this.prevX + this.lastX) / 2, my = (this.prevY + this.lastY) / 2;
      this.curve(mx, my, this.lastX, this.lastY, this.lastX, this.lastY, layer);
      this.flushBuffer(layer);
    }
    this.endBuffer();
    this.isDrawing = false;
    this.pressure = 1;
  }

  private endBuffer(): void {
    this.buffer?.clear();
    this.buffer = null;
    this.strokeBase = null;
  }

  public override reset(): void {
    this.endBuffer();
    this.isDrawing = false;
    this.lastX = 0;
    this.lastY = 0;
    this.prevX = 0;
    this.prevY = 0;
    this.targetX = 0;
    this.targetY = 0;
    this.carry = 0;
    this.pressure = 1;
    this.scratch = null;
    this.tinted = null;
    this.grain = null;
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

  /**
   * The brush texture as a repeating pattern whose alpha is how much paint a
   * spot loses: dark valleys of the texture lose the most. Cached per setting.
   */
  private grainPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
    const t = this.options.texture;
    if (!t || typeof ctx.createPattern !== 'function') return null;
    const key = `${t.kind}|${t.depth}|${t.scale}`;
    if (this.grain?.key === key) return this.grain.pattern;
    const size = 256;
    const tile = createCanvas(size, size);
    const tctx = tile.getContext('2d');
    if (!tctx) return null;
    const source = new Uint8ClampedArray(size * size * 16);
    renderTexture(source, size * 2, size * 2, { kind: t.kind, scale: t.scale, contrast: 1, seed: 7 });
    const grain = brushGrain(source, size);
    const img = tctx.createImageData(size, size);
    // Valleys are knocked out (almost) fully rather than partly: dabs overlap
    // several times, and partial gaps would fill back in. Depth sets how much of
    // the surface counts as valley; a soft band keeps the edges smooth.
    const depth = Math.max(0, Math.min(1, t.depth));
    const level = 1 - depth * 0.6;
    for (let p = 0; p < grain.length; p++) {
      const cut = Math.max(0, Math.min(1, (1 - grain[p] - level) / 0.12 + 0.5));
      img.data[p * 4] = img.data[p * 4 + 1] = img.data[p * 4 + 2] = 0;
      img.data[p * 4 + 3] = Math.round(255 * cut);
    }
    tctx.putImageData(img, 0, 0);
    const pattern = ctx.createPattern(tile, 'repeat');
    if (!pattern) return null;
    this.grain = { key, pattern };
    return pattern;
  }

  /** A reusable canvas big enough for one dab. */
  private scratchFor(size: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
    if (!this.scratch || this.scratch.canvas.width < size || this.scratch.canvas.height < size) {
      const canvas = createCanvas(size, size);
      const ctx = canvas.getContext('2d');
      if (!ctx) return null;
      this.scratch = { canvas, ctx };
    }
    return this.scratch;
  }

  private drawPoint(x: number, y: number, layer: Layer): void {
    const { ctx: layerCtx, color, target } = this.getTarget(layer);
    const ctx = this.buffer?.ctx ?? layerCtx;
    ctx.save();
    this.prepare(ctx, layer, target);
    const opacity = this.getEffectiveOpacity();

    const radius = this.getEffectiveSize() / 2;
    const preset = this.options.preset ?? 'round';
    const lx = x - layer.x;
    const ly = y - layer.y;

    // Tell history what this dab touched, so the stroke is stored as a rect
    // instead of a full layer copy.
    const dirtyMargin = preset === 'splatter' ? radius * 1.6 + 2 : radius + 1;
    layer.markStamp(lx, ly, dirtyMargin, target);
    this.buffer?.mark(lx, ly, dirtyMargin);

    // Textured: stamp the dab on a scratch canvas, knock the texture's valleys
    // out of it, then lay it on the layer. The texture is pinned to the document,
    // so overlapping dabs share one grain instead of smearing it.
    const half = Math.ceil(dirtyMargin) + 1;
    const scratch = this.textured() ? this.scratchFor(half * 2) : null;
    const pattern = scratch ? this.grainPattern(scratch.ctx) : null;
    if (scratch && pattern) {
      const sctx = scratch.ctx;
      const ox = Math.floor(x) - half, oy = Math.floor(y) - half;
      sctx.save();
      sctx.setTransform(1, 0, 0, 1, 0, 0);
      sctx.globalCompositeOperation = 'source-over';
      sctx.globalAlpha = 1;
      sctx.clearRect(0, 0, half * 2, half * 2);
      this.stamp(sctx, x - ox, y - oy, radius, color, 1);
      sctx.globalCompositeOperation = 'destination-out';
      sctx.globalAlpha = 1;
      sctx.translate(-ox, -oy);
      sctx.fillStyle = pattern;
      sctx.fillRect(ox, oy, half * 2, half * 2);
      sctx.restore();
      ctx.globalAlpha = opacity;
      ctx.drawImage(scratch.canvas, 0, 0, half * 2, half * 2, lx - (x - ox), ly - (y - oy), half * 2, half * 2);
    } else {
      this.stamp(ctx, lx, ly, radius, color, opacity);
    }

    ctx.restore();
  }

  /** Draws one dab of the current tip at (lx, ly) on `ctx`, at `opacity`. */
  private stamp(ctx: CanvasRenderingContext2D, lx: number, ly: number, radius: number, color: string, opacity: number): void {
    const hardness = Math.max(0.05, Math.min(1.0, this.options.hardness ?? 0.9));
    const preset = this.options.preset ?? 'round';
    ctx.globalAlpha = opacity;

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
        // Fade to this colour at zero alpha: 'transparent' is black at zero
        // alpha, and fading toward it darkens the soft edge into a ring.
        grad.addColorStop(1, clearOf(color));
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
      ctx.globalAlpha = opacity * 0.75;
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
  }
}
