import { BlendMode, LayerStyles } from '../types/editor';
import { createCanvas, clampDimensions } from '../utils/canvasHelper';

export interface LayerOptions {
  id?: string;
  name: string;
  width: number;
  height: number;
  visible?: boolean;
  locked?: boolean;
  lockTransparent?: boolean;
  lockPixels?: boolean;
  lockPosition?: boolean;
  opacity?: number;
  blendMode?: BlendMode;
  x?: number;
  y?: number;
  styles?: LayerStyles;
  fillOpacity?: number;
}

export class Layer {
  public readonly id: string;
  public name: string;
  public width: number;
  public height: number;
  public visible: boolean;
  public locked: boolean;
  public lockTransparent: boolean;
  public lockPixels: boolean;
  public lockPosition: boolean;
  public opacity: number;
  public fillOpacity: number;
  public blendMode: BlendMode;
  public x: number;
  public y: number;
  public styles: LayerStyles;
  public canvas: HTMLCanvasElement;
  public ctx: CanvasRenderingContext2D;

  constructor(options: LayerOptions) {
    this.id = options.id || 'layer_' + Math.random().toString(36).substring(2, 9);
    this.name = options.name;
    const clamped = clampDimensions(options.width, options.height);
    this.width = clamped.width;
    this.height = clamped.height;
    this.visible = options.visible ?? true;
    this.locked = options.locked ?? false;
    this.lockTransparent = options.lockTransparent ?? false;
    this.lockPixels = options.lockPixels ?? false;
    this.lockPosition = options.lockPosition ?? false;
    this.opacity = Math.max(0, Math.min(1, options.opacity ?? 1.0));
    this.fillOpacity = Math.max(0, Math.min(1, options.fillOpacity ?? 1.0));
    this.blendMode = options.blendMode ?? 'source-over';
    this.x = options.x ?? 0;
    this.y = options.y ?? 0;
    this.styles = options.styles ? JSON.parse(JSON.stringify(options.styles)) : {};

    this.canvas = createCanvas(this.width, this.height);
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Failed to acquire 2D context for layer: ' + this.name);
    }
    this.ctx = ctx;
  }

  public setVisible(visible: boolean): void {
    this.visible = visible;
  }

  public setOpacity(opacity: number): void {
    this.opacity = Math.max(0, Math.min(1, opacity));
  }

  public setFillOpacity(fill: number): void {
    this.fillOpacity = Math.max(0, Math.min(1, fill));
  }

  public setBlendMode(blendMode: BlendMode): void {
    this.blendMode = blendMode;
  }

  public setLocked(locked: boolean): void {
    this.locked = locked;
  }

  public setLockTransparent(lock: boolean): void {
    this.lockTransparent = lock;
  }

  public setLockPixels(lock: boolean): void {
    this.lockPixels = lock;
  }

  public setLockPosition(lock: boolean): void {
    this.lockPosition = lock;
  }

  public setPosition(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }

  public resize(newWidth: number, newHeight: number): void {
    const clamped = clampDimensions(newWidth, newHeight);
    if (clamped.width === this.width && clamped.height === this.height) return;

    const oldCanvas = this.canvas;
    const newCanvas = createCanvas(clamped.width, clamped.height);
    const newCtx = newCanvas.getContext('2d');

    if (newCtx) {
      newCtx.drawImage(oldCanvas, 0, 0);
      this.canvas = newCanvas;
      this.ctx = newCtx;
      this.width = clamped.width;
      this.height = clamped.height;
    }
  }

  public clear(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  public clone(newName?: string, id?: string): Layer {
    const clone = new Layer({
      id: id || undefined,
      name: newName || `${this.name} copy`,
      width: this.width,
      height: this.height,
      visible: this.visible,
      locked: this.locked,
      lockTransparent: this.lockTransparent,
      lockPixels: this.lockPixels,
      lockPosition: this.lockPosition,
      opacity: this.opacity,
      fillOpacity: this.fillOpacity,
      blendMode: this.blendMode,
      x: this.x,
      y: this.y,
      styles: this.styles,
    });

    clone.ctx.drawImage(this.canvas, 0, 0);
    return clone;
  }
}
