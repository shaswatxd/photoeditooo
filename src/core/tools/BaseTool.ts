import { Layer } from '../Layer';
import { SelectionMask } from '../SelectionMask';

export abstract class BaseTool {
  public abstract readonly name: string;
  public selectionMask: SelectionMask | null = null;

  public setSelectionMask(mask: SelectionMask | null): void {
    this.selectionMask = mask;
  }

  /**
   * The layer's pixels from just before this stroke, lent by the canvas view. Tools
   * use it to keep a stroke at its set opacity and to copy from unpainted pixels.
   * It must match the buffer (layer or mask) the tool paints on.
   */
  protected strokeBase: HTMLCanvasElement | null = null;

  public setStrokeBase(base: HTMLCanvasElement | null): void {
    this.strokeBase = base;
  }

  public abstract onPointerDown(x: number, y: number, layer: Layer, pressure?: number): void;
  public abstract onPointerMove(x: number, y: number, layer: Layer, pressure?: number): void;
  public abstract onPointerUp(layer: Layer): void;
  public reset?(): void;
}
