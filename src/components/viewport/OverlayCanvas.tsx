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

  useEffect(() => {
    let animId: number;
    let offset = 0;

    const render = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      ctx.save();
      ctx.translate(pan.x, pan.y);
      ctx.scale(zoom, zoom);

      offset = (offset + 0.3) % 8;

      // 1. Draw Active Selection (Marching Ants)
      if (selectionMask.hasSelection() && selectionMask.rect) {
        ctx.save();
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1 / zoom;
        ctx.strokeRect(
          selectionMask.rect.x,
          selectionMask.rect.y,
          selectionMask.rect.width,
          selectionMask.rect.height
        );

        ctx.strokeStyle = '#ffffff';
        ctx.setLineDash([4 / zoom, 4 / zoom]);
        ctx.lineDashOffset = -offset / zoom;
        ctx.strokeRect(
          selectionMask.rect.x,
          selectionMask.rect.y,
          selectionMask.rect.width,
          selectionMask.rect.height
        );
        ctx.restore();
      }

      // 2. Draw Live In-progress Selection Drag
      if (dragSelectionRect) {
        ctx.save();
        ctx.strokeStyle = '#3b82f6';
        ctx.lineWidth = 1 / zoom;
        ctx.setLineDash([3 / zoom, 3 / zoom]);
        ctx.strokeRect(
          dragSelectionRect.x,
          dragSelectionRect.y,
          dragSelectionRect.width,
          dragSelectionRect.height
        );
        ctx.restore();
      }

      // 3. Draw Crop Overlay Box & Handles
      if (activeTool === 'crop' && cropRect) {
        ctx.save();
        ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
        ctx.fillRect(-10000, -10000, 20000, 20000);
        ctx.clearRect(cropRect.x, cropRect.y, cropRect.width, cropRect.height);

        // Grid lines (rule of thirds)
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
        ctx.lineWidth = 1 / zoom;
        ctx.strokeRect(cropRect.x, cropRect.y, cropRect.width, cropRect.height);

        const w3 = cropRect.width / 3;
        const h3 = cropRect.height / 3;
        ctx.beginPath();
        ctx.moveTo(cropRect.x + w3, cropRect.y);
        ctx.lineTo(cropRect.x + w3, cropRect.y + cropRect.height);
        ctx.moveTo(cropRect.x + w3 * 2, cropRect.y);
        ctx.lineTo(cropRect.x + w3 * 2, cropRect.y + cropRect.height);
        ctx.moveTo(cropRect.x, cropRect.y + h3);
        ctx.lineTo(cropRect.x + cropRect.width, cropRect.y + h3);
        ctx.moveTo(cropRect.x, cropRect.y + h3 * 2);
        ctx.lineTo(cropRect.x + cropRect.width, cropRect.y + h3 * 2);
        ctx.stroke();

        ctx.restore();
      }

      // 4. Draw Brush / Eraser Circle Cursor
      if (cursorPos && (activeTool === 'brush' || activeTool === 'eraser' || activeTool === 'clone-stamp')) {
        const radius =
          activeTool === 'eraser'
            ? toolOptions.eraserSize / 2
            : toolOptions.brushSize / 2;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cursorPos.x, cursorPos.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2 / zoom;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(cursorPos.x, cursorPos.y, radius, 0, Math.PI * 2);
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 0.6 / zoom;
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(animId);
  }, [cursorPos, cropRect, dragSelectionRect, activeTool, toolOptions, zoom, pan, selectionMask]);

  return (
    <canvas
      ref={canvasRef}
      width={window.innerWidth}
      height={window.innerHeight}
      className="absolute inset-0 pointer-events-none touch-none z-10"
    />
  );
};
