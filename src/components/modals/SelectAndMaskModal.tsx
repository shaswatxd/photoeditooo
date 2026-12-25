import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { RefineEdge, RefineParams } from '../../core/tools/RefineEdge';
import { createCanvas } from '../../utils/canvasHelper';
import { notify } from '../common/ToastContainer';
import { X, ZoomIn, ZoomOut, Maximize2, Wand2, Eye } from 'lucide-react';

import { EscapeToCancel } from '../common/EscapeToCancel';
type ViewMode = 'overlay' | 'on-black' | 'on-white' | 'black-white' | 'on-layers';
type OutputMode = 'selection' | 'layer-mask' | 'new-layer';

export const SelectAndMaskModal: React.FC = () => {
  const modalOpen = useEditorStore((state) => state.modalOpen);
  const openModal = useEditorStore((state) => state.openModal);
  const layers = useEditorStore((state) => state.layers);
  const activeLayerId = useEditorStore((state) => state.activeLayerId);
  const documentState = useEditorStore((state) => state.document);
  const selectionMask = useEditorStore((state) => state.selectionMask);
  const pushHistory = useEditorStore((state) => state.pushHistory);

  const activeLayer = layers.find((l) => l.id === activeLayerId);

  // Parameter State
  const [params, setParams] = useState<RefineParams>({
    smooth: 10,
    feather: 2,
    contrast: 15,
    shiftEdge: 0,
    decontaminate: false,
    decontaminateAmount: 50,
  });

  const [viewMode, setViewMode] = useState<ViewMode>('overlay');
  const [outputMode, setOutputMode] = useState<OutputMode>('selection');
  const [zoom, setZoom] = useState(1);
  const [isApplying, setIsApplying] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceMaskRef = useRef<Uint8Array | null>(null);

  // Initialize source mask when modal opens
  useEffect(() => {
    if (modalOpen !== 'select-and-mask') return;

    const dw = documentState.width;
    const dh = documentState.height;

    if (selectionMask.hasSelection()) {
      sourceMaskRef.current = new Uint8Array(selectionMask.getMaskData(dw, dh));
    } else if (activeLayer) {
      // If no active selection, default to selecting active layer's non-transparent pixels
      const mask = new Uint8Array(dw * dh);
      const lctx = activeLayer.canvas.getContext('2d');
      if (lctx) {
        const { width, height } = activeLayer;
        const data = lctx.getImageData(0, 0, width, height).data;
        const left = Math.round(activeLayer.x), top = Math.round(activeLayer.y);
        const fromX = Math.max(0, -left), toX = Math.min(width, dw - left);
        const toY = Math.min(height, dh - top);
        for (let y = Math.max(0, -top); y < toY; y++) {
          let alpha = (y * width + fromX) * 4 + 3;
          let out = (top + y) * dw + left + fromX;
          for (let x = fromX; x < toX; x++, alpha += 4, out++) {
            if (data[alpha] > 20) mask[out] = 255;
          }
        }
      }
      sourceMaskRef.current = mask;
    } else {
      // Full canvas default
      const mask = new Uint8Array(dw * dh);
      mask.fill(255);
      sourceMaskRef.current = mask;
    }
  }, [modalOpen, selectionMask, activeLayer, documentState.width, documentState.height]);

  // Render live preview
  const updatePreview = useCallback(() => {
    if (modalOpen !== 'select-and-mask' || !sourceMaskRef.current || !previewCanvasRef.current) return;
    const canvas = previewCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dw = documentState.width;
    const dh = documentState.height;

    // Downsample preview size for high fluidity
    const maxPreviewDim = 480;
    const scale = Math.min(1, maxPreviewDim / Math.max(dw, dh));
    const pw = Math.max(1, Math.round(dw * scale));
    const ph = Math.max(1, Math.round(dh * scale));

    canvas.width = pw;
    canvas.height = ph;

    // Downsample base mask
    const previewSourceMask = new Uint8Array(pw * ph);
    const origMask = sourceMaskRef.current;
    for (let py = 0; py < ph; py++) {
      const sy = Math.min(dh - 1, Math.floor(py / scale));
      for (let px = 0; px < pw; px++) {
        const sx = Math.min(dw - 1, Math.floor(px / scale));
        previewSourceMask[py * pw + px] = origMask[sy * dw + sx];
      }
    }

    // Run refinement on preview mask
    const refinedMask = RefineEdge.refineSelectionMask(previewSourceMask, pw, ph, {
      smooth: params.smooth,
      feather: params.feather * scale,
      contrast: params.contrast,
      shiftEdge: params.shiftEdge,
    });

    // Create downsampled composite layer image
    const tempCanvas = createCanvas(pw, ph);
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) return;

    if (activeLayer) {
      // The mask covers the document, so a smaller or moved layer keeps its own place in it.
      tempCtx.drawImage(
        activeLayer.canvas,
        activeLayer.x * scale,
        activeLayer.y * scale,
        activeLayer.width * scale,
        activeLayer.height * scale
      );
    } else {
      tempCtx.fillStyle = '#ffffff';
      tempCtx.fillRect(0, 0, pw, ph);
    }

    const imgData = tempCtx.getImageData(0, 0, pw, ph);

    if (params.decontaminate && (params.decontaminateAmount ?? 0) > 0) {
      RefineEdge.decontaminateColors(imgData, refinedMask, params.decontaminateAmount ?? 50);
    }

    const d = imgData.data;

    // Draw based on chosen view mode
    if (viewMode === 'black-white') {
      for (let i = 0; i < refinedMask.length; i++) {
        const v = refinedMask[i];
        d[i * 4] = v;
        d[i * 4 + 1] = v;
        d[i * 4 + 2] = v;
        d[i * 4 + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
    } else if (viewMode === 'overlay') {
      // Ruby red tint over unselected area
      for (let i = 0; i < refinedMask.length; i++) {
        const alpha = refinedMask[i] / 255;
        const unselected = 1 - alpha;
        // Blend ruby red (255, 0, 0) at 50% opacity onto unselected regions
        if (unselected > 0) {
          const redTint = 0.5 * unselected;
          d[i * 4] = Math.round(d[i * 4] * (1 - redTint) + 255 * redTint);
          d[i * 4 + 1] = Math.round(d[i * 4 + 1] * (1 - redTint));
          d[i * 4 + 2] = Math.round(d[i * 4 + 2] * (1 - redTint));
        }
      }
      ctx.putImageData(imgData, 0, 0);
    } else if (viewMode === 'on-black') {
      for (let i = 0; i < refinedMask.length; i++) {
        const a = refinedMask[i] / 255;
        d[i * 4] = Math.round(d[i * 4] * a);
        d[i * 4 + 1] = Math.round(d[i * 4 + 1] * a);
        d[i * 4 + 2] = Math.round(d[i * 4 + 2] * a);
        d[i * 4 + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
    } else if (viewMode === 'on-white') {
      for (let i = 0; i < refinedMask.length; i++) {
        const a = refinedMask[i] / 255;
        d[i * 4] = Math.round(d[i * 4] * a + 255 * (1 - a));
        d[i * 4 + 1] = Math.round(d[i * 4 + 1] * a + 255 * (1 - a));
        d[i * 4 + 2] = Math.round(d[i * 4 + 2] * a + 255 * (1 - a));
        d[i * 4 + 3] = 255;
      }
      ctx.putImageData(imgData, 0, 0);
    } else {
      // On layers / transparent
      ctx.clearRect(0, 0, pw, ph);
      for (let i = 0; i < refinedMask.length; i++) {
        d[i * 4 + 3] = Math.round((d[i * 4 + 3] * refinedMask[i]) / 255);
      }
      ctx.putImageData(imgData, 0, 0);
    }
  }, [modalOpen, documentState.width, documentState.height, activeLayer, params, viewMode]);

  useEffect(() => {
    updatePreview();
  }, [updatePreview]);

  if (modalOpen !== 'select-and-mask') return null;

  const handleApply = () => {
    if (!sourceMaskRef.current) return;
    setIsApplying(true);

    try {
      const dw = documentState.width;
      const dh = documentState.height;

      // Full resolution refinement
      const finalMask = RefineEdge.refineSelectionMask(sourceMaskRef.current, dw, dh, params);

      if (outputMode === 'selection') {
        selectionMask.syncFromMaskData(finalMask, dw, dh);
        useEditorStore.setState({ selectionMask });
        pushHistory('Select and mask (selection)');
        notify('Refined selection updated', 'success');
      } else if (outputMode === 'layer-mask' && activeLayer) {
        if (!activeLayer.maskCanvas) {
          activeLayer.addMask(false);
        }
        if (activeLayer.maskCanvas && activeLayer.maskCtx) {
          const lw = activeLayer.width;
          const lh = activeLayer.height;
          const lx0 = Math.round(activeLayer.x);
          const ly0 = Math.round(activeLayer.y);
          const mImg = activeLayer.maskCtx.createImageData(lw, lh);
          for (let ly = 0; ly < lh; ly++) {
            const dy = ly0 + ly;
            if (dy < 0 || dy >= dh) continue;
            for (let lx = 0; lx < lw; lx++) {
              const dx = lx0 + lx;
              if (dx < 0 || dx >= dw) continue;
              const v = finalMask[dy * dw + dx];
              const pIdx = (ly * lw + lx) * 4;
              mImg.data[pIdx] = v;
              mImg.data[pIdx + 1] = v;
              mImg.data[pIdx + 2] = v;
              mImg.data[pIdx + 3] = 255;
            }
          }
          activeLayer.maskCtx.putImageData(mImg, 0, 0);
          if (params.decontaminate && lw > 0 && lh > 0) {
            const layerMask = new Uint8Array(lw * lh);
            for (let i = 0; i < layerMask.length; i++) layerMask[i] = mImg.data[i * 4];
            const px = activeLayer.ctx.getImageData(0, 0, lw, lh);
            RefineEdge.decontaminateColors(px, layerMask, params.decontaminateAmount ?? 50);
            activeLayer.ctx.putImageData(px, 0, 0);
          }
          activeLayer.invalidateRenderCache();
          useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
          pushHistory('Select and mask (layer mask)');
          notify('Layer mask updated with refined edge', 'success');
        }
      } else if (outputMode === 'new-layer' && activeLayer) {
        // Clone active layer and apply refined mask aligned to layer bounds
        const newLayer = activeLayer.clone();
        newLayer.name = `${activeLayer.name} (Refined)`;
        newLayer.addMask(false);
        if (newLayer.maskCanvas && newLayer.maskCtx) {
          const lw = newLayer.width;
          const lh = newLayer.height;
          const lx0 = Math.round(newLayer.x);
          const ly0 = Math.round(newLayer.y);
          const mImg = newLayer.maskCtx.createImageData(lw, lh);
          for (let ly = 0; ly < lh; ly++) {
            const dy = ly0 + ly;
            if (dy < 0 || dy >= dh) continue;
            for (let lx = 0; lx < lw; lx++) {
              const dx = lx0 + lx;
              if (dx < 0 || dx >= dw) continue;
              const v = finalMask[dy * dw + dx];
              const pIdx = (ly * lw + lx) * 4;
              mImg.data[pIdx] = v;
              mImg.data[pIdx + 1] = v;
              mImg.data[pIdx + 2] = v;
              mImg.data[pIdx + 3] = 255;
            }
          }
          newLayer.maskCtx.putImageData(mImg, 0, 0);
          if (params.decontaminate && lw > 0 && lh > 0) {
            const layerMask = new Uint8Array(lw * lh);
            for (let i = 0; i < layerMask.length; i++) layerMask[i] = mImg.data[i * 4];
            const px = newLayer.ctx.getImageData(0, 0, lw, lh);
            RefineEdge.decontaminateColors(px, layerMask, params.decontaminateAmount ?? 50);
            newLayer.ctx.putImageData(px, 0, 0);
          }
          newLayer.invalidateRenderCache();
          const currentLayers = useEditorStore.getState().layers;
          useEditorStore.setState({
            layers: [newLayer, ...currentLayers],
            activeLayerId: newLayer.id,
          });
          pushHistory('Select and mask (new layer with mask)');
          notify('Created new layer with refined mask', 'success');
        }
      }

      openModal(null);
    } catch (err: unknown) {
      notify(`Refine edge failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
    } finally {
      setIsApplying(false);
    }
  };

  return (
    <div className="fixed inset-0 z-modal flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 select-none animate-backdrop-enter">
      <EscapeToCancel onEscape={() => openModal(null)} />
      <div role="dialog" aria-modal="true" aria-label="Refine edges" className="bg-pea-panel border border-pea-border shadow-2xl rounded-sm w-[820px] max-w-[95vw] max-h-[92dvh] md:h-[560px] flex flex-col text-pea-text overflow-hidden">
        {/* Header */}
        <div className="h-9 px-3 bg-pea-darker border-b border-pea-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Wand2 size={14} className="text-pea-accent" />
            <span className="text-xs font-semibold text-pea-bright ">
              Select and mask
            </span>
          </div>
          <button
            type="button"
            aria-label="Close select and mask"
            onClick={() => openModal(null)}
            className="text-pea-text/60 hover:text-pea-bright p-1 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
          {/* Left: Preview Canvas */}
          <div className="h-56 md:h-auto md:flex-1 shrink-0 bg-pea-darkest flex flex-col items-center justify-center relative p-3 border-b md:border-b-0 md:border-r border-pea-border">
            <div className="overflow-auto max-w-full max-h-full flex items-center justify-center">
              <canvas
                ref={previewCanvasRef}
                style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                className="shadow-lg border border-pea-border bg-pea-darker transition-transform duration-100"
              />
            </div>

            {/* View Mode & Zoom Toolbar */}
            <div className="absolute bottom-2 left-2 right-2 flex flex-wrap items-center justify-between gap-1 pointer-events-none">
              <div className="flex items-center space-x-1 bg-pea-darker/90 border border-pea-border px-2 py-1 rounded text-ui-xs pointer-events-auto shadow-md">
                <Eye size={12} className="text-pea-accent mr-0.5" />
                <span className="text-pea-text/60 mr-1 text-ui-xs">View:</span>
                {(['overlay', 'on-black', 'on-white', 'black-white', 'on-layers'] as ViewMode[]).map(
                  (m) => (
                    <button
                      key={m}
                      onClick={() => setViewMode(m)}
                      className={`px-1.5 py-0.5 rounded text-ui-xs capitalize ${
                        viewMode === m
                          ? 'bg-pea-accent text-pea-onAccent font-medium'
                          : 'text-pea-text/80 hover:text-white'
                      }`}
                    >
                      {m.replace('-', ' ')}
                    </button>
                  )
                )}
              </div>

              <div className="flex items-center space-x-1 bg-pea-darker/90 border border-pea-border px-2 py-1 rounded text-ui-xs pointer-events-auto shadow-md">
                <button
                  onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                  className="hover:text-pea-bright p-0.5"
                  title="Zoom out"
                >
                  <ZoomOut size={12} />
                </button>
                <span className="font-mono text-pea-bright px-1 text-ui-xs">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                  className="hover:text-pea-bright p-0.5"
                  title="Zoom in"
                >
                  <ZoomIn size={12} />
                </button>
                <button
                  onClick={() => setZoom(1)}
                  className="hover:text-pea-bright p-0.5 ml-1 border-l border-pea-border/50 pl-1"
                  title="Actual pixels"
                >
                  <Maximize2 size={11} />
                </button>
              </div>
            </div>
          </div>

          {/* Right: Edge Refinement Controls */}
          <div className="w-full md:w-80 flex flex-col flex-1 md:flex-none min-h-0 bg-pea-panel">
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
              {/* Edge Refinement Section */}
              <div className="space-y-3">
                <div className="text-ui-xs font-bold text-pea-bright pb-1 border-b border-pea-border/50">
                  Edge refinement
                </div>

                {/* Smooth */}
                <label className="flex flex-col space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Smooth:</span>
                    <span className="font-mono text-pea-bright">{params.smooth}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={params.smooth}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, smooth: Number(e.target.value) }))
                    }
                    className="accent-pea-accent cursor-pointer"
                  />
                </label>

                {/* Feather */}
                <label className="flex flex-col space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Feather:</span>
                    <span className="font-mono text-pea-bright">{params.feather} px</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={50}
                    step={0.5}
                    value={params.feather}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, feather: Number(e.target.value) }))
                    }
                    className="accent-pea-accent cursor-pointer"
                  />
                </label>

                {/* Contrast */}
                <label className="flex flex-col space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Contrast:</span>
                    <span className="font-mono text-pea-bright">{params.contrast}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={params.contrast}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, contrast: Number(e.target.value) }))
                    }
                    className="accent-pea-accent cursor-pointer"
                  />
                </label>

                {/* Shift Edge */}
                <label className="flex flex-col space-y-1 text-xs">
                  <div className="flex justify-between">
                    <span>Shift Edge:</span>
                    <span className="font-mono text-pea-bright">
                      {params.shiftEdge > 0 ? `+${params.shiftEdge}` : params.shiftEdge}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={params.shiftEdge}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, shiftEdge: Number(e.target.value) }))
                    }
                    className="accent-pea-accent cursor-pointer"
                  />
                </label>
              </div>

              {/* Color Decontamination Section */}
              <div className="space-y-2.5 pt-2 border-t border-pea-border/50">
                <div className="text-ui-xs font-bold text-pea-bright">
                  Color decontamination
                </div>

                <label className="flex items-center space-x-2 text-xs cursor-pointer">
                  <input
                    type="checkbox"
                    checked={params.decontaminate}
                    onChange={(e) =>
                      setParams((p) => ({ ...p, decontaminate: e.target.checked }))
                    }
                    className="accent-pea-accent cursor-pointer"
                  />
                  <span>Decontaminate colors (fringe removal)</span>
                </label>

                {params.decontaminate && (
                  <label className="flex flex-col space-y-1 text-xs pl-5">
                    <div className="flex justify-between">
                      <span className="text-pea-text/80">Amount:</span>
                      <span className="font-mono text-pea-bright">
                        {params.decontaminateAmount}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={params.decontaminateAmount}
                      onChange={(e) =>
                        setParams((p) => ({
                          ...p,
                          decontaminateAmount: Number(e.target.value),
                        }))
                      }
                      className="accent-pea-accent cursor-pointer"
                    />
                  </label>
                )}
              </div>

              {/* Output Settings */}
              <div className="space-y-2 pt-2 border-t border-pea-border/50">
                <div className="text-ui-xs font-bold text-pea-bright">
                  Output settings
                </div>

                <label className="flex flex-col space-y-1 text-xs">
                  <span className="text-pea-text/80">Output to:</span>
                  <select
                    value={outputMode}
                    onChange={(e) => setOutputMode(e.target.value as OutputMode)}
                    className="bg-pea-darker border border-pea-border rounded px-2 py-1 text-xs text-pea-bright focus:outline-hidden focus:border-pea-accent"
                  >
                    <option value="selection">Selection</option>
                    <option value="layer-mask">Layer mask</option>
                    <option value="new-layer">New layer with mask</option>
                  </select>
                </label>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-3 bg-pea-darker border-t border-pea-border flex items-center justify-between">
              <button
                onClick={() =>
                  setParams({
                    smooth: 0,
                    feather: 0,
                    contrast: 0,
                    shiftEdge: 0,
                    decontaminate: false,
                    decontaminateAmount: 50,
                  })
                }
                className="px-2.5 py-1 text-pea-text/70 hover:text-pea-bright text-xs"
              >
                Reset
              </button>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => openModal(null)}
                  className="dlg-btn"
                >
                  Cancel
                </button>
                <button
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
    </div>
  );
};
