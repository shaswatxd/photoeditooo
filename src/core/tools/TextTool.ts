import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';

export interface TextOptions {
  fontSize: number;
  fontFamily: string;
  color: string;
  bold: boolean;
  italic: boolean;
  align: CanvasTextAlign;
}

export class TextTool extends BaseTool {
  public readonly name = 'text';
  public options: TextOptions;

  constructor(options?: Partial<TextOptions>) {
    super();
    this.options = {
      fontSize: options?.fontSize ?? 32,
      fontFamily: options?.fontFamily ?? 'sans-serif',
      color: options?.color ?? '#ffffff',
      bold: options?.bold ?? false,
      italic: options?.italic ?? false,
      align: options?.align ?? 'left',
    };
  }

  public onPointerDown(_x: number, _y: number, _layer: Layer): void {}
  public onPointerMove(_x: number, _y: number, _layer: Layer): void {}
  public onPointerUp(_layer: Layer): void {}

  public renderText(text: string, x: number, y: number, layer: Layer): void {
    if (layer.locked) return;

    const ctx = layer.ctx;
    layer.invalidateRenderCache();
    ctx.save();
    if (this.selectionMask?.hasSelection()) {
      this.selectionMask.applyClip(ctx, layer.x, layer.y);
    }

    const fontStyle = `${this.options.italic ? 'italic ' : ''}${this.options.bold ? 'bold ' : ''}${this.options.fontSize}px ${this.options.fontFamily}`;
    ctx.font = fontStyle;
    ctx.fillStyle = this.options.color;
    ctx.textAlign = this.options.align;
    ctx.textBaseline = 'alphabetic';

    ctx.fillText(text, x - layer.x, y - layer.y);
    ctx.restore();
  }
}
