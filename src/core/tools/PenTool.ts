import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { PathAnchor, VectorPath } from '../../types/editor';
import { SelectionMask } from '../SelectionMask';
import { createCanvas } from '../../utils/canvasHelper';

export type PenDragMode = 'none' | 'new-handle' | 'anchor' | 'cp1' | 'cp2';

export interface PenHitResult {
  index: number;
  part: 'anchor' | 'cp1' | 'cp2';
}

export class PenTool extends BaseTool {
  public readonly name = 'pen';
  public anchors: PathAnchor[] = [];
  public closed: boolean = false;
  public isDraggingHandle: boolean = false;
  public dragMode: PenDragMode = 'none';
  public activeAnchorIndex: number | null = null;
  public mode: 'path' | 'shape' = 'path';
  public hitTolerance = 12;
  public breakHandle: boolean = false;
  private dragLastX = 0;
  private dragLastY = 0;

  /** Configures hit tolerance and handle-breaking mode before `onPointerDown`. */
  public setPointerOptions(options?: { tolerance?: number; breakHandle?: boolean }): void {
    if (options?.tolerance !== undefined) this.hitTolerance = options.tolerance;
    if (options?.breakHandle !== undefined) this.breakHandle = options.breakHandle;
  }

  /** Finds the nearest Bezier handle or anchor point within `tolerance` document pixels. */
  public hitTest(x: number, y: number, tolerance = 10): PenHitResult | null {
    // Check tangent handles first so users can grab them even when close to anchors.
    for (let i = 0; i < this.anchors.length; i++) {
      const a = this.anchors[i];
      if (a.cp1 && (a.cp1.x !== a.x || a.cp1.y !== a.y)) {
        if (Math.hypot(x - a.cp1.x, y - a.cp1.y) <= tolerance) {
          return { index: i, part: 'cp1' };
        }
      }
      if (a.cp2 && (a.cp2.x !== a.x || a.cp2.y !== a.y)) {
        if (Math.hypot(x - a.cp2.x, y - a.cp2.y) <= tolerance) {
          return { index: i, part: 'cp2' };
        }
      }
    }
    for (let i = 0; i < this.anchors.length; i++) {
      const a = this.anchors[i];
      if (Math.hypot(x - a.x, y - a.y) <= tolerance) {
        return { index: i, part: 'anchor' };
      }
    }
    return null;
  }

  public onPointerDown(x: number, y: number, _layer: Layer, _pressure?: number): void {
    const tolerance = this.hitTolerance;
    this.dragLastX = x;
    this.dragLastY = y;

    // 1. Direct Selection: drag existing Bezier handles or anchor vertices.
    const hit = this.hitTest(x, y, tolerance);
    if (hit) {
      if (hit.part === 'cp1' || hit.part === 'cp2') {
        this.activeAnchorIndex = hit.index;
        this.dragMode = hit.part;
        this.isDraggingHandle = true;
        return;
      }
      // Close an open path when clicking the first anchor with 3+ points
      if (hit.index === 0 && this.anchors.length >= 3 && !this.closed) {
        this.closed = true;
        this.activeAnchorIndex = 0;
        this.dragMode = 'none';
        this.isDraggingHandle = false;
        return;
      }
      this.activeAnchorIndex = hit.index;
      this.dragMode = 'anchor';
      this.isDraggingHandle = false;
      return;
    }

    if (this.closed) {
      // If path was already closed and user clicked empty canvas, start a new path
      this.anchors = [];
      this.closed = false;
    }

    // Add new anchor point
    const newAnchor: PathAnchor = {
      x,
      y,
      cp1: { x, y },
      cp2: { x, y },
    };

    this.anchors.push(newAnchor);
    this.activeAnchorIndex = this.anchors.length - 1;
    this.dragMode = 'new-handle';
    this.isDraggingHandle = true;
  }

  public onPointerMove(x: number, y: number, _layer: Layer): void {
    if (this.activeAnchorIndex === null || this.dragMode === 'none') return;
    const anchor = this.anchors[this.activeAnchorIndex];
    if (!anchor) return;

    if (this.dragMode === 'anchor') {
      const dx = x - this.dragLastX;
      const dy = y - this.dragLastY;
      this.dragLastX = x;
      this.dragLastY = y;
      anchor.x += dx;
      anchor.y += dy;
      if (anchor.cp1) {
        anchor.cp1 = { x: anchor.cp1.x + dx, y: anchor.cp1.y + dy };
      }
      if (anchor.cp2) {
        anchor.cp2 = { x: anchor.cp2.x + dx, y: anchor.cp2.y + dy };
      }
      return;
    }

    if (this.dragMode === 'cp1') {
      anchor.cp1 = { x, y };
      if (!this.breakHandle) {
        const dx = x - anchor.x;
        const dy = y - anchor.y;
        anchor.cp2 = { x: anchor.x - dx, y: anchor.y - dy };
      }
      return;
    }

    // 'cp2' or 'new-handle'
    anchor.cp2 = { x, y };
    if (!this.breakHandle || this.dragMode === 'new-handle') {
      const dx = x - anchor.x;
      const dy = y - anchor.y;
      anchor.cp1 = {
        x: anchor.x - dx,
        y: anchor.y - dy,
      };
    }
  }

  public onPointerUp(_layer: Layer): void {
    this.isDraggingHandle = false;
    this.dragMode = 'none';
    this.breakHandle = false;
  }

  public clear(): void {
    this.anchors = [];
    this.closed = false;
    this.activeAnchorIndex = null;
    this.isDraggingHandle = false;
    this.dragMode = 'none';
    this.breakHandle = false;
  }

  public toVectorPath(name = 'Work Path'): VectorPath {
    return {
      id: 'path_' + Math.random().toString(36).substring(2, 9),
      name,
      anchors: JSON.parse(JSON.stringify(this.anchors)),
      closed: this.closed,
    };
  }

  /**
   * Traces the vector anchors onto any CanvasRenderingContext2D.
   */
  public static tracePath(
    ctx: CanvasRenderingContext2D,
    anchors: PathAnchor[],
    closed: boolean,
    offsetX = 0,
    offsetY = 0
  ): void {
    if (anchors.length === 0) return;

    ctx.beginPath();
    ctx.moveTo(anchors[0].x - offsetX, anchors[0].y - offsetY);

    for (let i = 0; i < anchors.length - 1; i++) {
      const curr = anchors[i];
      const next = anchors[i + 1];

      const cp1 = curr.cp2 ? { x: curr.cp2.x - offsetX, y: curr.cp2.y - offsetY } : { x: curr.x - offsetX, y: curr.y - offsetY };
      const cp2 = next.cp1 ? { x: next.cp1.x - offsetX, y: next.cp1.y - offsetY } : { x: next.x - offsetX, y: next.y - offsetY };

      if (typeof ctx.bezierCurveTo === 'function') {
        ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, next.x - offsetX, next.y - offsetY);
      } else {
        ctx.lineTo(next.x - offsetX, next.y - offsetY);
      }
    }

    if (closed && anchors.length > 2) {
      const last = anchors[anchors.length - 1];
      const first = anchors[0];
      const cp1 = last.cp2 ? { x: last.cp2.x - offsetX, y: last.cp2.y - offsetY } : { x: last.x - offsetX, y: last.y - offsetY };
      const cp2 = first.cp1 ? { x: first.cp1.x - offsetX, y: first.cp1.y - offsetY } : { x: first.x - offsetX, y: first.y - offsetY };
      if (typeof ctx.bezierCurveTo === 'function') {
        ctx.bezierCurveTo(cp1.x, cp1.y, cp2.x, cp2.y, first.x - offsetX, first.y - offsetY);
      } else {
        ctx.lineTo(first.x - offsetX, first.y - offsetY);
      }
      ctx.closePath();
    }
  }

  /**
   * Rasterizes path into a SelectionMask.
   */
  public static pathToSelection(
    anchors: PathAnchor[],
    closed: boolean,
    width: number,
    height: number
  ): SelectionMask | null {
    if (anchors.length < 2) return null;

    const mask = new SelectionMask();
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    PenTool.tracePath(ctx, anchors, closed);
    if (!closed) {
      ctx.closePath();
    }
    ctx.fill();

    const imgData = ctx.getImageData(0, 0, width, height);
    const maskData = new Uint8Array(width * height);
    for (let i = 0; i < maskData.length; i++) {
      maskData[i] = imgData.data[i * 4 + 3] > 0 ? 255 : 0;
    }
    mask.setMask({ x: 0, y: 0, width, height }, maskData, canvas);
    return mask;
  }

  /**
   * Fills path with given color onto target layer.
   */
  public static fillPath(
    anchors: PathAnchor[],
    closed: boolean,
    layer: Layer,
    color: string
  ): void {
    if (layer.locked || anchors.length < 2) return;
    const ctx = layer.ctx;
    layer.invalidateRenderCache();
    ctx.save();
    ctx.fillStyle = color;
    PenTool.tracePath(ctx, anchors, closed, layer.x, layer.y);
    if (!closed) ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  /**
   * Strokes path with given color and line width onto target layer.
   */
  public static strokePath(
    anchors: PathAnchor[],
    closed: boolean,
    layer: Layer,
    color: string,
    lineWidth = 2
  ): void {
    if (layer.locked || anchors.length < 2) return;
    const ctx = layer.ctx;
    layer.invalidateRenderCache();
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    PenTool.tracePath(ctx, anchors, closed, layer.x, layer.y);
    ctx.stroke();
    ctx.restore();
  }
}
