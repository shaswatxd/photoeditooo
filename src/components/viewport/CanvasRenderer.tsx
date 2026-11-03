import React, { useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Compositor } from '../../core/Compositor';

interface CanvasRendererProps {
  onPointerDown: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerMove: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerUp: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerLeave: (e: React.PointerEvent<HTMLCanvasElement>) => void;
}

export const CanvasRenderer: React.FC<CanvasRendererProps> = ({
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerLeave,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { document: doc, layers, zoom, pan, gridVisible } = useEditorStore();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Clear viewport
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    // Apply viewport transformation (pan + zoom)
    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);

    // 1. Draw Checkerboard background for transparency
    const patternCanvas = document.createElement('canvas');
    patternCanvas.width = 16;
    patternCanvas.height = 16;
    const pctx = patternCanvas.getContext('2d');
    if (pctx) {
      pctx.fillStyle = '#ffffff';
      pctx.fillRect(0, 0, 16, 16);
      pctx.fillStyle = '#e5e5e5';
      pctx.fillRect(0, 0, 8, 8);
      pctx.fillRect(8, 8, 8, 8);
      const pattern = ctx.createPattern(patternCanvas, 'repeat');
      if (pattern) {
        ctx.fillStyle = pattern;
        ctx.fillRect(0, 0, doc.width, doc.height);
      }
    }

    // 2. Composite all active layers
    Compositor.compositeLayers(layers, ctx, doc.width, doc.height);

    // 3. Optional Grid Overlay
    if (gridVisible) {
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.15)';
      ctx.lineWidth = 1 / zoom;
      const gridSize = 50;
      ctx.beginPath();
      for (let x = 0; x <= doc.width; x += gridSize) {
        ctx.moveTo(x, 0);
        ctx.lineTo(x, doc.height);
      }
      for (let y = 0; y <= doc.height; y += gridSize) {
        ctx.moveTo(0, y);
        ctx.lineTo(doc.width, y);
      }
      ctx.stroke();
    }

    // 4. Document Boundary Shadow/Border
    ctx.strokeStyle = '#383838';
    ctx.lineWidth = 1 / zoom;
    ctx.strokeRect(0, 0, doc.width, doc.height);

    ctx.restore();
  }, [doc.width, doc.height, layers, zoom, pan, gridVisible]);

  return (
    <canvas
      ref={canvasRef}
      width={window.innerWidth}
      height={window.innerHeight}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerLeave}
      className="absolute inset-0 touch-none"
    />
  );
};
