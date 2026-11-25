import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { Guide, SmartGuide } from '../../types/editor';

export type SmartGuideLine = SmartGuide;

export interface SnapOptions {
  enabled: boolean;
  docWidth: number;
  docHeight: number;
  guides?: Guide[];
  siblingLayers?: { x: number; y: number; width: number; height: number }[];
  threshold?: number;
}

export class TransformTool extends BaseTool {
  public readonly name = 'transform';
  public snapOptions?: SnapOptions;
  public activeGuides: SmartGuideLine[] = [];
  private isDragging: boolean = false;
  private startX: number = 0;
  private startY: number = 0;
  private layerStartX: number = 0;
  private layerStartY: number = 0;
  private additionalLayers: Layer[] = [];
  private extraLayerStarts: { layer: Layer; x: number; y: number }[] = [];

  constructor(snapOptions?: SnapOptions) {
    super();
    this.snapOptions = snapOptions;
  }

  public setAdditionalLayers(layers: Layer[]): void {
    this.additionalLayers = layers;
  }

  public onPointerDown(x: number, y: number, layer: Layer): void {
    if (layer.locked) return;
    this.isDragging = true;
    this.startX = x;
    this.startY = y;
    this.layerStartX = layer.x;
    this.layerStartY = layer.y;
    this.extraLayerStarts = this.additionalLayers
      .filter((l) => l.id !== layer.id && !l.locked && !l.lockPosition)
      .map((l) => ({ layer: l, x: l.x, y: l.y }));
    this.activeGuides = [];
  }

  public onPointerMove(x: number, y: number, layer: Layer): void {
    if (!this.isDragging || layer.locked) return;
    const dx = x - this.startX;
    const dy = y - this.startY;

    let newX = this.layerStartX + dx;
    let newY = this.layerStartY + dy;
    const currentActiveGuides: SmartGuideLine[] = [];

    if (this.snapOptions?.enabled) {
      const threshold = this.snapOptions.threshold ?? 8;
      const w = layer.width;
      const h = layer.height;

      // 1. Gather all candidate X target lines
      const xTargetLines: number[] = [
        0,
        this.snapOptions.docWidth / 2,
        this.snapOptions.docWidth,
      ];

      if (this.snapOptions.guides) {
        for (const g of this.snapOptions.guides) {
          if (g.type === 'v') {
            xTargetLines.push(g.pos);
          }
        }
      }

      if (this.snapOptions.siblingLayers) {
        for (const s of this.snapOptions.siblingLayers) {
          xTargetLines.push(s.x, s.x + s.width / 2, s.x + s.width);
        }
      }

      // Find closest X snap
      let bestXDelta = Infinity;
      let snapX = newX;
      let snappedXGuide: number | null = null;

      for (const target of xTargetLines) {
        // Test left edge
        const dLeft = Math.abs(newX - target);
        if (dLeft <= threshold && dLeft < Math.abs(bestXDelta)) {
          bestXDelta = newX - target;
          snapX = target;
          snappedXGuide = target;
        }

        // Test center
        const dCenter = Math.abs(newX + w / 2 - target);
        if (dCenter <= threshold && dCenter < Math.abs(bestXDelta)) {
          bestXDelta = newX + w / 2 - target;
          snapX = target - w / 2;
          snappedXGuide = target;
        }

        // Test right edge
        const dRight = Math.abs(newX + w - target);
        if (dRight <= threshold && dRight < Math.abs(bestXDelta)) {
          bestXDelta = newX + w - target;
          snapX = target - w;
          snappedXGuide = target;
        }
      }

      if (snappedXGuide !== null) {
        newX = snapX;
      }

      // 2. Gather all candidate Y target lines
      const yTargetLines: number[] = [
        0,
        this.snapOptions.docHeight / 2,
        this.snapOptions.docHeight,
      ];

      if (this.snapOptions.guides) {
        for (const g of this.snapOptions.guides) {
          if (g.type === 'h') {
            yTargetLines.push(g.pos);
          }
        }
      }

      if (this.snapOptions.siblingLayers) {
        for (const s of this.snapOptions.siblingLayers) {
          yTargetLines.push(s.y, s.y + s.height / 2, s.y + s.height);
        }
      }

      // Find closest Y snap
      let bestYDelta = Infinity;
      let snapY = newY;
      let snappedYGuide: number | null = null;

      for (const target of yTargetLines) {
        // Test top edge
        const dTop = Math.abs(newY - target);
        if (dTop <= threshold && dTop < Math.abs(bestYDelta)) {
          bestYDelta = newY - target;
          snapY = target;
          snappedYGuide = target;
        }

        // Test center
        const dCenter = Math.abs(newY + h / 2 - target);
        if (dCenter <= threshold && dCenter < Math.abs(bestYDelta)) {
          bestYDelta = newY + h / 2 - target;
          snapY = target - h / 2;
          snappedYGuide = target;
        }

        // Test bottom edge
        const dBottom = Math.abs(newY + h - target);
        if (dBottom <= threshold && dBottom < Math.abs(bestYDelta)) {
          bestYDelta = newY + h - target;
          snapY = target - h;
          snappedYGuide = target;
        }
      }

      if (snappedYGuide !== null) {
        newY = snapY;
      }

      const finalX = Math.round(newX);
      const finalY = Math.round(newY);
      const midY = Math.round(finalY + h / 2);

      if (snappedXGuide !== null) {
        currentActiveGuides.push({
          type: 'v',
          pos: Math.round(snappedXGuide),
          measureFrom: finalY > 0 ? 0 : undefined,
          measureTo: finalY > 0 ? finalY : undefined,
          measureLabel: finalY > 4 ? `${finalY} px` : undefined,
        });
      }

      if (snappedYGuide !== null) {
        currentActiveGuides.push({
          type: 'h',
          pos: Math.round(snappedYGuide),
          measureFrom: finalX > 0 ? 0 : undefined,
          measureTo: finalX > 0 ? finalX : undefined,
          measureLabel: finalX > 4 ? `${finalX} px` : undefined,
        });
      }

      // Also emit live gap distance to nearest sibling layer if aligned on one axis
      if (this.snapOptions.siblingLayers) {
        for (const s of this.snapOptions.siblingLayers) {
          const vOverlap = finalY < s.y + s.height && finalY + h > s.y;
          if (vOverlap) {
            if (finalX > s.x + s.width && finalX - (s.x + s.width) <= 300) {
              const gap = Math.round(finalX - (s.x + s.width));
              currentActiveGuides.push({
                type: 'h',
                pos: midY,
                measureFrom: Math.round(s.x + s.width),
                measureTo: finalX,
                measureLabel: `${gap} px`,
              });
              break;
            } else if (s.x > finalX + w && s.x - (finalX + w) <= 300) {
              const gap = Math.round(s.x - (finalX + w));
              currentActiveGuides.push({
                type: 'h',
                pos: midY,
                measureFrom: Math.round(finalX + w),
                measureTo: Math.round(s.x),
                measureLabel: `${gap} px`,
              });
              break;
            }
          }
        }
      }
    }

    this.activeGuides = currentActiveGuides;
    const roundedX = Math.round(newX);
    const roundedY = Math.round(newY);
    const deltaX = roundedX - this.layerStartX;
    const deltaY = roundedY - this.layerStartY;
    layer.setPosition(roundedX, roundedY);
    for (const extra of this.extraLayerStarts) {
      extra.layer.setPosition(extra.x + deltaX, extra.y + deltaY);
    }
  }

  public onPointerUp(_layer: Layer): void {
    this.isDragging = false;
    this.additionalLayers = [];
    this.extraLayerStarts = [];
    this.activeGuides = [];
  }

  public override reset(): void {
    this.isDragging = false;
    this.additionalLayers = [];
    this.extraLayerStarts = [];
    this.activeGuides = [];
  }
}
