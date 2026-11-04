import React, { useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Point, Rect } from '../../types/editor';

interface OverlayCanvasProps {
  cursorPos: Point | null;
  cropRect: Rect | null;
  dragSelectionRect: Rect | null;
  lassoPoints?: Point[];
  startPoint?: Point | null;
}

export const OverlayCanvas: React.FC<OverlayCanvasProps> = ({
  cursorPos,
  cropRect,
  dragSelectionRect,
  lassoPoints = [],
  startPoint = null,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { activeTool, toolOptions, zoom, pan, selectionMask } = useEditorStore();

  const stateRef = useRef({
    cursorPos,
    cropRect,
    dragSelectionRect,
    lassoPoints,
    startPoint,
    activeTool,
    toolOptions,
    zoom,
    pan,
    selectionMask,
  });

  useEffect(() => {
    stateRef.current = {
      cursorPos,
      cropRect,
      dragSelectionRect,
      lassoPoints,
      startPoint,
      activeTool,
      toolOptions,
      zoom,
      pan,
      selectionMask,
    };
  }, [cursorPos, cropRect, dragSelectionRect, lassoPoints, startPoint, activeTool, toolOptions, zoom, pan, selectionMask]);

  // Keep canvas buffer matching parent container size without stretching distortion
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;

    const updateSize = () => {
      const rect = canvas.parentElement!.getBoundingClientRect();
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = Math.max(1, w);
        canvas.height = Math.max(1, h);
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(canvas.parentElement);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let animId: number | null = null;
    let offset = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const state = stateRef.current;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(state.pan.x, state.pan.y);
      ctx.scale(state.zoom, state.zoom);

      const hasSelection = state.selectionMask.hasSelection();
      if (hasSelection) {
        offset = (offset + 0.35) % 8;
      }

      // 1. Draw Active Selection (Marching Ants) - supports Rect, Ellipse, Lasso
      if (hasSelection) {
        const mask = state.selectionMask;
        ctx.save();

        const drawSelectionPath = () => {
          ctx.beginPath();
          if (mask.type === 'ellipse' && mask.rect) {
            const cx = mask.rect.x + mask.rect.width / 2;
            const cy = mask.rect.y + mask.rect.height / 2;
            const rx = Math.max(0, mask.rect.width / 2);
            const ry = Math.max(0, mask.rect.height / 2);
            ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          } else if (mask.type === 'lasso' && mask.points.length > 2) {
            ctx.moveTo(mask.points[0].x, mask.points[0].y);
            for (let i = 1; i < mask.points.length; i++) {
              ctx.lineTo(mask.points[i].x, mask.points[i].y);
            }
            ctx.closePath();
          } else if (mask.rect) {
            ctx.rect(mask.rect.x, mask.rect.y, mask.rect.width, mask.rect.height);
          }
        };

        // Solid under-stroke
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1 / state.zoom;
        ctx.setLineDash([]);
        drawSelectionPath();
        ctx.stroke();

        // Animated dashed top-stroke
        ctx.strokeStyle = '#ffffff';
        ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
        ctx.lineDashOffset = -offset / state.zoom;
        drawSelectionPath();
        ctx.stroke();

        ctx.restore();
      }

      // 2. Draw Live In-progress Selection / Shape Drag
      if (state.activeTool === 'lasso' && state.lassoPoints && state.lassoPoints.length > 1) {
        // Draw live lasso trail
        ctx.save();
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1.2 / state.zoom;
        ctx.setLineDash([3 / state.zoom, 3 / state.zoom]);
        ctx.beginPath();
        ctx.moveTo(state.lassoPoints[0].x, state.lassoPoints[0].y);
        for (let i = 1; i < state.lassoPoints.length; i++) {
          ctx.lineTo(state.lassoPoints[i].x, state.lassoPoints[i].y);
        }
        ctx.stroke();
        ctx.restore();
      } else if (state.activeTool === 'shape-line' && state.startPoint && state.cursorPos) {
        // Draw live line drag
        ctx.save();
        ctx.strokeStyle = state.toolOptions.shapeStrokeColor || '#3b82f6';
        ctx.lineWidth = Math.max(1, state.toolOptions.shapeStrokeWidth || 2) / state.zoom;
        ctx.beginPath();
        ctx.moveTo(state.startPoint.x, state.startPoint.y);
        ctx.lineTo(state.cursorPos.x, state.cursorPos.y);
        ctx.stroke();
        ctx.restore();
      } else if (state.dragSelectionRect) {
        const ds = state.dragSelectionRect;
        ctx.save();
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1 / state.zoom;
        ctx.setLineDash([3 / state.zoom, 3 / state.zoom]);

        if (state.activeTool === 'marquee-ellipse' || state.activeTool === 'shape-ellipse') {
          const cx = ds.x + ds.width / 2;
          const cy = ds.y + ds.height / 2;
          const rx = Math.max(0, ds.width / 2);
          const ry = Math.max(0, ds.height / 2);
          ctx.beginPath();
          ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        } else {
          ctx.strokeRect(ds.x, ds.y, ds.width, ds.height);
        }
        ctx.restore();
      }

      // 3. Draw Crop Overlay Box & Thirds Grid
      if (state.activeTool === 'crop' && state.cropRect) {
        const cr = state.cropRect;
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.fillRect(-10000, -10000, 20000, 20000);
        ctx.clearRect(cr.x, cr.y, cr.width, cr.height);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.lineWidth = 1 / state.zoom;
        ctx.strokeRect(cr.x, cr.y, cr.width, cr.height);

        const w3 = cr.width / 3;
        const h3 = cr.height / 3;
        ctx.beginPath();
        ctx.moveTo(cr.x + w3, cr.y);
        ctx.lineTo(cr.x + w3, cr.y + cr.height);
        ctx.moveTo(cr.x + w3 * 2, cr.y);
        ctx.lineTo(cr.x + w3 * 2, cr.y + cr.height);
        ctx.moveTo(cr.x, cr.y + h3);
        ctx.lineTo(cr.x + cr.width, cr.y + h3);
        ctx.moveTo(cr.x, cr.y + h3 * 2);
        ctx.lineTo(cr.x + cr.width, cr.y + h3 * 2);
        ctx.stroke();

        ctx.restore();
      }

      // 4. Draw Brush / Eraser / Clone Stamp Circle Cursor
      if (state.cursorPos && (state.activeTool === 'brush' || state.activeTool === 'eraser' || state.activeTool === 'clone-stamp')) {
        const radius =
          state.activeTool === 'eraser'
            ? state.toolOptions.eraserSize / 2
            : state.toolOptions.brushSize / 2;

        ctx.save();
        ctx.beginPath();
        ctx.arc(state.cursorPos.x, state.cursorPos.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2 / state.zoom;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(state.cursorPos.x, state.cursorPos.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 0.6 / state.zoom;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();

      // Only schedule next frame if animated marching ants selection is active
      if (hasSelection) {
        animId = requestAnimationFrame(render);
      } else {
        animId = null;
      }
    };

    render();

    return () => {
      if (animId !== null) {
        cancelAnimationFrame(animId);
      }
    };
  }, [cursorPos, cropRect, dragSelectionRect, lassoPoints, startPoint, activeTool, toolOptions, zoom, pan, selectionMask]);

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none touch-none z-10 w-full h-full"
    />
  );
};
