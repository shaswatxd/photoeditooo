import React, { useRef, useEffect, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Compositor } from '../../core/Compositor';

interface CanvasRendererProps {
  onPointerDown?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerMove?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerUp?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerLeave?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onPointerCancel?: (e: React.PointerEvent<HTMLCanvasElement>) => void;
  onContextMenu?: (e: React.MouseEvent<HTMLCanvasElement>) => void;
}

// Cached transparency checkerboard pattern
let checkerPattern: CanvasPattern | null = null;
function getCheckerboardPattern(ctx: CanvasRenderingContext2D): CanvasPattern | null {
  if (checkerPattern) return checkerPattern;
  const patternCanvas = document.createElement('canvas');
  patternCanvas.width = 16;
  patternCanvas.height = 16;
  const pCtx = patternCanvas.getContext('2d');
  if (!pCtx) return null;

  pCtx.fillStyle = '#1e2026';
  pCtx.fillRect(0, 0, 16, 16);
  pCtx.fillStyle = '#262930';
  pCtx.fillRect(0, 0, 8, 8);
  pCtx.fillRect(8, 8, 8, 8);

  checkerPattern = ctx.createPattern(patternCanvas, 'repeat');
  return checkerPattern;
}

export const CanvasRenderer: React.FC<CanvasRendererProps> = ({
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  onContextMenu,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const { document: doc, layers, zoom, pan, gridVisible } = useEditorStore();
  const [canvasSize, setCanvasSize] = useState({ w: 0, h: 0 });

  // Resize canvas resolution to match its container viewport exactly with HiDPI support
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !canvas.parentElement) return;

    const updateSize = () => {
      const rect = canvas.parentElement!.getBoundingClientRect();
      const dpr = window.devicePixelRatio || 1;
      const w = Math.floor(rect.width);
      const h = Math.floor(rect.height);
      const targetW = Math.max(1, Math.floor(w * dpr));
      const targetH = Math.max(1, Math.floor(h * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        canvas.style.width = `${w}px`;
        canvas.style.height = `${h}px`;
        setCanvasSize({ w, h });
      }
    };

    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(canvas.parentElement);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;

    // Clear viewport
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    ctx.save();
    // Scale by DPR for pin-sharp HiDPI screen rendering
    ctx.scale(dpr, dpr);

    // Apply viewport transformation (pan + zoom)
    ctx.translate(pan.x, pan.y);
    ctx.scale(zoom, zoom);

    // High quality interpolation unless zoomed in to pixel grid
    ctx.imageSmoothingEnabled = zoom < 4;
    ctx.imageSmoothingQuality = 'high';

    // 1. Draw Checkerboard background for transparency
    const pattern = getCheckerboardPattern(ctx);
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, doc.width, doc.height);
    }

    // 2. Composite all active layers
    Compositor.compositeLayers(layers, ctx, doc.width, doc.height);

    // 3. Optional Grid Overlay
    if (gridVisible) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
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
  }, [doc.width, doc.height, layers, zoom, pan, gridVisible, canvasSize]);

  return (
    <canvas
      ref={canvasRef}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerLeave}
      onPointerCancel={onPointerCancel}
      onContextMenu={onContextMenu}
      className="absolute inset-0 touch-none w-full h-full"
    />
  );
};
