import { putWithinSelection } from '../../core/filters/putWithinSelection';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Adjustments } from '../../core/filters/Adjustments';
import { X, Check, RotateCcw } from 'lucide-react';

export const LevelsModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();
  const [inBlack, setInBlack] = useState(0);
  const [inGamma, setInGamma] = useState(1.0);
  const [inWhite, setInWhite] = useState(255);
  const [outBlack, setOutBlack] = useState(0);
  const [outWhite, setOutWhite] = useState(255);
  const [preview, setPreview] = useState(true);

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const origDataRef = useRef<ImageData | null>(null);
  const histogramRef = useRef<{
    r: Uint32Array;
    g: Uint32Array;
    b: Uint32Array;
    luminance: Uint32Array;
    maxCount: number;
  } | null>(null);

  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Initialize and compute histogram when modal opens
  useEffect(() => {
    const layer = useEditorStore.getState().layers.find((l) => l.id === activeLayerId);
    if (modalOpen === 'levels' && layer) {
      setInBlack(0);
      setInGamma(1.0);
      setInWhite(255);
      setOutBlack(0);
      setOutWhite(255);
      setPreview(true);

      const orig = layer.ctx.getImageData(0, 0, layer.width, layer.height);
      const copy = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
      origDataRef.current = copy;

      histogramRef.current = Adjustments.computeHistogram(copy);
    } else {
      origDataRef.current = null;
      histogramRef.current = null;
    }
  }, [modalOpen, activeLayerId]);

  // Draw 256-bin histogram
  const drawHistogram = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !histogramRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background dark grid
    ctx.fillStyle = '#14161b';
    ctx.fillRect(0, 0, w, h);

    const hist = histogramRef.current;
    const max = hist.maxCount || 1;

    // Draw luminance distribution in smooth semi-transparent white/blue
    ctx.fillStyle = 'rgba(56, 189, 248, 0.45)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h);

    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * w;
      const count = hist.luminance[i];
      // Logarithmic scaling for visually useful histogram
      const normalized = Math.log1p(count) / Math.log1p(max);
      const barH = Math.min(h, normalized * h * 0.95);
      const y = h - barH;
      ctx.lineTo(x, y);
    }

    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Input slider indicators
    const drawNotch = (pos: number, color: string) => {
      const nx = (pos / 255) * w;
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(nx, 0);
      ctx.lineTo(nx, h);
      ctx.stroke();
    };

    drawNotch(inBlack, '#ef4444');
    drawNotch(inWhite, '#22c55e');
  }, [inBlack, inWhite]);

  useEffect(() => {
    if (modalOpen === 'levels') {
      drawHistogram();
    }
  }, [modalOpen, drawHistogram]);

  // Live real-time preview
  useEffect(() => {
    if (!activeLayer || !origDataRef.current || modalOpen !== 'levels') return;

    if (!preview) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
      return;
    }

    const orig = origDataRef.current;
    const working = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);

    Adjustments.applyLevels(working, inBlack, inGamma, inWhite, outBlack, outWhite);

    putWithinSelection(activeLayer, origDataRef.current!, working);
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
  }, [inBlack, inGamma, inWhite, outBlack, outWhite, preview, activeLayer, modalOpen]);

  const handleCancel = useCallback(() => {
    if (activeLayer && origDataRef.current) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      useEditorStore.setState({ layers: [...layers] });
    }
    openModal(null);
  }, [activeLayer, layers, openModal]);

  const handleApply = useCallback(() => {
    if (!activeLayer) return;
    pushHistory('Apply Levels');
    origDataRef.current = null;
    openModal(null);
  }, [activeLayer, pushHistory, openModal]);

  const handleReset = () => {
    setInBlack(0);
    setInGamma(1.0);
    setInWhite(255);
    setOutBlack(0);
    setOutWhite(255);
  };

  const handleAutoLevels = () => {
    if (!histogramRef.current) return;
    const hist = histogramRef.current;
    // Find 1st percentile and 99th percentile
    let total = 0;
    for (let i = 0; i < 256; i++) total += hist.luminance[i];
    const lowThreshold = total * 0.01;
    const highThreshold = total * 0.99;

    let acc = 0;
    let autoBlack = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist.luminance[i];
      if (acc >= lowThreshold) {
        autoBlack = i;
        break;
      }
    }

    acc = 0;
    let autoWhite = 255;
    for (let i = 0; i < 256; i++) {
      acc += hist.luminance[i];
      if (acc >= highThreshold) {
        autoWhite = i;
        break;
      }
    }

    setInBlack(autoBlack);
    setInWhite(Math.max(autoBlack + 10, autoWhite));
    setInGamma(1.0);
  };

  // Keyboard navigation: Escape to cancel, Enter to commit
  useEffect(() => {
    if (modalOpen !== 'levels') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCancel();
      else if (e.key === 'Enter') handleApply();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, handleCancel, handleApply]);

  if (modalOpen !== 'levels') return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 select-none"
    >
      <div className="bg-pea-panel border border-pea-border w-[92vw] max-w-[440px] max-h-[92dvh] overflow-y-auto shadow-2xl text-pea-text text-xs rounded-xs animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <span className="font-semibold text-pea-bright text-xs">Levels (Ctrl+L)</span>
          <button
            onClick={handleCancel}
            className="text-pea-text hover:text-pea-bright p-0.5 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 space-y-4">
          {/* Histogram Canvas */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-ui-xs text-pea-text/80">
              <span>Channel: RGB</span>
              <div className="space-x-1.5">
                <button
                  type="button"
                  onClick={handleAutoLevels}
                  className="px-2 py-0.5 bg-pea-darker border border-pea-border hover:bg-pea-hover text-pea-bright rounded-2xs text-ui-xs cursor-pointer"
                >
                  Auto Levels
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-2 py-0.5 bg-pea-darker border border-pea-border hover:bg-pea-hover text-pea-bright rounded-2xs text-ui-xs inline-flex items-center space-x-1 cursor-pointer"
                >
                  <RotateCcw size={10} />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div className="border border-pea-border rounded-xs overflow-hidden shadow-inner">
              <canvas
                ref={canvasRef}
                width={256}
                height={80}
                className="w-full h-20 block"
              />
            </div>
          </div>

          {/* Input Levels (Black, Gamma, White) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-ui-xs font-medium text-pea-bright">
              <span>Input Levels</span>
              <div className="flex space-x-2 font-mono text-ui-xs">
                <input
                  type="number"
                  min="0"
                  max="250"
                  value={inBlack}
                  onChange={(e) => setInBlack(Math.max(0, Math.min(inWhite - 1, Number(e.target.value))))}
                  className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-center text-red-400 focus:outline-none"
                />
                <input
                  type="number"
                  step="0.05"
                  min="0.1"
                  max="9.99"
                  value={inGamma}
                  onChange={(e) => setInGamma(Math.max(0.1, Math.min(9.99, Number(e.target.value))))}
                  className="w-14 bg-pea-darkest border border-pea-border px-1 py-0.5 text-center text-sky-400 focus:outline-none"
                />
                <input
                  type="number"
                  min="5"
                  max="255"
                  value={inWhite}
                  onChange={(e) => setInWhite(Math.max(inBlack + 1, Math.min(255, Number(e.target.value))))}
                  className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-center text-emerald-400 focus:outline-none"
                />
              </div>
            </div>

            {/* Sliders for Black, Gamma, White */}
            <div className="space-y-1.5 pt-1">
              <input
                type="range"
                min="0"
                max={Math.max(1, inWhite - 1)}
                value={inBlack}
                onChange={(e) => setInBlack(Number(e.target.value))}
                className="w-full accent-red-500 cursor-pointer h-1.5"
              />
              <input
                type="range"
                min="0.1"
                max="3.0"
                step="0.02"
                value={inGamma}
                onChange={(e) => setInGamma(Number(e.target.value))}
                className="w-full accent-sky-400 cursor-pointer h-1.5"
              />
              <input
                type="range"
                min={inBlack + 1}
                max="255"
                value={inWhite}
                onChange={(e) => setInWhite(Number(e.target.value))}
                className="w-full accent-emerald-500 cursor-pointer h-1.5"
              />
            </div>
          </div>

          {/* Output Levels (Black, White) */}
          <div className="space-y-2 pt-2 border-t border-pea-border/50">
            <div className="flex items-center justify-between text-ui-xs font-medium text-pea-bright">
              <span>Output Levels</span>
              <div className="flex space-x-2 font-mono text-ui-xs">
                <input
                  type="number"
                  min="0"
                  max="255"
                  value={outBlack}
                  onChange={(e) => setOutBlack(Math.max(0, Math.min(255, Number(e.target.value))))}
                  className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-center focus:outline-none"
                />
                <input
                  type="number"
                  min="0"
                  max="255"
                  value={outWhite}
                  onChange={(e) => setOutWhite(Math.max(0, Math.min(255, Number(e.target.value))))}
                  className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-center focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="range"
                min="0"
                max="255"
                value={outBlack}
                onChange={(e) => setOutBlack(Number(e.target.value))}
                className="w-full accent-pea-accent cursor-pointer h-1.5"
              />
              <input
                type="range"
                min="0"
                max="255"
                value={outWhite}
                onChange={(e) => setOutWhite(Number(e.target.value))}
                className="w-full accent-pea-accent cursor-pointer h-1.5"
              />
            </div>
          </div>

          {/* Live Preview Toggle */}
          <label className="flex items-center space-x-2 text-ui-xs cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={preview}
              onChange={(e) => setPreview(e.target.checked)}
              className="accent-pea-accent rounded-xs"
            />
            <span>Preview changes on canvas</span>
          </label>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-3.5 py-2.5 bg-pea-darker border-t border-pea-border">
          <button
            onClick={handleCancel}
            className="px-3.5 py-1.5 text-xs text-pea-text hover:bg-pea-hover cursor-pointer rounded-xs"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            className="px-4 py-1.5 text-xs bg-pea-accent text-white font-medium hover:bg-pea-accentHover cursor-pointer rounded-xs flex items-center space-x-1"
          >
            <Check size={13} />
            <span>OK</span>
          </button>
        </div>
      </div>
    </div>
  );
};
