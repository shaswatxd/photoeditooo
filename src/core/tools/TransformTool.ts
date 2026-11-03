import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';

export class TransformTool extends BaseTool {
  public readonly name = 'transform';
  private isDragging: boolean = false;
  private startX: number = 0;
  private startY: number = 0;
  private layerStartX: number = 0;
  private layerStartY: number = 0;

  public onPointerDown(x: number, y: number, layer: Layer): void {
    if (layer.locked) return;
    this.isDragging = true;
    this.startX = x;
    this.startY = y;
    this.layerStartX = layer.x;
    this.layerStartY = layer.y;
  }

  public onPointerMove(x: number, y: number, layer: Layer): void {
    if (!this.isDragging || layer.locked) return;
    const dx = x - this.startX;
    const dy = y - this.startY;
    layer.setPosition(this.layerStartX + dx, this.layerStartY + dy);
  }

  public onPointerUp(_layer: Layer): void {
    this.isDragging = false;
  }
}
