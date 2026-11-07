import { BaseTool } from './BaseTool';
import { Point, ToolOptions } from '../../types/editor';
import { Layer } from '../Layer';
import { SelectionMask } from '../SelectionMask';

export class QuickSelectionTool extends BaseTool {
  public readonly name = 'quick-selection';
  public options: Partial<ToolOptions>;
  private isSelecting = false;
  private currentMaskBuffer: Uint8Array | null = null;
  private docW: number = 0;
  private docH: number = 0;

  constructor(options?: Partial<ToolOptions>) {
    super();
    this.options = options || {};
  }

  public onPointerDown(_x: number, _y: number, _layer: Layer): void {}
  public onPointerMove(_x: number, _y: number, _layer: Layer): void {}
  public onPointerUp(_layer: Layer): void {}

  public quickSelectDown(
    point: Point,
    activeLayer: Layer | undefined,
    options: ToolOptions,
    selectionMask?: SelectionMask,
    docWidth?: number,
    docHeight?: number
  ): void {
    if (!activeLayer || !selectionMask || !docWidth || !docHeight) return;

    this.isSelecting = true;
    this.docW = docWidth;
    this.docH = docHeight;

    const mode = options.selectionMode || 'add';
    if (mode === 'new' || !selectionMask.hasSelection()) {
      this.currentMaskBuffer = new Uint8Array(docWidth * docHeight);
    } else {
      this.currentMaskBuffer = new Uint8Array(selectionMask.getMaskData(docWidth, docHeight));
    }

    this.sampleAndExpand(point, activeLayer, options, selectionMask);
  }

  public quickSelectMove(
    point: Point,
    activeLayer: Layer | undefined,
    options: ToolOptions,
    selectionMask?: SelectionMask
  ): void {
    if (!this.isSelecting || !activeLayer || !selectionMask || !this.currentMaskBuffer) return;
    this.sampleAndExpand(point, activeLayer, options, selectionMask);
  }

  public quickSelectUp(
    _point: Point,
    _activeLayer: Layer | undefined,
    _options: ToolOptions,
    selectionMask?: SelectionMask
  ): void {
    if (!this.isSelecting) return;
    this.isSelecting = false;

    if (selectionMask && this.currentMaskBuffer && this.docW > 0 && this.docH > 0) {
      selectionMask.syncFromMaskData(this.currentMaskBuffer, this.docW, this.docH);
    }
  }

  private sampleAndExpand(
    point: Point,
    layer: Layer,
    options: ToolOptions,
    selectionMask: SelectionMask
  ): void {
    if (!this.currentMaskBuffer) return;

    const lx = Math.round(point.x - layer.x);
    const ly = Math.round(point.y - layer.y);
    if (lx < 0 || lx >= layer.width || ly < 0 || ly >= layer.height) return;

    let imgData: ImageData;
    try {
      imgData = layer.ctx.getImageData(0, 0, layer.width, layer.height);
    } catch {
      return;
    }

    const data = imgData.data;
    const seedIdx = (ly * layer.width + lx) * 4;
    const targetR = data[seedIdx];
    const targetG = data[seedIdx + 1];
    const targetB = data[seedIdx + 2];
    const targetA = data[seedIdx + 3];

    // If completely transparent seed, do nothing
    if (targetA < 10) return;

    const radius = Math.max(8, Math.min(60, Math.round(options.brushSize || 20)));
    const tol = Math.max(5, Math.min(100, Math.round(options.wandTolerance || 32)));
    const mode = options.selectionMode || 'add';

    const minDocX = Math.max(0, Math.round(point.x - radius));
    const maxDocX = Math.min(this.docW - 1, Math.round(point.x + radius));
    const minDocY = Math.max(0, Math.round(point.y - radius));
    const maxDocY = Math.min(this.docH - 1, Math.round(point.y + radius));

    for (let dy = minDocY; dy <= maxDocY; dy++) {
      const curLy = dy - layer.y;
      if (curLy < 0 || curLy >= layer.height) continue;
      const yOffset = dy * this.docW;

      for (let dx = minDocX; dx <= maxDocX; dx++) {
        const curLx = dx - layer.x;
        if (curLx < 0 || curLx >= layer.width) continue;

        // Radial brush check
        const distSq = (dx - point.x) * (dx - point.x) + (dy - point.y) * (dy - point.y);
        if (distSq > radius * radius) continue;

        const idx = (curLy * layer.width + curLx) * 4;
        const r = data[idx];
        const g = data[idx + 1];
        const b = data[idx + 2];
        const a = data[idx + 3];

        if (a < 15) continue;

        const colorDist = Math.hypot(r - targetR, g - targetG, b - targetB);
        if (colorDist <= tol) {
          const docIdx = yOffset + dx;
          if (mode === 'subtract') {
            this.currentMaskBuffer[docIdx] = 0;
          } else {
            this.currentMaskBuffer[docIdx] = 255;
          }
        }
      }
    }

    selectionMask.syncFromMaskData(this.currentMaskBuffer, this.docW, this.docH);
  }
}
