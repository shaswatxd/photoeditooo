import { shapeBaseName, shapeHasFill } from '../../core/shapeGeometry';
import { CUSTOM_SHAPES } from '../../utils/customShapes';
import React, { useRef, useEffect, useState, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ShapeData } from '../../types/editor';
import { Compositor } from '../../core/Compositor';
import { canInspectLayerForAi, canMutateRasterLayerForAi } from '../../core/ai/layerGuards';
import { notify } from '../common/ToastContainer';
import {
  Shapes,
  Scan,
  FlipHorizontal2,
  FlipVertical2,
  RotateCw,
  RotateCcw,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  Scissors,
  Compass,
  Type,
  Move,
} from 'lucide-react';

/**
 * Lightweight Navigator Mini-Map:
 * Caches the scaled composite thumbnail and only repaints the viewport box when
 * panning/zooming, so dragging inside the mini-map runs at 60fps with zero lag.
 */
const NavigatorMiniMap: React.FC = () => {
  const doc = useEditorStore((s) => s.document);
  const layers = useEditorStore((s) => s.layers);
  const zoom = useEditorStore((s) => s.zoom);
  const pan = useEditorStore((s) => s.pan);
  const setPan = useEditorStore((s) => s.setPan);
  const setZoom = useEditorStore((s) => s.setZoom);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const thumbCacheRef = useRef<HTMLCanvasElement | null>(null);
  const isDraggingRef = useRef(false);

  const maxW = 200;
  const maxH = 104;
  const scale = Math.min(maxW / Math.max(1, doc.width), maxH / Math.max(1, doc.height));
  const thumbW = Math.max(24, Math.round(doc.width * scale));
  const thumbH = Math.max(24, Math.round(doc.height * scale));

  const drawNavigatorOverlay = useCallback(() => {
    const canvas = canvasRef.current;
    const cache = thumbCacheRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, thumbW, thumbH);
    if (cache && cache.width > 0 && cache.height > 0) {
      try {
        ctx.drawImage(cache, 0, 0);
      } catch {}
    }

    // Approximate visible viewport rect in document coordinates
    const vw = typeof window !== 'undefined' ? Math.max(200, window.innerWidth - 320) : 800;
    const vh = typeof window !== 'undefined' ? Math.max(200, window.innerHeight - 100) : 600;
    const visX = (-pan.x / Math.max(0.05, zoom)) * scale;
    const visY = (-pan.y / Math.max(0.05, zoom)) * scale;
    const visW = (vw / Math.max(0.05, zoom)) * scale;
    const visH = (vh / Math.max(0.05, zoom)) * scale;

    ctx.save();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(
      Math.max(0.5, visX),
      Math.max(0.5, visY),
      Math.min(thumbW - 1, Math.max(6, visW)),
      Math.min(thumbH - 1, Math.max(6, visH))
    );
    ctx.restore();
  }, [pan.x, pan.y, zoom, scale, thumbW, thumbH]);

  // Update cached composite thumbnail only when layers or document dimensions change
  useEffect(() => {
    let rafId: number | null = null;
    rafId = requestAnimationFrame(() => {
      if (!thumbCacheRef.current) {
        thumbCacheRef.current = document.createElement('canvas');
      }
      const cache = thumbCacheRef.current;
      cache.width = thumbW;
      cache.height = thumbH;
      const cCtx = cache.getContext('2d');
      if (!cCtx) return;

      cCtx.fillStyle = '#1f2127';
      cCtx.fillRect(0, 0, thumbW, thumbH);

      cCtx.save();
      cCtx.scale(scale, scale);
      try {
        Compositor.compositeLayers(layers, cCtx, doc.width, doc.height, false);
      } catch {
        // Ignore fallback in headless test environments
      }
      cCtx.restore();

      drawNavigatorOverlay();
    });
    return () => {
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [layers, doc.width, doc.height, thumbW, thumbH, scale, drawNavigatorOverlay]);

  useEffect(() => {
    drawNavigatorOverlay();
  }, [drawNavigatorOverlay]);

  const panToMiniMapPoint = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const docX = (clientX - rect.left) / scale;
    const docY = (clientY - rect.top) / scale;
    const vw = typeof window !== 'undefined' ? Math.max(200, window.innerWidth - 320) : 800;
    const vh = typeof window !== 'undefined' ? Math.max(200, window.innerHeight - 100) : 600;
    setPan({
      x: Math.round(vw / 2 - docX * zoom),
      y: Math.round(vh / 2 - docY * zoom),
    });
  };

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between border-b border-pea-border/60 pb-1">
        <span className="flex items-center space-x-1 text-ui-xs font-semibold text-pea-bright">
          <Compass size={11} className="text-pea-accent" />
          <span>Navigator</span>
        </span>
        <div className="flex items-center space-x-1">
          <button
            type="button"
            onClick={() => setZoom(Math.max(0.1, zoom / 1.25))}
            className="px-1 py-0.2 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs text-ui-xs font-mono cursor-pointer"
            title="Zoom out"
          >
            -
          </button>
          <span className="font-mono text-ui-xs text-pea-bright w-9 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            onClick={() => setZoom(Math.min(15, zoom * 1.25))}
            className="px-1 py-0.2 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs text-ui-xs font-mono cursor-pointer"
            title="Zoom in"
          >
            +
          </button>
        </div>
      </div>

      <div className="flex justify-center bg-pea-darkest border border-pea-border rounded-xs p-1.5">
        <canvas
          ref={canvasRef}
          width={thumbW}
          height={thumbH}
          onPointerDown={(e) => {
            isDraggingRef.current = true;
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {}
            panToMiniMapPoint(e.clientX, e.clientY);
          }}
          onPointerMove={(e) => {
            if (!isDraggingRef.current) return;
            panToMiniMapPoint(e.clientX, e.clientY);
          }}
          onPointerUp={(e) => {
            isDraggingRef.current = false;
            try {
              e.currentTarget.releasePointerCapture(e.pointerId);
            } catch {}
          }}
          title="Click or drag to pan viewport"
          className="cursor-crosshair shadow-inner border border-pea-border/50"
        />
      </div>
    </div>
  );
};

export const PropertiesPanel: React.FC = () => {
  const {
    document: doc,
    layers,
    activeLayerId,
    zoom,
    updateShapeLayer,
    commitShapeLayer,
    rasterizeLayer,
    setLayerPosition,
    setLayerOpacity,
    commitLayerOpacity,
    flipLayer,
    rotateLayer90,
    alignLayer,
    startTransform,
    selectSubject,
    removeBackground,
    aiBusy,
    updateTextLayer,
    openTextEditor,
  } = useEditorStore();

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const shape = activeLayer?.type === 'shape' ? activeLayer.shapeData : undefined;
  const textData = activeLayer?.type === 'text' ? activeLayer.textData : undefined;

  const [posX, setPosX] = useState<number>(activeLayer?.x ?? 0);
  const [posY, setPosY] = useState<number>(activeLayer?.y ?? 0);

  const activeX = activeLayer?.x;
  const activeY = activeLayer?.y;
  useEffect(() => {
    if (activeX !== undefined && activeY !== undefined) {
      setPosX(activeX);
      setPosY(activeY);
    }
  }, [activeLayerId, activeX, activeY]);

  const updateShape = (patch: Partial<ShapeData>) => {
    if (!activeLayer) return;
    updateShapeLayer(activeLayer.id, patch);
  };

  const commitShape = () => {
    if (!activeLayer) return;
    commitShapeLayer(activeLayer.id);
  };

  return (
    <div className="flex flex-col h-full text-xs text-pea-text p-3 select-none space-y-3.5 bg-pea-panel overflow-y-auto">
      {/* 1. Vector Shape Properties (shown first when a vector shape is selected) */}
      {activeLayer && shape && (
        <div>
          <span className="flex items-center space-x-1.5 text-ui-xs font-semibold text-pea-bright mb-2 border-b border-pea-border/60 pb-1">
            <Shapes size={11} className="text-sky-400" />
            <span>Shape properties</span>
          </span>

          <div className="flex justify-between text-ui-xs mb-2">
            <span className="font-medium text-pea-bright truncate max-w-[130px]">{activeLayer.name}</span>
            <span className="font-mono text-pea-text/70">
              {activeLayer.width} × {activeLayer.height}
            </span>
          </div>

          <div className="space-y-2 text-ui-xs">
            {shape.kind === 'custom' && (
              <label className="flex items-center justify-between">
                <span className="text-pea-text/70">Shape</span>
                <select
                  aria-label="Custom shape outline"
                  value={shape.customShapeId ?? CUSTOM_SHAPES[0].id}
                  onChange={(e) => {
                    updateShape({ customShapeId: e.target.value });
                    commitShape();
                  }}
                  className="bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright focus:outline-hidden cursor-pointer"
                >
                  {CUSTOM_SHAPES.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            {shapeHasFill(shape.kind) && (
              <label className="flex items-center justify-between">
                <span className="text-pea-text/70">
                  Fill ({shapeBaseName(shape.kind, shape.customShapeId).toLowerCase()})
                </span>
                <input
                  type="color"
                  aria-label="Shape fill color"
                  value={/^#[0-9a-fA-F]{6}$/.test(shape.fill) ? shape.fill : '#3b82f6'}
                  onChange={(e) => updateShape({ fill: e.target.value })}
                  onBlur={commitShape}
                  className="w-8 h-6 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
                />
              </label>
            )}

            <label className="flex items-center justify-between">
              <span className="text-pea-text/70">Stroke</span>
              <input
                type="color"
                aria-label="Shape stroke color"
                value={/^#[0-9a-fA-F]{6}$/.test(shape.stroke) ? shape.stroke : '#1d4ed8'}
                onChange={(e) => updateShape({ stroke: e.target.value })}
                onBlur={commitShape}
                className="w-8 h-6 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
              />
            </label>

            <label className="flex items-center justify-between">
              <span className="text-pea-text/70">Stroke width</span>
              <input
                type="number"
                min={0}
                max={100}
                aria-label="Shape stroke width"
                value={shape.strokeWidth}
                onChange={(e) => updateShape({ strokeWidth: Math.max(0, Number(e.target.value)) })}
                onBlur={commitShape}
                className="w-14 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono focus:outline-hidden"
              />
            </label>

            {shape.kind === 'rect' && (
              <label className="flex items-center justify-between">
                <span className="text-pea-text/70">Corner radius</span>
                <input
                  type="number"
                  min={0}
                  max={500}
                  aria-label="Shape corner radius"
                  value={shape.cornerRadius ?? 0}
                  onChange={(e) => updateShape({ cornerRadius: Math.max(0, Number(e.target.value)) })}
                  onBlur={commitShape}
                  className="w-14 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono focus:outline-hidden"
                />
              </label>
            )}

            <div className="flex justify-between text-ui-xs text-pea-text/60 pt-1">
              <span>Position</span>
              <span className="font-mono">
                {activeLayer.x}, {activeLayer.y}
              </span>
            </div>

            <button
              type="button"
              onClick={() => rasterizeLayer(activeLayer.id)}
              className="w-full px-2 py-1.5 rounded-xs bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white text-ui-xs transition-colors cursor-pointer"
            >
              Rasterize shape
            </button>
          </div>
        </div>
      )}

      {/* 2. Inline Text Layer Quick Properties */}
      {activeLayer && textData && (
        <div>
          <span className="flex items-center space-x-1.5 text-ui-xs font-semibold text-pea-bright mb-2 border-b border-pea-border/60 pb-1">
            <Type size={11} className="text-amber-400" />
            <span>Typography properties</span>
          </span>
          <div className="space-y-2 text-ui-xs">
            <input
              type="text"
              value={textData.text}
              onChange={(e) => updateTextLayer(activeLayer.id, { text: e.target.value })}
              placeholder="Layer text..."
              className="w-full bg-pea-darkest border border-pea-border px-2 py-1 text-pea-bright rounded-2xs text-xs focus:outline-hidden"
            />
            <div className="flex items-center justify-between space-x-2">
              <label className="flex items-center space-x-1">
                <span className="text-pea-text/70">Size:</span>
                <input
                  type="number"
                  min={6}
                  max={300}
                  value={textData.fontSize}
                  onChange={(e) => {
                    const sz = Math.max(6, Number(e.target.value));
                    updateTextLayer(activeLayer.id, { fontSize: sz, lineHeight: Math.round(sz * 1.25) });
                  }}
                  className="w-14 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs"
                />
              </label>
              <label className="flex items-center space-x-1">
                <span className="text-pea-text/70">Color:</span>
                <input
                  type="color"
                  value={/^#[0-9a-fA-F]{6}$/.test(textData.color) ? textData.color : '#ffffff'}
                  onChange={(e) => updateTextLayer(activeLayer.id, { color: e.target.value })}
                  className="w-6 h-5 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
                />
              </label>
            </div>
            <button
              type="button"
              onClick={() => openTextEditor(activeLayer.id)}
              className="w-full px-2 py-1 rounded-xs bg-pea-hover hover:bg-pea-accent hover:text-white text-pea-bright text-ui-xs transition-colors cursor-pointer"
            >
              Open text editor...
            </button>
          </div>
        </div>
      )}

      {/* 3. Selected Layer Interactive Transform & Alignment */}
      <div>
        <span className="block text-ui-xs font-semibold text-pea-bright mb-2 border-b border-pea-border/60 pb-1">
          Selected layer
        </span>
        {activeLayer ? (
          <div className="space-y-2.5 text-ui-xs">
            <div className="flex justify-between items-center">
              <span className="text-pea-text/70">Layer:</span>
              <span className="font-medium text-pea-bright truncate max-w-[125px]">{activeLayer.name}</span>
            </div>

            {/* Interactive X / Y Coordinates */}
            <div className="grid grid-cols-2 gap-1.5">
              <label className="flex items-center justify-between bg-pea-darkest border border-pea-border rounded-2xs px-1.5 py-0.5">
                <span className="text-pea-text/60 font-mono text-ui-xs">X</span>
                <input
                  type="number"
                  disabled={activeLayer.locked || activeLayer.lockPosition}
                  value={posX}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setPosX(v);
                    setLayerPosition(activeLayer.id, v, posY, false);
                  }}
                  onBlur={() => setLayerPosition(activeLayer.id, posX, posY, true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setLayerPosition(activeLayer.id, posX, posY, true);
                  }}
                  className="w-14 bg-transparent text-right font-mono text-pea-bright text-ui-xs focus:outline-hidden disabled:opacity-50"
                />
              </label>
              <label className="flex items-center justify-between bg-pea-darkest border border-pea-border rounded-2xs px-1.5 py-0.5">
                <span className="text-pea-text/60 font-mono text-ui-xs">Y</span>
                <input
                  type="number"
                  disabled={activeLayer.locked || activeLayer.lockPosition}
                  value={posY}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setPosY(v);
                    setLayerPosition(activeLayer.id, posX, v, false);
                  }}
                  onBlur={() => setLayerPosition(activeLayer.id, posX, posY, true)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') setLayerPosition(activeLayer.id, posX, posY, true);
                  }}
                  className="w-14 bg-transparent text-right font-mono text-pea-bright text-ui-xs focus:outline-hidden disabled:opacity-50"
                />
              </label>
            </div>

            <div className="flex justify-between">
              <span className="text-pea-text/70">Size:</span>
              <span className="font-mono">{activeLayer.width} × {activeLayer.height} px</span>
            </div>

            <div className="flex justify-between items-center">
              <span className="text-pea-text/70">Opacity:</span>
              <div className="flex items-center space-x-1.5">
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(activeLayer.opacity * 100)}
                  onChange={(e) => setLayerOpacity(activeLayer.id, Number(e.target.value) / 100)}
                  onMouseUp={() => commitLayerOpacity(activeLayer.id)}
                  onTouchEnd={() => commitLayerOpacity(activeLayer.id)}
                  className="w-20 accent-pea-accent cursor-pointer"
                />
                <span className="font-mono w-8 text-right text-pea-bright">
                  {Math.round(activeLayer.opacity * 100)}%
                </span>
              </div>
            </div>

            {/* Quick Transform & Flip Bar */}
            <div className="pt-1">
              <span className="text-ui-xs text-pea-text/60 block mb-1">Quick transform & align</span>
              <div className="grid grid-cols-5 gap-1">
                <button
                  type="button"
                  disabled={activeLayer.locked}
                  onClick={() => flipLayer('horizontal', activeLayer.id)}
                  title="Flip layer horizontal"
                  className="p-1.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs flex items-center justify-center text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-40"
                >
                  <FlipHorizontal2 size={12} />
                </button>
                <button
                  type="button"
                  disabled={activeLayer.locked}
                  onClick={() => flipLayer('vertical', activeLayer.id)}
                  title="Flip layer vertical"
                  className="p-1.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs flex items-center justify-center text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-40"
                >
                  <FlipVertical2 size={12} />
                </button>
                <button
                  type="button"
                  disabled={activeLayer.locked}
                  onClick={() => rotateLayer90(false, activeLayer.id)}
                  title="Rotate 90° counterclockwise"
                  className="p-1.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs flex items-center justify-center text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-40"
                >
                  <RotateCcw size={12} />
                </button>
                <button
                  type="button"
                  disabled={activeLayer.locked}
                  onClick={() => rotateLayer90(true, activeLayer.id)}
                  title="Rotate 90° clockwise"
                  className="p-1.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs flex items-center justify-center text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-40"
                >
                  <RotateCw size={12} />
                </button>
                <button
                  type="button"
                  disabled={activeLayer.locked}
                  onClick={() => startTransform()}
                  title="Free transform (Ctrl+Alt+T)"
                  className="p-1.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs flex items-center justify-center text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-40"
                >
                  <Move size={12} />
                </button>
              </div>

              <div className="grid grid-cols-6 gap-1 mt-1">
                <button
                  type="button"
                  disabled={activeLayer.locked}
                  onClick={() => alignLayer('left')}
                  title="Align left"
                  className="p-1 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs flex items-center justify-center text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-40"
                >
                  <AlignStartHorizontal size={11} />
                </button>
                <button
                  type="button"
                  disabled={activeLayer.locked}
                  onClick={() => alignLayer('center-h')}
                  title="Align center horizontally"
                  className="p-1 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs flex items-center justify-center text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-40"
                >
                  <AlignCenterHorizontal size={11} />
                </button>
                <button
                  type="button"
                  disabled={activeLayer.locked}
                  onClick={() => alignLayer('right')}
                  title="Align right"
                  className="p-1 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs flex items-center justify-center text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-40"
                >
                  <AlignEndHorizontal size={11} />
                </button>
                <button
                  type="button"
                  disabled={activeLayer.locked}
                  onClick={() => alignLayer('top')}
                  title="Align top"
                  className="p-1 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs flex items-center justify-center text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-40"
                >
                  <AlignStartVertical size={11} />
                </button>
                <button
                  type="button"
                  disabled={activeLayer.locked}
                  onClick={() => alignLayer('center-v')}
                  title="Align center vertically"
                  className="p-1 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs flex items-center justify-center text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-40"
                >
                  <AlignCenterVertical size={11} />
                </button>
                <button
                  type="button"
                  disabled={activeLayer.locked}
                  onClick={() => alignLayer('bottom')}
                  title="Align bottom"
                  className="p-1 bg-pea-darkest hover:bg-pea-hover border border-pea-border rounded-2xs flex items-center justify-center text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-40"
                >
                  <AlignEndVertical size={11} />
                </button>
              </div>
            </div>

            {/* 1-Click Subject & Mask Actions */}
            <div className="pt-1">
              <span className="text-ui-xs text-pea-text/60 block mb-1">Subject &amp; masking</span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={aiBusy || !canInspectLayerForAi(activeLayer)}
                  title={
                    canInspectLayerForAi(activeLayer)
                      ? 'Select the main subject of the image automatically'
                      : 'Pick an image layer first. This does not work on groups or adjustment layers'
                  }
                  onClick={async () => {
                    if (aiBusy || !canInspectLayerForAi(activeLayer)) return;
                    notify('Finding the subject…', 'info', 2000);
                    const ok = await selectSubject();
                    if (ok) notify('Subject selected', 'success');
                    else notify('No clear subject found to select', 'warn');
                  }}
                  className="px-2 py-1 rounded-2xs bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright text-ui-xs font-medium flex items-center justify-center space-x-1 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Scan size={10} className="text-sky-400" />
                  <span>Select subject</span>
                </button>
                <button
                  type="button"
                  disabled={aiBusy || !canMutateRasterLayerForAi(activeLayer)}
                  title={
                    canMutateRasterLayerForAi(activeLayer)
                      ? 'Cut out the subject and remove the background of this layer'
                      : 'Pick an unlocked image layer first'
                  }
                  onClick={async () => {
                    if (aiBusy || !canMutateRasterLayerForAi(activeLayer)) return;
                    notify('Removing background…', 'info', 2000);
                    const ok = await removeBackground();
                    if (ok) notify('Background removed', 'success');
                    else notify('No clear subject found to cut out', 'warn');
                  }}
                  className="px-2 py-1 rounded-2xs bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright text-ui-xs font-medium flex items-center justify-center space-x-1 cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <Scissors size={10} className="text-pea-text" />
                  <span>Remove background</span>
                </button>
              </div>
            </div>

            <div className="flex justify-between pt-0.5">
              <span className="text-pea-text/70">Status:</span>
              <span className={activeLayer.locked ? 'text-amber-400' : 'text-emerald-400'}>
                {activeLayer.locked ? 'Locked' : 'Unlocked'}
              </span>
            </div>
          </div>
        ) : (
          <span className="text-ui-xs italic text-pea-text/50">No active layer</span>
        )}
      </div>

      {/* 4. Navigator Mini-Map */}
      <NavigatorMiniMap />

      {/* 5. Document Properties */}
      <div>
        <span className="block text-ui-xs font-semibold text-pea-bright mb-2 border-b border-pea-border/60 pb-1">
          Document details
        </span>
        <div className="space-y-1.5 text-ui-xs">
          <div className="flex justify-between">
            <span className="text-pea-text/70">Name:</span>
            <span className="font-medium text-pea-bright truncate max-w-[120px]">{doc.name}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-pea-text/70">Dimensions:</span>
            <span className="font-mono">{doc.width} × {doc.height} px</span>
          </div>
          <div className="flex justify-between">
            <span className="text-pea-text/70">Current zoom:</span>
            <span className="font-mono text-pea-bright">{Math.round(zoom * 100)}%</span>
          </div>
        </div>
      </div>
    </div>
  );
};
