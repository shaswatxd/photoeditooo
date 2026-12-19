import React, { useState, useRef, useEffect, useEffectEvent } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { LiquifyMesh, LiquifyToolType, LiquifyBrush, LiquifyRect } from '../../core/tools/LiquifyEngine';
import { notify } from '../common/ToastContainer';
import {
  X,
  RotateCcw,
  Undo2,
  Redo2,
  Grid,
  Shield,
  Move,
  RotateCw,
  Shrink,
  Expand,
  Sparkles,
  ArrowLeftRight,
} from 'lucide-react';

import { EscapeToCancel } from '../common/EscapeToCancel';
/** Tools that keep working while the pointer is held still, like Photoshop's. */
const TIMED_TOOLS = new Set<LiquifyToolType>([
  'reconstruct',
  'smooth',
  'twirl-cw',
  'twirl-ccw',
  'pucker',
  'bloat',
  'freeze',
  'thaw',
]);

const TOOL_KEYS: Record<string, LiquifyToolType> = {
  w: 'forward-warp',
  r: 'reconstruct',
  s: 'smooth',
  c: 'twirl-cw',
  p: 'pucker',
  b: 'bloat',
  o: 'push-left',
  f: 'freeze',
  t: 'thaw',
};

const toolTitle = (id: LiquifyToolType, label: string): string => {
  const key = Object.keys(TOOL_KEYS).find((k) => TOOL_KEYS[k] === id);
  return key ? `${label} (${key.toUpperCase()})` : label;
};

const PREVIEW_MAX_EDGE = 1024;
const APPLY_STRIP_ROWS = 256;

const buildSelectionKeepMask = (
  selectionMask: ReturnType<typeof useEditorStore.getState>['selectionMask'],
  docW: number,
  docH: number,
  layerX: number,
  layerY: number,
  layerW: number,
  layerH: number,
  targetW: number,
  targetH: number
): Uint8Array | null => {
  if (!selectionMask.hasSelection()) return null;
  const mask = selectionMask.getMaskData(docW, docH);
  const keep = new Uint8Array(targetW * targetH);
  const ox = Math.round(layerX);
  const oy = Math.round(layerY);
  const scaleX = layerW / Math.max(1, targetW);
  const scaleY = layerH / Math.max(1, targetH);

  for (let y = 0; y < targetH; y++) {
    const docY = Math.round(y * scaleY) + oy;
    if (docY < 0 || docY >= docH) continue;
    const docRow = docY * docW;
    const keepRow = y * targetW;
    for (let x = 0; x < targetW; x++) {
      const docX = Math.round(x * scaleX) + ox;
      if (docX >= 0 && docX < docW) keep[keepRow + x] = mask[docRow + docX];
    }
  }
  return keep;
};

const unionRect = (a: LiquifyRect | null, b: LiquifyRect): LiquifyRect =>
  a
    ? {
        x0: Math.min(a.x0, b.x0),
        y0: Math.min(a.y0, b.y0),
        x1: Math.max(a.x1, b.x1),
        y1: Math.max(a.y1, b.y1),
      }
    : { ...b };

export const LiquifyModal: React.FC = () => {
  const modalOpen = useEditorStore((state) => state.modalOpen);
  const openModal = useEditorStore((state) => state.openModal);
  const layers = useEditorStore((state) => state.layers);
  const activeLayerId = useEditorStore((state) => state.activeLayerId);
  const pushHistory = useEditorStore((state) => state.pushHistory);

  const activeLayer = layers.find((l) => l.id === activeLayerId);

  // Tools & Brush options
  const [selectedTool, setSelectedTool] = useState<LiquifyToolType>('forward-warp');
  const [brush, setBrush] = useState<LiquifyBrush>({
    size: 64,
    density: 50,
    pressure: 50,
  });
  const [maxBrushSize, setMaxBrushSize] = useState(250);
  const [showMesh, setShowMesh] = useState(false);
  const [showFreeze, setShowFreeze] = useState(true);
  // Bumped when the undo stacks change, so the Undo/Redo buttons re-enable.
  const [, setHistoryVersion] = useState(0);
  const bumpHistory = () => setHistoryVersion((v) => v + 1);

  // Mesh & Canvas references
  const meshRef = useRef<LiquifyMesh | null>(null);
  const undoStackRef = useRef<LiquifyMesh[]>([]);
  const redoStackRef = useRef<LiquifyMesh[]>([]);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceImageRef = useRef<ImageData | null>(null);
  const destImageRef = useRef<ImageData | null>(null);
  /** Layer-sized selection mask, or null to warp the whole layer. */
  const keepMaskRef = useRef<Uint8Array | null>(null);

  const isDraggingRef = useRef(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const cursorRef = useRef<{ x: number; y: number } | null>(null);
  /** Canvas pixels per screen pixel, so the cursor ring stays visible when scaled down. */
  const pixelScaleRef = useRef(1);
  const dirtyRef = useRef<LiquifyRect | null>(null);
  const overlayDirtyRef = useRef(false);
  const rafRef = useRef<number | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  // The animation frame reads these, so it always sees the current values.
  const toolRef = useRef(selectedTool);
  const brushRef = useRef(brush);
  const viewRef = useRef({ showMesh, showFreeze });
  toolRef.current = selectedTool;
  brushRef.current = brush;
  viewRef.current = { showMesh, showFreeze };

  const drawOverlay = () => {
    const overlay = overlayCanvasRef.current;
    const mesh = meshRef.current;
    if (!overlay || !mesh) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, overlay.width, overlay.height);

    if (viewRef.current.showFreeze) {
      for (let r = 0; r < mesh.rows; r++) {
        for (let c = 0; c < mesh.cols; c++) {
          const f = mesh.freeze[r * mesh.cols + c];
          if (f > 0.05) {
            ctx.fillStyle = `rgba(239, 68, 68, ${f * 0.45})`;
            ctx.fillRect(
              c * mesh.spacing - mesh.spacing / 2,
              r * mesh.spacing - mesh.spacing / 2,
              mesh.spacing,
              mesh.spacing
            );
          }
        }
      }
    }

    if (viewRef.current.showMesh) {
      mesh.drawMeshOverlay(ctx);
    }

    const cursor = cursorRef.current;
    if (cursor) {
      const { size, density } = brushRef.current;
      const px = pixelScaleRef.current;
      ctx.beginPath();
      ctx.arc(cursor.x, cursor.y, size / 2, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.6)';
      ctx.lineWidth = 3 * px;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5 * px;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cursor.x, cursor.y, (size / 2) * (density / 100), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = px;
      ctx.stroke();
    }
  };

  /** Re-warps only the changed area and copies just that area to the preview. */
  const flushWarp = () => {
    const mesh = meshRef.current;
    const src = sourceImageRef.current;
    const dst = destImageRef.current;
    const dirty = dirtyRef.current;
    dirtyRef.current = null;
    if (!mesh || !src || !dst || !dirty) return;
    const x0 = Math.max(0, Math.floor(dirty.x0));
    const y0 = Math.max(0, Math.floor(dirty.y0));
    const x1 = Math.min(dst.width, Math.ceil(dirty.x1));
    const y1 = Math.min(dst.height, Math.ceil(dirty.y1));
    if (x1 <= x0 || y1 <= y0) return;
    mesh.renderWarp(src, dst, { x0, y0, x1, y1 }, keepMaskRef.current ?? undefined);
    previewCanvasRef.current
      ?.getContext('2d')
      ?.putImageData(dst, 0, 0, x0, y0, x1 - x0, y1 - y0);
  };

  /** Stamps a held tool along the path since the last frame, at least once. */
  const stampTimedTool = () => {
    const mesh = meshRef.current;
    const pos = cursorRef.current;
    if (!mesh || !pos) return;
    const tool = toolRef.current;
    const b = brushRef.current;
    const from = lastPosRef.current ?? pos;
    const dist = Math.hypot(pos.x - from.x, pos.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / Math.max(2, b.size / 4)));
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = from.x + (pos.x - from.x) * t;
      const y = from.y + (pos.y - from.y) * t;
      const area = mesh.applyBrush(tool, x, y, 0, 0, b);
      if (tool !== 'freeze' && tool !== 'thaw') {
        dirtyRef.current = unionRect(dirtyRef.current, area);
      }
    }
    lastPosRef.current = { ...pos };
    overlayDirtyRef.current = true;
  };

  const frame = () => {
    rafRef.current = null;
    const holding = isDraggingRef.current && TIMED_TOOLS.has(toolRef.current);
    if (holding) stampTimedTool();
    flushWarp();
    if (overlayDirtyRef.current) {
      overlayDirtyRef.current = false;
      drawOverlay();
    }
    if (holding) schedule();
  };

  const schedule = () => {
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(frame);
  };

  const redrawAll = () => {
    const src = sourceImageRef.current;
    if (src) dirtyRef.current = { x0: 0, y0: 0, x1: src.width, y1: src.height };
    overlayDirtyRef.current = true;
    schedule();
  };

  // Initialize Liquify workspace on modal open
  useEffect(() => {
    if (modalOpen !== 'liquify' || !activeLayer) return;

    const close = (message: string) => {
      notify(message, 'error');
      openModal(null);
    };
    if (activeLayer.locked) {
      close('This layer is locked. Unlock it to use Liquify.');
      return;
    }
    if (activeLayer.type === 'group' || activeLayer.type === 'adjustment') {
      close('Liquify works on a layer with pixels. Select an image layer.');
      return;
    }
    if (activeLayer.type !== 'raster') {
      close('Rasterize this layer before using Liquify.');
      return;
    }

    const w = activeLayer.width;
    const h = activeLayer.height;
    const scale = Math.min(1, PREVIEW_MAX_EDGE / Math.max(w, h));
    const pw = Math.max(1, Math.round(w * scale));
    const ph = Math.max(1, Math.round(h * scale));

    // Use cell spacing of 8px in preview space (~128px grid) to keep memory minimal on large images.
    const mesh = new LiquifyMesh(pw, ph, 8);
    meshRef.current = mesh;
    undoStackRef.current = [mesh.clone()];
    redoStackRef.current = [];

    // Brush sizes live in preview pixels so big photos get smooth, proportional coverage.
    const longSide = Math.max(pw, ph);
    const maxSize = Math.min(600, Math.max(200, Math.round(longSide / 2)));
    setMaxBrushSize(maxSize);
    setBrush((b) => ({
      ...b,
      size: Math.min(maxSize, Math.max(20, Math.round(longSide / 12))),
    }));

    const { selectionMask, document: doc } = useEditorStore.getState();
    keepMaskRef.current = buildSelectionKeepMask(
      selectionMask,
      doc.width,
      doc.height,
      activeLayer.x,
      activeLayer.y,
      w,
      h,
      pw,
      ph
    );

    const previewCanvas = previewCanvasRef.current;
    const overlayCanvas = overlayCanvasRef.current;
    if (previewCanvas && overlayCanvas) {
      previewCanvas.width = pw;
      previewCanvas.height = ph;
      overlayCanvas.width = pw;
      overlayCanvas.height = ph;

      const pctx = previewCanvas.getContext('2d');
      if (pctx) {
        pctx.clearRect(0, 0, pw, ph);
        pctx.imageSmoothingEnabled = true;
        pctx.imageSmoothingQuality = 'high';
        pctx.drawImage(activeLayer.canvas, 0, 0, w, h, 0, 0, pw, ph);
        const src = pctx.getImageData(0, 0, pw, ph);
        sourceImageRef.current = src;
        const dst = pctx.createImageData(pw, ph);
        dst.data.set(src.data);
        destImageRef.current = dst;
      }
    }
    bumpHistory();

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
      sourceImageRef.current = null;
      destImageRef.current = null;
      keepMaskRef.current = null;
      meshRef.current = null;
      undoStackRef.current = [];
      redoStackRef.current = [];
      try {
        if (previewCanvas) {
          previewCanvas.width = 0;
          previewCanvas.height = 0;
        }
        if (overlayCanvas) {
          overlayCanvas.width = 0;
          overlayCanvas.height = 0;
        }
      } catch {}
    };
  }, [modalOpen, activeLayer, openModal]);

  // Redraw the overlay when a view option or the brush changes. The frame reads
  // the current values through refs, so the redraw itself is not reactive.
  const requestOverlayRedraw = useEffectEvent(() => {
    overlayDirtyRef.current = true;
    schedule();
  });
  useEffect(() => {
    requestOverlayRedraw();
  }, [showMesh, showFreeze, brush]);

  const toLayerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / rect.width;
    const scaleY = e.currentTarget.height / rect.height;
    pixelScaleRef.current = Math.max(scaleX, scaleY);
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  // Pointer event handlers on the workspace canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!meshRef.current || e.button > 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const pos = toLayerPos(e);

    isDraggingRef.current = true;
    lastPosRef.current = pos;
    cursorRef.current = pos;

    overlayDirtyRef.current = true;
    schedule();
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const pos = toLayerPos(e);
    cursorRef.current = pos;
    overlayDirtyRef.current = true;

    const mesh = meshRef.current;
    if (isDraggingRef.current && mesh && lastPosRef.current && !TIMED_TOOLS.has(toolRef.current)) {
      const deltaX = pos.x - lastPosRef.current.x;
      const deltaY = pos.y - lastPosRef.current.y;
      lastPosRef.current = pos;
      const area = mesh.applyBrush(toolRef.current, pos.x, pos.y, deltaX, deltaY, brushRef.current);
      dirtyRef.current = unionRect(dirtyRef.current, area);
    }
    // Held tools stamp in the animation frame, following the cursor.
    schedule();
  };

  /** The undo stack holds the state after each step; its top is the current mesh. */
  const recordStep = () => {
    if (!meshRef.current) return;
    undoStackRef.current.push(meshRef.current.clone());
    if (undoStackRef.current.length > 26) undoStackRef.current.shift();
    redoStackRef.current = [];
    bumpHistory();
  };

  const handlePointerUp = () => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    lastPosRef.current = null;
    recordStep();
  };

  const handlePointerLeave = (e: React.PointerEvent<HTMLCanvasElement>) => {
    // A captured drag keeps going outside the canvas; only hide the idle cursor.
    if (isDraggingRef.current && e.currentTarget.hasPointerCapture(e.pointerId)) return;
    cursorRef.current = null;
    overlayDirtyRef.current = true;
    schedule();
  };

  // Undo / Redo actions
  const handleUndo = () => {
    if (isDraggingRef.current || undoStackRef.current.length <= 1 || !meshRef.current) return;
    const current = undoStackRef.current.pop()!;
    redoStackRef.current.push(current);
    const prev = undoStackRef.current[undoStackRef.current.length - 1];
    meshRef.current = prev.clone();
    bumpHistory();
    redrawAll();
  };

  const handleRedo = () => {
    if (isDraggingRef.current || redoStackRef.current.length === 0 || !meshRef.current) return;
    const next = redoStackRef.current.pop()!;
    undoStackRef.current.push(next.clone());
    meshRef.current = next.clone();
    bumpHistory();
    redrawAll();
  };

  const handleReconstructAll = () => {
    if (!meshRef.current) return;
    meshRef.current.reset();
    recordStep();
    redrawAll();
  };

  const handleClearFreeze = () => {
    if (!meshRef.current) return;
    meshRef.current.resetFreeze();
    recordStep();
    overlayDirtyRef.current = true;
    schedule();
  };

  // Keyboard: the editor's own shortcuts are paused while a dialog is open.
  const keyActionsRef = useRef({ handleUndo, handleRedo });
  keyActionsRef.current = { handleUndo, handleRedo };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target instanceof HTMLTextAreaElement ||
        (target instanceof HTMLInputElement && target.type !== 'range' && target.type !== 'checkbox')
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) keyActionsRef.current.handleRedo();
        else keyActionsRef.current.handleUndo();
        return;
      }
      if (ctrl && key === 'y') {
        e.preventDefault();
        keyActionsRef.current.handleRedo();
        return;
      }
      if (ctrl || e.altKey) return;
      if (key === '[' || key === ']') {
        e.preventDefault();
        setBrush((b) => {
          const step = Math.max(2, Math.round(b.size * 0.1));
          const size = key === ']' ? b.size + step : b.size - step;
          return { ...b, size: Math.max(10, Math.min(maxBrushSize, size)) };
        });
        return;
      }
      const tool = TOOL_KEYS[key];
      if (tool) {
        e.preventDefault();
        setSelectedTool(tool);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [maxBrushSize]);

  if (modalOpen !== 'liquify') return null;

  // Commit Liquify to layer
  const handleApply = () => {
    const mesh = meshRef.current;
    const src = sourceImageRef.current;
    const dst = destImageRef.current;
    if (!activeLayer || !mesh || !src || !dst) return;

    const changed = mesh.dx.some((v) => v !== 0) || mesh.dy.some((v) => v !== 0);
    if (!changed) {
      openModal(null);
      return;
    }
    setIsApplying(true);

    try {
      const w = activeLayer.width;
      const h = activeLayer.height;
      const lctx = activeLayer.canvas.getContext('2d');
      if (lctx) {
        if (w === mesh.width && h === mesh.height) {
          // Small layer (<= 1024px): preview is already 1:1 with layer resolution.
          mesh.renderWarp(src, dst, undefined, keepMaskRef.current ?? undefined);
          lctx.putImageData(dst, 0, 0);
        } else {
          // Large layer: drop preview buffers first, then warp directly in 256px strips
          // from one full-res source snapshot so memory peaks around ~1x instead of 4x+.
          sourceImageRef.current = null;
          destImageRef.current = null;
          keepMaskRef.current = null;

          const { selectionMask, document: doc } = useEditorStore.getState();
          const keepFull = buildSelectionKeepMask(
            selectionMask,
            doc.width,
            doc.height,
            activeLayer.x,
            activeLayer.y,
            w,
            h,
            w,
            h
          );
          const fullSrc = lctx.getImageData(0, 0, w, h);
          const stripRows = Math.min(APPLY_STRIP_ROWS, h);
          const stripDst = lctx.createImageData(w, stripRows);
          for (let y0 = 0; y0 < h; y0 += APPLY_STRIP_ROWS) {
            const y1 = Math.min(h, y0 + APPLY_STRIP_ROWS);
            mesh.renderScaledStrip(fullSrc, stripDst, y0, y1, keepFull ?? undefined);
            lctx.putImageData(stripDst, 0, y0, 0, 0, w, y1 - y0);
          }
        }
        activeLayer.invalidateRenderCache();
        useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
        pushHistory('Liquify & warp');
        notify('Liquify adjustments applied successfully', 'success');
      }
      openModal(null);
    } catch (err: unknown) {
      notify(`Liquify failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
    } finally {
      setIsApplying(false);
    }
  };

  const tools: { id: LiquifyToolType; label: string; icon: React.ReactNode }[] = [
    { id: 'forward-warp', label: 'Forward warp', icon: <Move size={13} /> },
    { id: 'reconstruct', label: 'Reconstruct', icon: <RotateCcw size={13} /> },
    { id: 'smooth', label: 'Smooth', icon: <Sparkles size={13} /> },
    { id: 'twirl-cw', label: 'Twirl right', icon: <RotateCw size={13} /> },
    { id: 'twirl-ccw', label: 'Twirl left', icon: <RotateCcw size={13} /> },
    { id: 'pucker', label: 'Pucker', icon: <Shrink size={13} /> },
    { id: 'bloat', label: 'Bloat', icon: <Expand size={13} /> },
    { id: 'push-left', label: 'Push left', icon: <ArrowLeftRight size={13} /> },
    { id: 'freeze', label: 'Freeze mask', icon: <Shield size={13} /> },
    { id: 'thaw', label: 'Thaw mask', icon: <Shield size={13} className="text-red-400" /> },
  ];

  return (
    <div className="fixed inset-0 z-modal flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 select-none animate-backdrop-enter">
      <EscapeToCancel onEscape={() => openModal(null)} />
      <div role="dialog" aria-modal="true" aria-label="Liquify and warp" className="bg-pea-panel border border-pea-border shadow-2xl rounded-sm w-[900px] max-w-[96vw] max-h-[92dvh] md:h-[600px] flex flex-col text-pea-text overflow-hidden">
        {/* Header */}
        <div className="h-9 px-3 bg-pea-darker border-b border-pea-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Move size={14} className="text-pea-accent" />
            <span className="text-xs font-semibold text-pea-bright tracking-wide">
              Liquify
            </span>
          </div>
          <div className="flex items-center space-x-2">
            <button
              onClick={handleUndo}
              disabled={undoStackRef.current.length <= 1}
              className="p-1 text-pea-text/70 hover:text-pea-bright disabled:opacity-30"
              title="Undo (Ctrl+Z)"
            >
              <Undo2 size={13} />
            </button>
            <button
              onClick={handleRedo}
              disabled={redoStackRef.current.length === 0}
              className="p-1 text-pea-text/70 hover:text-pea-bright disabled:opacity-30"
              title="Redo (Ctrl+Shift+Z)"
            >
              <Redo2 size={13} />
            </button>
            <button
              type="button"
              aria-label="Close liquify"
              onClick={() => openModal(null)}
              className="text-pea-text/60 hover:text-pea-bright p-1 cursor-pointer"
            >
              <X size={15} />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
          {/* Left Canvas Viewport */}
          <div className="flex-1 bg-pea-darkest flex items-center justify-center relative p-3 overflow-hidden">
            <div className="relative shadow-2xl border border-pea-border max-w-full max-h-full">
              <canvas ref={previewCanvasRef} className="block max-w-full max-h-[500px] object-contain" />
              <canvas
                ref={overlayCanvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onPointerLeave={handlePointerLeave}
                className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
              />
            </div>
          </div>

          {/* Right Toolbar & Properties */}
          <div className="w-full md:w-72 flex flex-col flex-1 md:flex-none min-h-0 bg-pea-panel border-l border-pea-border">
            <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
              {/* Tool Selection */}
              <div className="space-y-1">
                <div className="text-ui-xs font-bold text-pea-bright">
                  Warp tools
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {tools.map((t) => {
                    const isSel = selectedTool === t.id;
                    return (
                      <button
                        key={t.id}
                        type="button"
                        title={toolTitle(t.id, t.label)}
                        onClick={() => setSelectedTool(t.id)}
                        className={`px-2 py-1 text-xs text-left rounded-xs transition-colors truncate border flex items-center space-x-1.5 cursor-pointer ${
                          isSel
                            ? 'bg-pea-accent/20 border-pea-accent text-pea-bright font-medium'
                            : 'bg-pea-darker border-pea-border/50 hover:bg-pea-hover text-pea-text'
                        }`}
                      >
                        {t.icon}
                        <span className="truncate">{t.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Brush Options */}
              <div className="space-y-1.5 pt-2 border-t border-pea-border/50">
                <div className="text-ui-xs font-bold text-pea-bright">
                  Brush parameters
                </div>

                {/* Size */}
                <label className="flex flex-col space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Size:</span>
                    <span className="font-mono text-pea-bright">{brush.size} px</span>
                  </div>
                  <input
                    type="range"
                    min={10}
                    max={maxBrushSize}
                    value={brush.size}
                    onChange={(e) =>
                      setBrush((b) => ({ ...b, size: Number(e.target.value) }))
                    }
                    className="accent-pea-accent cursor-pointer"
                  />
                </label>

                {/* Density */}
                <label className="flex flex-col space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Density:</span>
                    <span className="font-mono text-pea-bright">{brush.density}%</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={brush.density}
                    onChange={(e) =>
                      setBrush((b) => ({ ...b, density: Number(e.target.value) }))
                    }
                    className="accent-pea-accent cursor-pointer"
                  />
                </label>

                {/* Pressure */}
                <label className="flex flex-col space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Pressure:</span>
                    <span className="font-mono text-pea-bright">{brush.pressure}%</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={100}
                    value={brush.pressure}
                    onChange={(e) =>
                      setBrush((b) => ({ ...b, pressure: Number(e.target.value) }))
                    }
                    className="accent-pea-accent cursor-pointer"
                  />
                </label>
              </div>

              {/* View Overlay Options */}
              <div className="space-y-2 pt-2 border-t border-pea-border/50">
                <div className="text-ui-xs font-bold text-pea-bright">
                  View options
                </div>

                <label className="flex items-center space-x-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showMesh}
                    onChange={(e) => setShowMesh(e.target.checked)}
                    className="accent-pea-accent cursor-pointer"
                  />
                  <Grid size={13} className="text-pea-text/70" />
                  <span>Show mesh overlay</span>
                </label>

                <label className="flex items-center space-x-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showFreeze}
                    onChange={(e) => setShowFreeze(e.target.checked)}
                    className="accent-pea-accent cursor-pointer"
                  />
                  <Shield size={13} className="text-red-400" />
                  <span>Show freeze mask</span>
                </label>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-pea-border/50 space-y-1.5">
                <button
                  type="button"
                  onClick={handleReconstructAll}
                  className="w-full py-1 text-xs bg-pea-darker border border-pea-border hover:bg-pea-hover text-pea-text rounded-xs flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <RotateCcw size={11} />
                  <span>Reconstruct all (reset)</span>
                </button>
                <button
                  type="button"
                  onClick={handleClearFreeze}
                  className="w-full py-1 text-xs bg-pea-darker border border-pea-border hover:bg-pea-hover text-pea-text rounded-xs flex items-center justify-center space-x-1 cursor-pointer"
                >
                  <Shield size={11} className="text-red-400" />
                  <span>Clear freeze mask</span>
                </button>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-2.5 bg-pea-darker border-t border-pea-border flex items-center justify-end space-x-2 shrink-0">
              <button
                type="button"
                onClick={() => openModal(null)}
                className="dlg-btn"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleApply}
                disabled={isApplying}
                className="dlg-btn dlg-btn-primary"
              >
                {isApplying ? 'Applying…' : 'Apply'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
