import React, { useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Point, Rect } from '../../types/editor';

interface OverlayCanvasProps {
  cursorPos: Point | null;
  cropRect: Rect | null;
  dragSelectionRect: Rect | null;
}

export const OverlayCanvas: React.FC<OverlayCanvasProps> = ({
  cursorPos,
  cropRect,
  dragSelectionRect,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { activeTool, toolOptions, zoom, pan, selectionMask } = useEditorStore();

  // Keep references to frequently changing state so the animation loop doesn't restart on every mouse move
  const stateRef = useRef({
    cursorPos,
    cropRect,
    dragSelectionRect,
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
      activeTool,
      toolOptions,
      zoom,
      pan,
      selectionMask,
    };
  }, [cursorPos, cropRect, dragSelectionRect, activeTool, toolOptions, zoom, pan, selectionMask]);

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
    let animId: number;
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

      offset = (offset + 0.35) % 8;

      // 1. Draw Active Selection (Marching Ants)
      if (state.selectionMask.hasSelection() && state.selectionMask.rect) {
        const sel = state.selectionMask.rect;
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1 / state.zoom;
        ctx.strokeRect(sel.x, sel.y, sel.width, sel.height);

        ctx.strokeStyle = '#ffffff';
        ctx.setLineDash([4 / state.zoom, 4 / state.zoom]);
        ctx.lineDashOffset = -offset / state.zoom;
        ctx.strokeRect(sel.x, sel.y, sel.width, sel.height);
        ctx.restore();
      }

      // 2. Draw Live In-progress Selection Drag
      if (state.dragSelectionRect) {
        const ds = state.dragSelectionRect;
        ctx.save();
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1 / state.zoom;
        ctx.setLineDash([3 / state.zoom, 3 / state.zoom]);
        ctx.strokeRect(ds.x, ds.y, ds.width, ds.height);
        ctx.restore();
      }

      // 3. Draw Crop Overlay Box & Handles
      if (state.activeTool === 'crop' && state.cropRect) {
        const cr = state.cropRect;
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.fillRect(-10000, -10000, 20000, 20000);
        ctx.clearRect(cr.x, cr.y, cr.width, cr.height);

        // Rule of thirds grid
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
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

      // 4. Draw Brush / Eraser Circle Cursor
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
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, []); // Run single continuous animation loop

  return (
    <canvas
      ref={canvasRef}
      className="absolute inset-0 pointer-events-none touch-none z-10 w-full h-full"
    />
  );
};
