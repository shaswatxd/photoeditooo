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
  /**
   * Cached full-document composite keyed on layer versions & transform/channel state.
   * Panning, zooming, and grid toggles draw from this cache instead of re-running
   * adjustment layers and layer filters across every pixel on every animation frame.
   */
  const compositeCacheRef = useRef<HTMLCanvasElement | null>(null);
  const compositeCacheKeyRef = useRef<string>('');
  const tempSplitCacheRef = useRef<HTMLCanvasElement | null>(null);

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

    // 4. Composite all active layers (reusing cached document composite when only pan/zoom changed)
    const isChannelSolo = activeChannel && activeChannel !== 'rgb';
    const isTransforming = transformState.active;

    for (const l of layers) {
      l.settlePixelWrites?.();
    }

    const layerStamp = layers
      .map(
        (l) =>
          `${l.id}:${l.contentVersion}:${l.visible ? 1 : 0}:${l.opacity}:${l.fillOpacity}:${l.blendMode}:${l.x}:${l.y}:${l.width}x${l.height}:${l.maskEnabled ? 1 : 0}:${l.clippingMask ? 1 : 0}:${l.groupId ?? ''}:${l.type}:${l.filters.length ? l.filters.map((f) => `${f.filter}${f.enabled ? 1 : 0}${JSON.stringify(f.params)}`).join(',') : ''}:${l.adjustment ? JSON.stringify(l.adjustment) : ''}`
      )
      .join('|');
    const transformStamp = isTransforming
      ? `${transformState.target}:${transformState.layerId}:${transformState.x}:${transformState.y}:${transformState.scaleX}:${transformState.scaleY}:${transformState.rotation}:${Boolean(transformState.originalSnapshot)}:${Boolean(transformState.originalLayerRest)}`
      : 'none';
    const splitStamp =
      beforeAfterMode === 'split' && beforeSnapshot
        ? `split:${beforeAfterSplit}:${beforeSnapshot.width}x${beforeSnapshot.height}`
        : 'normal';
    const compositeKey = `${doc.id}:${doc.width}x${doc.height}|${activeChannel}|${transformStamp}|${splitStamp}|${layerStamp}`;

    let compositeCanvas = compositeCacheRef.current;
    if (!compositeCanvas || compositeCanvas.width !== doc.width || compositeCanvas.height !== doc.height) {
      if (compositeCanvas) {
        try {
          compositeCanvas.width = 0;
          compositeCanvas.height = 0;
        } catch {}
      }
      compositeCanvas = createCanvas(doc.width, doc.height);
      compositeCacheRef.current = compositeCanvas;
      compositeCacheKeyRef.current = '';
    }

    if (compositeCacheKeyRef.current !== compositeKey) {
      const compCtx = compositeCanvas.getContext('2d');
      if (compCtx) {
        compCtx.clearRect(0, 0, doc.width, doc.height);

        if (isTransforming) {
          if (transformState.target === 'selection-content') {
            const activeLayer = layers.find((l) => l.id === transformState.layerId);
            for (const l of layers) {
              if (!l.visible) continue;
              compCtx.save();
              compCtx.globalAlpha = l.opacity;
              compCtx.globalCompositeOperation = l.blendMode;
              if (l.id === transformState.layerId && transformState.originalLayerRest) {
                compCtx.drawImage(transformState.originalLayerRest, l.x, l.y);
              } else {
                compCtx.drawImage(l.canvas, l.x, l.y);
              }
              compCtx.restore();
            }

            if (transformState.originalSnapshot && activeLayer) {
              compCtx.save();
              compCtx.globalAlpha = activeLayer.opacity;
              compCtx.globalCompositeOperation = activeLayer.blendMode;
              const tw = transformState.width * transformState.scaleX;
              const th = transformState.height * transformState.scaleY;
              const cx = transformState.x + tw / 2;
              const cy = transformState.y + th / 2;

              compCtx.translate(cx, cy);
              if (transformState.rotation) {
                compCtx.rotate(transformState.rotation);
              }
              compCtx.drawImage(
                transformState.originalSnapshot,
                -Math.abs(tw) / 2,
                -Math.abs(th) / 2,
                Math.abs(tw),
                Math.abs(th)
              );
              compCtx.restore();
            }
          } else if (transformState.target === 'selection-bounds') {
            Compositor.compositeLayers(layers, compCtx, doc.width, doc.height, false);
          } else {
            const layersToDraw = layers.map((l) =>
              l.id === transformState.layerId ? { ...l, visible: false } : l
            );
            Compositor.compositeLayers(layersToDraw as unknown as Layer[], compCtx, doc.width, doc.height, false);

            const activeLayer = layers.find((l) => l.id === transformState.layerId);
            const opacity = activeLayer ? activeLayer.opacity : 1;
            const blendMode = activeLayer ? activeLayer.blendMode : 'source-over';

            compCtx.save();
            compCtx.globalAlpha = opacity;
            compCtx.globalCompositeOperation = blendMode;

            const tw = transformState.width * transformState.scaleX;
            const th = transformState.height * transformState.scaleY;
            const cx = transformState.x + tw / 2;
            const cy = transformState.y + th / 2;

            compCtx.translate(cx, cy);
            if (transformState.rotation) {
              compCtx.rotate(transformState.rotation);
            }
            if (transformState.originalSnapshot) {
              compCtx.drawImage(
                transformState.originalSnapshot,
                -Math.abs(tw) / 2,
                -Math.abs(th) / 2,
                Math.abs(tw),
                Math.abs(th)
              );
            }
            compCtx.restore();
          }
        } else if (beforeAfterMode === 'split' && beforeSnapshot) {
          const splitDocX = Math.round(doc.width * beforeAfterSplit);
          compCtx.save();
          compCtx.beginPath();
          compCtx.rect(0, 0, splitDocX, doc.height);
          compCtx.clip();
          compCtx.drawImage(beforeSnapshot, 0, 0);
          compCtx.restore();

          let splitCanvas = tempSplitCacheRef.current;
          if (!splitCanvas || splitCanvas.width !== doc.width || splitCanvas.height !== doc.height) {
            splitCanvas = createCanvas(doc.width, doc.height);
            tempSplitCacheRef.current = splitCanvas;
          }
          const tCtx = splitCanvas.getContext('2d');
          if (tCtx) {
            tCtx.clearRect(0, 0, doc.width, doc.height);
            Compositor.compositeLayers(layers, tCtx, doc.width, doc.height, false);
            compCtx.save();
            compCtx.beginPath();
            compCtx.rect(splitDocX, 0, doc.width - splitDocX, doc.height);
            compCtx.clip();
            compCtx.drawImage(splitCanvas, 0, 0);
            compCtx.restore();
          }
        } else {
          Compositor.compositeLayers(layers, compCtx, doc.width, doc.height, false);
        }

        if (isChannelSolo) {
          try {
            const imgData = compCtx.getImageData(0, 0, doc.width, doc.height);
            const d = imgData.data;
            const chIdx = activeChannel === 'red' ? 0 : activeChannel === 'green' ? 1 : 2;
            for (let i = 0; i < d.length; i += 4) {
              const val = d[i + chIdx];
              d[i] = val;
              d[i + 1] = val;
              d[i + 2] = val;
            }
            compCtx.putImageData(imgData, 0, 0);
          } catch {
            // Fallback if canvas is tainted
          }
        }
      }
      compositeCacheKeyRef.current = compositeKey;
    }

    ctx.drawImage(compositeCanvas, 0, 0);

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
      if (compositeCacheRef.current) {
        try {
          compositeCacheRef.current.width = 0;
          compositeCacheRef.current.height = 0;
        } catch {}
        compositeCacheRef.current = null;
      }
      if (tempSplitCacheRef.current) {
        try {
          tempSplitCacheRef.current.width = 0;
          tempSplitCacheRef.current.height = 0;
        } catch {}
        tempSplitCacheRef.current = null;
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
