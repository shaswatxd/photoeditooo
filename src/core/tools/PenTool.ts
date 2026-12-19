import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { PathAnchor, VectorPath } from '../../types/editor';
import { SelectionMask } from '../SelectionMask';
import { createCanvas } from '../../utils/canvasHelper';

export class PenTool extends BaseTool {
  public readonly name = 'pen';
  public anchors: PathAnchor[] = [];
  public closed: boolean = false;
  public isDraggingHandle: boolean = false;
  public activeAnchorIndex: number | null = null;
  public mode: 'path' | 'shape' = 'path';

  public onPointerDown(x: number, y: number, _layer: Layer): void {
    // Check if clicking near the first point to close the path
    if (this.anchors.length >= 3 && !this.closed) {
      const first = this.anchors[0];
      const distToFirst = Math.hypot(x - first.x, y - first.y);
      if (distToFirst <= 12) {
        this.closed = true;
        this.activeAnchorIndex = 0;
        return;
      }
    }

    if (this.closed) {
      // If path was already closed, start a new path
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
    this.isDraggingHandle = true;
  }

  public onPointerMove(x: number, y: number, _layer: Layer): void {
    if (!this.isDraggingHandle || this.activeAnchorIndex === null) return;

    const anchor = this.anchors[this.activeAnchorIndex];
    if (!anchor) return;

    // Pull out control handle 2 at cursor, and reflect control handle 1 symmetrically
    anchor.cp2 = { x, y };
    const dx = x - anchor.x;
    const dy = y - anchor.y;
    anchor.cp1 = {
      x: anchor.x - dx,
      y: anchor.y - dy,
    };
  }

  public onPointerUp(_layer: Layer): void {
    this.isDraggingHandle = false;
  }

  public clear(): void {
    this.anchors = [];
    this.closed = false;
    this.activeAnchorIndex = null;
    this.isDraggingHandle = false;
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
