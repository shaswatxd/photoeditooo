import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Compositor } from '../../core/Compositor';
import type { Layer } from '../../core/Layer';
import { createCanvas } from '../../utils/canvasHelper';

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

  // White (#ffffff) and light gray (#cccccc) transparency checkerboard
  pCtx.fillStyle = '#ffffff';
  pCtx.fillRect(0, 0, 16, 16);
  pCtx.fillStyle = '#cccccc';
  pCtx.fillRect(0, 0, 8, 8);
  pCtx.fillRect(8, 8, 8, 8);

  checkerPattern = ctx.createPattern(patternCanvas, 'repeat');
  return checkerPattern;
}

export const CanvasRenderer: React.FC<CanvasRendererProps> = React.memo(({
  onPointerDown,
  onPointerMove,
  onPointerUp,
  onPointerLeave,
  onPointerCancel,
  onContextMenu,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<number | null>(null);

  // These selectors only decide *when* to repaint. The paint itself reads the
  // latest store snapshot, so several mutations inside one frame collapse into
  // a single composite instead of one full redraw per pointer event.
  const doc = useEditorStore((state) => state.document);
  const layers = useEditorStore((state) => state.layers);
  const zoom = useEditorStore((state) => state.zoom);
  const pan = useEditorStore((state) => state.pan);
  const gridVisible = useEditorStore((state) => state.gridVisible);
  const transformState = useEditorStore((state) => state.transformState);
  const activeChannel = useEditorStore((state) => state.activeChannel);
  const beforeAfterMode = useEditorStore((state) => state.beforeAfterMode);
  const beforeSnapshot = useEditorStore((state) => state.beforeSnapshot);
  const beforeAfterSplit = useEditorStore((state) => state.beforeAfterSplit);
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

  const paint = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const state = useEditorStore.getState();
    const doc = state.document;
    const layers = state.layers;
    const zoom = state.zoom;
    const pan = state.pan;
    const gridVisible = state.gridVisible;
    const transformState = state.transformState;
    const activeChannel = state.activeChannel;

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

    // 1. Draw Canvas Outer Drop Shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = Math.max(8, 20 / Math.min(zoom, 1));
    ctx.shadowOffsetY = Math.max(2, 6 / Math.min(zoom, 1));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, doc.width, doc.height);
    ctx.restore();

    // 2. Strict Canvas Clipping:
    // Layer rendering is strictly clipped to the document canvas.
    // This prevents moved layers from bleeding into the dark scratchpad void
    // and leaving an empty wireframe frame behind.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, doc.width, doc.height);
    ctx.clip();

    // 3. Draw Checkerboard background for transparency
    const pattern = getCheckerboardPattern(ctx);
    if (pattern) {
      ctx.fillStyle = pattern;
      ctx.fillRect(0, 0, doc.width, doc.height);
    }

    // 4. Composite all active layers (supporting live Free Transform preview and Channel isolation)
    const isChannelSolo = activeChannel && activeChannel !== 'rgb';
    let targetLayerCtx: CanvasRenderingContext2D = ctx;
    let channelBufferCanvas: HTMLCanvasElement | null = null;

    if (isChannelSolo) {
      channelBufferCanvas = createCanvas(doc.width, doc.height);
      const bCtx = channelBufferCanvas.getContext('2d');
      if (bCtx) {
        targetLayerCtx = bCtx;
      }
    }

    const isTransforming = transformState.active;
    if (isTransforming) {
      if (transformState.target === 'selection-content') {
        const activeLayer = layers.find((l) => l.id === transformState.layerId);
        // Draw layers: for transforming layer, draw originalLayerRest (layer with cut-out hole)
        for (const l of layers) {
          if (!l.visible) continue;
          targetLayerCtx.save();
          targetLayerCtx.globalAlpha = l.opacity;
          targetLayerCtx.globalCompositeOperation = l.blendMode;
          if (l.id === transformState.layerId && transformState.originalLayerRest) {
            targetLayerCtx.drawImage(transformState.originalLayerRest, l.x, l.y);
          } else {
            targetLayerCtx.drawImage(l.canvas, l.x, l.y);
          }
          targetLayerCtx.restore();
        }

        // Draw floating transformed selection content
        if (transformState.originalSnapshot && activeLayer) {
          targetLayerCtx.save();
          targetLayerCtx.globalAlpha = activeLayer.opacity;
          targetLayerCtx.globalCompositeOperation = activeLayer.blendMode;
          const tw = transformState.width * transformState.scaleX;
          const th = transformState.height * transformState.scaleY;
          const cx = transformState.x + tw / 2;
          const cy = transformState.y + th / 2;

          targetLayerCtx.translate(cx, cy);
          if (transformState.rotation) {
            targetLayerCtx.rotate(transformState.rotation);
          }
          targetLayerCtx.drawImage(
            transformState.originalSnapshot,
            -Math.abs(tw) / 2,
            -Math.abs(th) / 2,
            Math.abs(tw),
            Math.abs(th)
          );
          targetLayerCtx.restore();
        }
      } else if (transformState.target === 'selection-bounds') {
        // Selection bounds transform only touches the outline, draw normal composite
        Compositor.compositeLayers(layers, targetLayerCtx, doc.width, doc.height, false);
      } else {
        // Whole layer transform
        const layersToDraw = layers.map((l) =>
          l.id === transformState.layerId ? { ...l, visible: false } : l
        );
        Compositor.compositeLayers(layersToDraw as unknown as Layer[], targetLayerCtx, doc.width, doc.height, false);

        const activeLayer = layers.find((l) => l.id === transformState.layerId);
        const opacity = activeLayer ? activeLayer.opacity : 1;
        const blendMode = activeLayer ? activeLayer.blendMode : 'source-over';

        targetLayerCtx.save();
        targetLayerCtx.globalAlpha = opacity;
        targetLayerCtx.globalCompositeOperation = blendMode;

        const tw = transformState.width * transformState.scaleX;
        const th = transformState.height * transformState.scaleY;
        const cx = transformState.x + tw / 2;
        const cy = transformState.y + th / 2;

        targetLayerCtx.translate(cx, cy);
        if (transformState.rotation) {
          targetLayerCtx.rotate(transformState.rotation);
        }
        if (transformState.originalSnapshot) {
          targetLayerCtx.drawImage(
            transformState.originalSnapshot,
            -Math.abs(tw) / 2,
            -Math.abs(th) / 2,
            Math.abs(tw),
            Math.abs(th)
          );
        }
        targetLayerCtx.restore();
      }
    } else {
      if (beforeAfterMode === 'split' && beforeSnapshot) {
        const splitDocX = Math.round(doc.width * beforeAfterSplit);
        // 1. Draw before snapshot on the left side
        targetLayerCtx.save();
        targetLayerCtx.beginPath();
        targetLayerCtx.rect(0, 0, splitDocX, doc.height);
        targetLayerCtx.clip();
        targetLayerCtx.drawImage(beforeSnapshot, 0, 0);
        targetLayerCtx.restore();

        // 2. Draw current composite on the right side
        const tempCanvas = createCanvas(doc.width, doc.height);
        const tCtx = tempCanvas.getContext('2d');
        if (tCtx) {
          Compositor.compositeLayers(layers, tCtx, doc.width, doc.height, false);
          targetLayerCtx.save();
          targetLayerCtx.beginPath();
          targetLayerCtx.rect(splitDocX, 0, doc.width - splitDocX, doc.height);
          targetLayerCtx.clip();
          targetLayerCtx.drawImage(tempCanvas, 0, 0);
          targetLayerCtx.restore();
        }
      } else {
        Compositor.compositeLayers(layers, targetLayerCtx, doc.width, doc.height, false);
      }
    }

    // 4b. If an isolated channel (Red, Green, Blue) is soloed, render as an 8-bit luminance grayscale map
    if (isChannelSolo && channelBufferCanvas) {
      const bCtx = channelBufferCanvas.getContext('2d');
      if (bCtx) {
        try {
          const imgData = bCtx.getImageData(0, 0, doc.width, doc.height);
          const d = imgData.data;
          const chIdx = activeChannel === 'red' ? 0 : activeChannel === 'green' ? 1 : 2;
          for (let i = 0; i < d.length; i += 4) {
            const val = d[i + chIdx];
            d[i] = val;
            d[i + 1] = val;
            d[i + 2] = val;
            // d[i + 3] (alpha) remains untouched
          }
          bCtx.putImageData(imgData, 0, 0);
          ctx.drawImage(channelBufferCanvas, 0, 0);
        } catch {
          // Fallback if canvas is tainted
          ctx.drawImage(channelBufferCanvas, 0, 0);
        }
      }
    }

    // 5. Optional Grid Overlay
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

    ctx.restore(); // Restore Canvas Clipping

    // 6. Subtle Canvas Border (outer outline around the document edge)
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.35)';
    ctx.lineWidth = 1 / zoom;
    ctx.strokeRect(0, 0, doc.width, doc.height);

    ctx.restore();
  }, [beforeAfterMode, beforeAfterSplit, beforeSnapshot]);

  // Coalesce every state change into at most one composite per animation frame.
  useEffect(() => {
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      paint();
    });
  }, [
    paint,
    doc.width,
    doc.height,
    layers,
    zoom,
    pan,
    gridVisible,
    canvasSize,
    transformState,
    activeChannel,
  ]);

  useEffect(
    () => () => {
      if (frameRef.current !== null) {
        window.cancelAnimationFrame(frameRef.current);
        frameRef.current = null;
      }
    },
    []
  );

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
});
