import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { Guide } from '../../types/editor';

export interface SnapOptions {
  enabled: boolean;
  docWidth: number;
  docHeight: number;
  guides?: Guide[];
  threshold?: number;
}

export class TransformTool extends BaseTool {
  public readonly name = 'transform';
  public snapOptions?: SnapOptions;
  private isDragging: boolean = false;
  private startX: number = 0;
  private startY: number = 0;
  private layerStartX: number = 0;
  private layerStartY: number = 0;

  constructor(snapOptions?: SnapOptions) {
    super();
    this.snapOptions = snapOptions;
  }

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

    let newX = this.layerStartX + dx;
    let newY = this.layerStartY + dy;

    if (this.snapOptions?.enabled) {
      const threshold = this.snapOptions.threshold ?? 8;
      const w = layer.width;
      const h = layer.height;

      // X snap targets: canvas left (0), canvas center (docWidth / 2 - w / 2), canvas right (docWidth - w)
      const xTargets = [0, this.snapOptions.docWidth / 2 - w / 2, this.snapOptions.docWidth - w];
      if (this.snapOptions.guides) {
        for (const g of this.snapOptions.guides) {
          if (g.type === 'v') {
            xTargets.push(g.pos, g.pos - w / 2, g.pos - w);
          }
        }
      }

      let closestXDelta = Infinity;
      let snapX = newX;
      for (const target of xTargets) {
        const delta = Math.abs(newX - target);
        if (delta <= threshold && delta < Math.abs(closestXDelta)) {
          closestXDelta = newX - target;
          snapX = target;
        }
      }
      newX = snapX;

      // Y snap targets: canvas top (0), canvas center (docHeight / 2 - h / 2), canvas bottom (docHeight - h)
      const yTargets = [0, this.snapOptions.docHeight / 2 - h / 2, this.snapOptions.docHeight - h];
      if (this.snapOptions.guides) {
        for (const g of this.snapOptions.guides) {
          if (g.type === 'h') {
            yTargets.push(g.pos, g.pos - h / 2, g.pos - h);
          }
        }
      }

      let closestYDelta = Infinity;
      let snapY = newY;
      for (const target of yTargets) {
        const delta = Math.abs(newY - target);
        if (delta <= threshold && delta < Math.abs(closestYDelta)) {
          closestYDelta = newY - target;
          snapY = target;
        }
      }
      newY = snapY;
    }

    layer.setPosition(Math.round(newX), Math.round(newY));
  }

  public onPointerUp(_layer: Layer): void {
    this.isDragging = false;
  }
}
