import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { LiquifyMesh, LiquifyToolType, LiquifyBrush } from '../../core/tools/LiquifyEngine';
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
  const [showMesh, setShowMesh] = useState(false);
  const [showFreeze, setShowFreeze] = useState(true);

  // Mesh & Canvas references
  const meshRef = useRef<LiquifyMesh | null>(null);
  const undoStackRef = useRef<LiquifyMesh[]>([]);
  const redoStackRef = useRef<LiquifyMesh[]>([]);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceImageRef = useRef<ImageData | null>(null);
  const destImageRef = useRef<ImageData | null>(null);

  const isDraggingRef = useRef(false);
  const lastPosRef = useRef<{ x: number; y: number } | null>(null);
  const [cursorPos, setCursorPos] = useState<{ x: number; y: number } | null>(null);
  const [isApplying, setIsApplying] = useState(false);

  // Initialize Liquify workspace on modal open
  useEffect(() => {
    if (modalOpen !== 'liquify' || !activeLayer) return;

    const w = activeLayer.width;
    const h = activeLayer.height;

    // Use cell spacing of 8px for responsive and high-fidelity mesh deformation
    const mesh = new LiquifyMesh(w, h, 8);
    meshRef.current = mesh;
    undoStackRef.current = [mesh.clone()];
    redoStackRef.current = [];

    // Capture source pixels
    const lctx = activeLayer.canvas.getContext('2d');
    if (lctx) {
      const src = lctx.getImageData(0, 0, w, h);
      sourceImageRef.current = src;
      const dst = lctx.createImageData(w, h);
      dst.data.set(src.data);
      destImageRef.current = dst;
    }

    // Set preview canvas dimensions
    if (previewCanvasRef.current && overlayCanvasRef.current) {
      previewCanvasRef.current.width = w;
      previewCanvasRef.current.height = h;
      overlayCanvasRef.current.width = w;
      overlayCanvasRef.current.height = h;

      const pctx = previewCanvasRef.current.getContext('2d');
      if (pctx && destImageRef.current) {
        pctx.putImageData(destImageRef.current, 0, 0);
      }
    }
  }, [modalOpen, activeLayer]);

  // Re-draw overlay (mesh and freeze mask)
  const renderOverlay = useCallback(() => {
    const overlay = overlayCanvasRef.current;
    if (!overlay || !meshRef.current) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, overlay.width, overlay.height);

    // 1. Draw freeze mask if enabled
    if (showFreeze) {
      const mesh = meshRef.current;
      for (let r = 0; r < mesh.rows; r++) {
        for (let c = 0; c < mesh.cols; c++) {
          const idx = r * mesh.cols + c;
          const f = mesh.freeze[idx];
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

    // 2. Draw wireframe mesh if enabled
    if (showMesh) {
      meshRef.current.drawMeshOverlay(ctx);
    }

    // 3. Draw brush cursor ring
    if (cursorPos) {
      ctx.beginPath();
      ctx.arc(cursorPos.x, cursorPos.y, brush.size / 2, 0, Math.PI * 2);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(cursorPos.x, cursorPos.y, (brush.size / 2) * (brush.density / 100), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.4)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }, [showMesh, showFreeze, cursorPos, brush.size, brush.density]);

  useEffect(() => {
    renderOverlay();
  }, [renderOverlay]);

  if (modalOpen !== 'liquify') return null;

  // Pointer event handlers on the workspace canvas
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!meshRef.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / rect.width;
    const scaleY = e.currentTarget.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    isDraggingRef.current = true;
    lastPosRef.current = { x, y };

    // Push snapshot to undo stack
    undoStackRef.current.push(meshRef.current.clone());
    if (undoStackRef.current.length > 25) undoStackRef.current.shift();
    redoStackRef.current = [];
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / rect.width;
    const scaleY = e.currentTarget.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;

    setCursorPos({ x, y });

    if (!isDraggingRef.current || !meshRef.current || !lastPosRef.current) return;

    const deltaX = x - lastPosRef.current.x;
    const deltaY = y - lastPosRef.current.y;
    lastPosRef.current = { x, y };

    // Apply deformation
    meshRef.current.applyBrush(selectedTool, x, y, deltaX, deltaY, brush);

    // Re-render warped image
    if (sourceImageRef.current && destImageRef.current && previewCanvasRef.current) {
      meshRef.current.renderWarp(sourceImageRef.current, destImageRef.current);
      const pctx = previewCanvasRef.current.getContext('2d');
      if (pctx) {
        pctx.putImageData(destImageRef.current, 0, 0);
      }
    }

    renderOverlay();
  };

  const handlePointerUp = () => {
    isDraggingRef.current = false;
    lastPosRef.current = null;
  };

  // Undo / Redo actions
  const handleUndo = () => {
    if (undoStackRef.current.length <= 1 || !meshRef.current) return;
    const current = undoStackRef.current.pop()!;
    redoStackRef.current.push(current);
    const prev = undoStackRef.current[undoStackRef.current.length - 1];
    meshRef.current = prev.clone();

    if (sourceImageRef.current && destImageRef.current && previewCanvasRef.current) {
      meshRef.current.renderWarp(sourceImageRef.current, destImageRef.current);
      const pctx = previewCanvasRef.current.getContext('2d');
      if (pctx) pctx.putImageData(destImageRef.current, 0, 0);
    }
    renderOverlay();
  };

  const handleRedo = () => {
    if (redoStackRef.current.length === 0 || !meshRef.current) return;
    const next = redoStackRef.current.pop()!;
    undoStackRef.current.push(next.clone());
    meshRef.current = next.clone();

    if (sourceImageRef.current && destImageRef.current && previewCanvasRef.current) {
      meshRef.current.renderWarp(sourceImageRef.current, destImageRef.current);
      const pctx = previewCanvasRef.current.getContext('2d');
      if (pctx) pctx.putImageData(destImageRef.current, 0, 0);
    }
    renderOverlay();
  };

  const handleReconstructAll = () => {
    if (!meshRef.current) return;
    undoStackRef.current.push(meshRef.current.clone());
    meshRef.current.reset();
    if (sourceImageRef.current && destImageRef.current && previewCanvasRef.current) {
      meshRef.current.renderWarp(sourceImageRef.current, destImageRef.current);
      const pctx = previewCanvasRef.current.getContext('2d');
      if (pctx) pctx.putImageData(destImageRef.current, 0, 0);
    }
    renderOverlay();
  };

  // Commit Liquify to layer
  const handleApply = () => {
    if (!activeLayer || !meshRef.current || !destImageRef.current) return;
    setIsApplying(true);

    try {
      const lctx = activeLayer.canvas.getContext('2d');
      if (lctx) {
        lctx.putImageData(destImageRef.current, 0, 0);
        activeLayer.invalidateRenderCache();
        useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
        pushHistory('Liquify & Warp');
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
    { id: 'forward-warp', label: 'Forward Warp (W)', icon: <Move size={13} /> },
    { id: 'reconstruct', label: 'Reconstruct (R)', icon: <RotateCcw size={13} /> },
    { id: 'smooth', label: 'Smooth (S)', icon: <Sparkles size={13} /> },
    { id: 'twirl-cw', label: 'Twirl Clockwise (C)', icon: <RotateCw size={13} /> },
    { id: 'twirl-ccw', label: 'Twirl Counter-CW', icon: <RotateCcw size={13} /> },
    { id: 'pucker', label: 'Pucker / Pinch (P)', icon: <Shrink size={13} /> },
    { id: 'bloat', label: 'Bloat / Expand (B)', icon: <Expand size={13} /> },
    { id: 'push-left', label: 'Push Left', icon: <ArrowLeftRight size={13} /> },
    { id: 'freeze', label: 'Freeze Mask (F)', icon: <Shield size={13} /> },
    { id: 'thaw', label: 'Thaw Mask (T)', icon: <Shield size={13} className="text-red-400" /> },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs select-none">
      <EscapeToCancel onEscape={() => openModal(null)} />
      <div className="bg-pea-panel border border-pea-border shadow-2xl rounded-sm w-[900px] max-w-[96vw] max-h-[92dvh] md:h-[600px] flex flex-col text-pea-text overflow-hidden">
        {/* Header */}
        <div className="h-9 px-3 bg-pea-darker border-b border-pea-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Move size={14} className="text-pea-accent" />
            <span className="text-xs font-semibold text-pea-bright tracking-wide">
              Liquify & Mesh Warp Workspace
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
              title="Redo (Ctrl+Y)"
            >
              <Redo2 size={13} />
            </button>
            <button
              onClick={() => openModal(null)}
              className="text-pea-text/60 hover:text-pea-bright p-1"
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
                onPointerLeave={() => setCursorPos(null)}
                className="absolute inset-0 w-full h-full cursor-crosshair touch-none"
              />
            </div>
          </div>

          {/* Right Toolbar & Properties */}
          <div className="w-full md:w-72 flex flex-col flex-1 md:flex-none min-h-0 bg-pea-panel border-l border-pea-border">
            <div className="flex-1 overflow-y-auto p-3 space-y-3.5">
              {/* Tool Selection */}
              <div className="space-y-1.5">
                <div className="text-ui-xs font-bold text-pea-bright uppercase tracking-wider">
                  Warp Tools
                </div>
                <div className="grid grid-cols-2 gap-1">
                  {tools.map((t) => {
                    const isSel = selectedTool === t.id;
                    return (
                      <button
                        key={t.id}
                        onClick={() => setSelectedTool(t.id)}
                        className={`px-2 py-1.5 text-xs text-left rounded-xs transition-colors truncate border flex items-center space-x-1.5 ${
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
              <div className="space-y-2.5 pt-2 border-t border-pea-border/50">
                <div className="text-ui-xs font-bold text-pea-bright uppercase tracking-wider">
                  Brush Parameters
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
                    max={250}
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
                <div className="text-ui-xs font-bold text-pea-bright uppercase tracking-wider">
                  View Options
                </div>

                <label className="flex items-center space-x-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showMesh}
                    onChange={(e) => setShowMesh(e.target.checked)}
                    className="accent-pea-accent cursor-pointer"
                  />
                  <Grid size={13} className="text-pea-text/70" />
                  <span>Show Mesh Overlay</span>
                </label>

                <label className="flex items-center space-x-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showFreeze}
                    onChange={(e) => setShowFreeze(e.target.checked)}
                    className="accent-pea-accent cursor-pointer"
                  />
                  <Shield size={13} className="text-red-400" />
                  <span>Show Freeze Mask</span>
                </label>
              </div>

              {/* Action Buttons */}
              <div className="pt-2 border-t border-pea-border/50 space-y-1.5">
                <button
                  onClick={handleReconstructAll}
                  className="w-full py-1 text-xs bg-pea-darker border border-pea-border hover:bg-pea-hover text-pea-text rounded-xs flex items-center justify-center space-x-1"
                >
                  <RotateCcw size={11} />
                  <span>Reconstruct All (Reset)</span>
                </button>
                <button
                  onClick={() => {
                    if (meshRef.current) {
                      meshRef.current.resetFreeze();
                      renderOverlay();
                    }
                  }}
                  className="w-full py-1 text-xs bg-pea-darker border border-pea-border hover:bg-pea-hover text-pea-text rounded-xs flex items-center justify-center space-x-1"
                >
                  <Shield size={11} className="text-red-400" />
                  <span>Clear Freeze Mask</span>
                </button>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 bg-pea-darker border-t border-pea-border flex items-center justify-end space-x-2">
              <button
                onClick={() => openModal(null)}
                className="px-3 py-1 bg-pea-hover hover:bg-pea-hover/80 text-pea-text text-xs rounded-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleApply}
                disabled={isApplying}
                className="px-3 py-1 bg-pea-accent hover:bg-pea-accent/90 text-white font-medium text-xs rounded-xs shadow-xs"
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
