import { Layer } from '../Layer';
import { SelectionMask } from '../SelectionMask';

export abstract class BaseTool {
  public abstract readonly name: string;
  public selectionMask: SelectionMask | null = null;

  public setSelectionMask(mask: SelectionMask | null): void {
    this.selectionMask = mask;
  }

  public abstract onPointerDown(x: number, y: number, layer: Layer, pressure?: number): void;
  public abstract onPointerMove(x: number, y: number, layer: Layer, pressure?: number): void;
  public abstract onPointerUp(layer: Layer): void;
  public reset?(): void;
}
