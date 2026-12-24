import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Compositor } from '../../core/Compositor';
import type { Layer } from '../../core/Layer';
import type { BlendMode, Rect } from '../../types/editor';
import { compositeCustomBlend, isCustomBlendMode } from '../../core/blendModes';
import { onViewportRepaint } from '../../core/viewportRepaint';
import { createCanvas } from '../../utils/canvasHelper';
import { isConvexQuad, warpPixels, type Quad } from '../../core/transform/perspective';
import { warpGridPixels } from '../../core/transform/warpGrid';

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

function drawWithBlend(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  mode: BlendMode,
  opacity: number,
  draw: (target: CanvasRenderingContext2D) => void
): void {
  if (!isCustomBlendMode(mode)) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.globalCompositeOperation = mode;
    draw(ctx);
    ctx.restore();
    return;
  }

  const scratch = createCanvas(width, height);
  const sCtx = scratch.getContext('2d');
  if (!sCtx) {
    scratch.width = 0;
    scratch.height = 0;
    return;
  }
  sCtx.save();
  draw(sCtx);
  sCtx.restore();
  compositeCustomBlend(ctx, scratch, 0, 0, mode, opacity);
  scratch.width = 0;
  scratch.height = 0;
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
  /** When the document's pixels last changed, and the timer for the sharp redraw after. */
  const lastPixelChangeRef = useRef(0);
  const sharpTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /**
   * Cached full-document composite keyed on layer versions & transform/channel state.
   * Panning, zooming, and grid toggles draw from this cache instead of re-running
   * adjustment layers and layer filters across every pixel on every animation frame.
   */
  const compositeCacheRef = useRef<HTMLCanvasElement | null>(null);
  const compositeCacheKeyRef = useRef<string>('');
  const lastStructuralKeyRef = useRef<string>('');
  const lastLayerVersionsRef = useRef<Map<string, number>>(new Map());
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

    const structuralLayerStamp = layers
      .map(
        (l) =>
          `${l.id}:${l.visible ? 1 : 0}:${l.opacity}:${l.fillOpacity}:${l.blendMode}:${l.x}:${l.y}:${l.width}x${l.height}:${l.maskEnabled ? 1 : 0}:${l.clippingMask ? 1 : 0}:${l.groupId ?? ''}:${l.type}:${l.filters.length ? l.filters.map((f) => `${f.filter}${f.enabled ? 1 : 0}${JSON.stringify(f.params)}`).join(',') : ''}:${l.styles && Object.keys(l.styles).length ? JSON.stringify(l.styles) : ''}:${l.adjustment ? JSON.stringify(l.adjustment) : ''}`
      )
      .join('|');
    const versionStamp = layers.map((l) => `${l.id}:${l.contentVersion}`).join('|');
    const transformStamp = isTransforming
      ? `${transformState.target}:${transformState.mode ?? 'free'}:${transformState.layerId}:${transformState.x}:${transformState.y}:${transformState.scaleX}:${transformState.scaleY}:${transformState.rotation}:${transformState.skewX ?? 0}:${transformState.skewY ?? 0}:${Boolean(transformState.originalSnapshot)}:${Boolean(transformState.originalLayerRest)}:${transformState.quad ? transformState.quad.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';') : ''}:${transformState.warpGrid ? `${transformState.warpGrid.cols}x${transformState.warpGrid.rows}:${transformState.warpGrid.points.map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).join(';')}` : ''}`
      : 'none';
    const splitStamp =
      beforeAfterMode === 'split' && beforeSnapshot
        ? `split:${beforeAfterSplit}:${beforeSnapshot.width}x${beforeSnapshot.height}`
        : 'normal';
    const structuralKey = `${doc.id}:${doc.width}x${doc.height}|${activeChannel}|${transformStamp}|${splitStamp}|${structuralLayerStamp}`;
    const compositeKey = `${structuralKey}|${versionStamp}`;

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
      lastStructuralKeyRef.current = '';
      lastLayerVersionsRef.current.clear();
    }

    if (compositeCacheKeyRef.current !== compositeKey) {
      lastPixelChangeRef.current = performance.now();
      const compCtx = compositeCanvas.getContext('2d');
      if (compCtx) {
        let partialDirtyRect: Rect | null = null;
        const canAttemptPartial =
          compositeCacheKeyRef.current !== '' &&
          lastStructuralKeyRef.current === structuralKey &&
          !isTransforming &&
          !(beforeAfterMode === 'split' && beforeSnapshot);

        if (canAttemptPartial) {
          const changedLayers = layers.filter(
            (l) => l.contentVersion !== lastLayerVersionsRef.current.get(l.id)
          );
          if (changedLayers.length > 0) {
            let valid = true;
            let minX = doc.width;
            let minY = doc.height;
            let maxX = 0;
            let maxY = 0;

            for (const l of changedLayers) {
              const hasEnabledFilters = l.filters.some((f) => f.enabled);
              const hasGlobalAlphaStyle = Boolean(l.styles?.innerShadow?.enabled);
              const localDirty = l.consumeViewportDirtyRegion?.() ?? null;
              if (hasEnabledFilters || hasGlobalAlphaStyle || !localDirty) {
                valid = false;
                break;
              }

              const strokePad = l.styles?.stroke?.enabled ? (l.styles.stroke.size || 0) : 0;
              const shadowPad = l.styles?.dropShadow?.enabled
                ? (l.styles.dropShadow.blur || 0) * 2 +
                  Math.abs(l.styles.dropShadow.offsetX || 0) +
                  Math.abs(l.styles.dropShadow.offsetY || 0)
                : 0;
              const glowPad = l.styles?.outerGlow?.enabled ? (l.styles.outerGlow.blur ?? 12) * 2 : 0;
              const pad = strokePad + shadowPad + glowPad + 2;

              const dx0 = Math.max(0, Math.floor(l.x + localDirty.x - pad));
              const dy0 = Math.max(0, Math.floor(l.y + localDirty.y - pad));
              const dx1 = Math.min(doc.width, Math.ceil(l.x + localDirty.x + localDirty.width + pad));
              const dy1 = Math.min(doc.height, Math.ceil(l.y + localDirty.y + localDirty.height + pad));

              if (dx1 > dx0 && dy1 > dy0) {
                minX = Math.min(minX, dx0);
                minY = Math.min(minY, dy0);
                maxX = Math.max(maxX, dx1);
                maxY = Math.max(maxY, dy1);
              }
            }

            if (valid && maxX > minX && maxY > minY) {
              const rw = maxX - minX;
              const rh = maxY - minY;
              if (rw * rh < doc.width * doc.height * 0.65) {
                partialDirtyRect = { x: minX, y: minY, width: rw, height: rh };
              }
            }
          }
        }

        if (partialDirtyRect) {
          Compositor.compositeLayers(layers, compCtx, doc.width, doc.height, true, partialDirtyRect);
        } else if (isTransforming) {
          compCtx.clearRect(0, 0, doc.width, doc.height);
          if (transformState.target === 'selection-content') {
            const activeLayer = layers.find((l) => l.id === transformState.layerId);
            for (const l of layers) {
              if (!l.visible) continue;
              drawWithBlend(compCtx, doc.width, doc.height, l.blendMode, l.opacity, (tCtx) => {
                if (l.id === transformState.layerId && transformState.originalLayerRest) {
                  tCtx.drawImage(transformState.originalLayerRest, l.x, l.y);
                } else {
                  tCtx.drawImage(l.canvas, l.x, l.y);
                }
              });
            }

            if (transformState.originalSnapshot && activeLayer) {
              const snap = transformState.originalSnapshot;
              drawWithBlend(
                compCtx,
                doc.width,
                doc.height,
                activeLayer.blendMode,
                activeLayer.opacity,
                (tCtx) => {
                  const tw = transformState.width * transformState.scaleX;
                  const th = transformState.height * transformState.scaleY;
                  const cx = transformState.x + tw / 2;
                  const cy = transformState.y + th / 2;

                  tCtx.translate(cx, cy);
                  if (transformState.rotation) {
                    tCtx.rotate(transformState.rotation);
                  }
                  tCtx.drawImage(
                    snap,
                    -Math.abs(tw) / 2,
                    -Math.abs(th) / 2,
                    Math.abs(tw),
                    Math.abs(th)
                  );
                }
              );
            }
          } else if (transformState.target === 'selection-bounds') {
            Compositor.compositeLayers(layers, compCtx, doc.width, doc.height, true);
          } else {
            const layersToDraw = layers.map((l) =>
              l.id === transformState.layerId ? { ...l, visible: false } : l
            );
            Compositor.compositeLayers(layersToDraw as unknown as Layer[], compCtx, doc.width, doc.height, true);

            const activeLayer = layers.find((l) => l.id === transformState.layerId);
            const opacity = activeLayer ? activeLayer.opacity : 1;
            const blendMode = activeLayer ? activeLayer.blendMode : 'source-over';
            const previewSrc = transformState.previewSnapshot ?? transformState.originalSnapshot;

            if (
              transformState.mode === 'perspective' &&
              transformState.quad &&
              previewSrc &&
              isConvexQuad(transformState.quad)
            ) {
              try {
                const pCtx = previewSrc.getContext('2d');
                if (pCtx) {
                  const sx = previewSrc.width / Math.max(1, transformState.width);
                  const sy = previewSrc.height / Math.max(1, transformState.height);
                  const scaledQuad = transformState.quad.map((p) => ({
                    x: p.x * sx,
                    y: p.y * sy,
                  })) as Quad;
                  const srcData = pCtx.getImageData(0, 0, previewSrc.width, previewSrc.height).data;
                  const warped = warpPixels(srcData, previewSrc.width, previewSrc.height, scaledQuad);
                  const tmp = createCanvas(warped.width, warped.height);
                  const tmpCtx = tmp.getContext('2d');
                  if (tmpCtx) {
                    const img = tmpCtx.createImageData(warped.width, warped.height);
                    img.data.set(warped.data);
                    tmpCtx.putImageData(img, 0, 0);
                    drawWithBlend(compCtx, doc.width, doc.height, blendMode, opacity, (tCtx) => {
                      tCtx.imageSmoothingEnabled = true;
                      tCtx.imageSmoothingQuality = 'high';
                      tCtx.drawImage(
                        tmp,
                        warped.x / sx,
                        warped.y / sy,
                        warped.width / sx,
                        warped.height / sy
                      );
                    });
                  }
                }
              } catch {
                // Fallback to unwarped snapshot if canvas is tainted
              }
            } else if (
              transformState.mode === 'warp' &&
              transformState.warpGrid &&
              previewSrc
            ) {
              try {
                const pCtx = previewSrc.getContext('2d');
                if (pCtx) {
                  const sx = previewSrc.width / Math.max(1, transformState.width);
                  const sy = previewSrc.height / Math.max(1, transformState.height);
                  const scaledGrid = {
                    cols: transformState.warpGrid.cols,
                    rows: transformState.warpGrid.rows,
                    points: transformState.warpGrid.points.map((p) => ({
                      x: p.x * sx,
                      y: p.y * sy,
                    })),
                  };
                  const srcData = pCtx.getImageData(0, 0, previewSrc.width, previewSrc.height).data;
                  const warped = warpGridPixels(srcData, previewSrc.width, previewSrc.height, scaledGrid, 10);
                  const tmp = createCanvas(warped.width, warped.height);
                  const tmpCtx = tmp.getContext('2d');
                  if (tmpCtx) {
                    const img = tmpCtx.createImageData(warped.width, warped.height);
                    img.data.set(warped.data);
                    tmpCtx.putImageData(img, 0, 0);
                    drawWithBlend(compCtx, doc.width, doc.height, blendMode, opacity, (tCtx) => {
                      tCtx.imageSmoothingEnabled = true;
                      tCtx.imageSmoothingQuality = 'high';
                      tCtx.drawImage(
                        tmp,
                        warped.x / sx,
                        warped.y / sy,
                        warped.width / sx,
                        warped.height / sy
                      );
                    });
                  }
                }
              } catch {
                // Fallback to unwarped snapshot if canvas is tainted
              }
            } else {
              drawWithBlend(compCtx, doc.width, doc.height, blendMode, opacity, (tCtx) => {
                const tw = transformState.width * transformState.scaleX;
                const th = transformState.height * transformState.scaleY;
                const cx = transformState.x + tw / 2;
                const cy = transformState.y + th / 2;

                tCtx.translate(cx, cy);
                if (transformState.rotation) {
                  tCtx.rotate(transformState.rotation);
                }
                if (transformState.skewX || transformState.skewY) {
                  tCtx.transform(
                    1,
                    Math.tan(transformState.skewY || 0),
                    Math.tan(transformState.skewX || 0),
                    1,
                    0,
                    0
                  );
                }
                if (transformState.originalSnapshot) {
                  tCtx.drawImage(
                    transformState.originalSnapshot,
                    -Math.abs(tw) / 2,
                    -Math.abs(th) / 2,
                    Math.abs(tw),
                    Math.abs(th)
                  );
                }
              });
            }
          }
        } else if (beforeAfterMode === 'split' && beforeSnapshot) {
          compCtx.clearRect(0, 0, doc.width, doc.height);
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
            Compositor.compositeLayers(layers, tCtx, doc.width, doc.height, true);
            compCtx.save();
            compCtx.beginPath();
            compCtx.rect(splitDocX, 0, doc.width - splitDocX, doc.height);
            compCtx.clip();
            compCtx.drawImage(splitCanvas, 0, 0);
            compCtx.restore();
          }
        } else {
          Compositor.compositeLayers(layers, compCtx, doc.width, doc.height, true);
        }

        if (isChannelSolo) {
          try {
            const rx = partialDirtyRect ? partialDirtyRect.x : 0;
            const ry = partialDirtyRect ? partialDirtyRect.y : 0;
            const rw = partialDirtyRect ? partialDirtyRect.width : doc.width;
            const rh = partialDirtyRect ? partialDirtyRect.height : doc.height;
            const imgData = compCtx.getImageData(rx, ry, rw, rh);
            const d = imgData.data;
            const chIdx = activeChannel === 'red' ? 0 : activeChannel === 'green' ? 1 : 2;
            for (let i = 0; i < d.length; i += 4) {
              const val = d[i + chIdx];
              d[i] = val;
              d[i + 1] = val;
              d[i + 2] = val;
            }
            compCtx.putImageData(imgData, rx, ry);
          } catch {
            // Fallback if canvas is tainted
          }
        }
      }

      for (const l of layers) {
        l.clearViewportDirtyRegion?.();
      }
      compositeCacheKeyRef.current = compositeKey;
      lastStructuralKeyRef.current = structuralKey;
      const nextVersions = new Map<string, number>();
      for (const l of layers) {
        nextVersions.set(l.id, l.contentVersion);
      }
      lastLayerVersionsRef.current = nextVersions;
    }

    // Shrinking the document in 'high' quality makes the GPU rebuild smaller
    // copies (mipmaps) of the whole image after every change: about 90 ms a
    // frame for a 24 MP photo while painting. While pixels keep changing, shrink
    // with plain smoothing, then redraw sharp once they have been still a moment.
    // Panning and zooming change no pixels and stay sharp.
    const SHARP_AFTER_MS = 200;
    const settling = zoom < 1 && performance.now() - lastPixelChangeRef.current < SHARP_AFTER_MS;
    if (settling) {
      ctx.imageSmoothingQuality = 'low';
      if (sharpTimerRef.current) clearTimeout(sharpTimerRef.current);
      sharpTimerRef.current = setTimeout(() => {
        sharpTimerRef.current = null;
        if (frameRef.current === null) {
          frameRef.current = window.requestAnimationFrame(() => {
            frameRef.current = null;
            paint();
          });
        }
      }, SHARP_AFTER_MS + 20);
    }
    ctx.drawImage(compositeCanvas, 0, 0);
    ctx.imageSmoothingQuality = 'high';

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
  const schedulePaint = useCallback(() => {
    if (frameRef.current !== null) return;
    frameRef.current = window.requestAnimationFrame(() => {
      frameRef.current = null;
      paint();
    });
  }, [paint]);

  // Live previews change pixels many times a second without going through the store.
  useEffect(() => onViewportRepaint(schedulePaint), [schedulePaint]);

  useEffect(() => {
    schedulePaint();
  }, [
    schedulePaint,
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
      if (sharpTimerRef.current) clearTimeout(sharpTimerRef.current);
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
