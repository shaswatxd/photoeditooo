import React, { useState, useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Adjustments } from '../../core/filters/Adjustments';
import { filterRunner } from '../../core/workers/FilterRunner';
import { ProAdjustmentParams } from '../../core/workers/filterJob';
import { X, Sun, Palette, RotateCcw, Loader2 } from 'lucide-react';

export const AdjustmentsModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();

  // Active Tab: Light or Color
  const [activeTab, setActiveTab] = useState<'light' | 'color'>('light');

  // Light adjustments
  const [exposure, setExposure] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [highlights, setHighlights] = useState(0);
  const [shadows, setShadows] = useState(0);
  const [whites, setWhites] = useState(0);
  const [blacks, setBlacks] = useState(0);
  const [brightness, setBrightness] = useState(0);
  const [gamma, setGamma] = useState(1.0);
  const [clarity, setClarity] = useState(0);

  // Color adjustments
  const [temperature, setTemperature] = useState(0);
  const [tint, setTint] = useState(0);
  const [vibrance, setVibrance] = useState(0);
  const [saturation, setSaturation] = useState(0);
  const [hue, setHue] = useState(0);

  const [preview, setPreview] = useState(true);
  const [isRendering, setIsRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const origDataRef = useRef<ImageData | null>(null);
  const renderSeqRef = useRef(0);

  // Backup original layer pixels when modal opens
  useEffect(() => {
    if (modalOpen === 'adjustments' && activeLayer) {
      setExposure(0);
      setContrast(0);
      setHighlights(0);
      setShadows(0);
      setWhites(0);
      setBlacks(0);
      setBrightness(0);
      setGamma(1.0);
      setClarity(0);
      setTemperature(0);
      setTint(0);
      setVibrance(0);
      setSaturation(0);
      setHue(0);
      setPreview(true);

      const orig = activeLayer.ctx.getImageData(0, 0, activeLayer.width, activeLayer.height);
      const copy = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
      origDataRef.current = copy;
    } else {
      origDataRef.current = null;
    }
  }, [modalOpen, activeLayerId]);

  // Live preview: debounced and computed off the main thread so dragging a
  // slider never freezes the editor on large images.
  useEffect(() => {
    if (!activeLayer || !origDataRef.current || modalOpen !== 'adjustments') return;

    const orig = origDataRef.current;
    const seq = ++renderSeqRef.current;

    const commit = (pixels: Uint8ClampedArray) => {
      if (seq !== renderSeqRef.current) return;
      activeLayer.ctx.putImageData(
        new ImageData(new Uint8ClampedArray(pixels), orig.width, orig.height),
        0,
        0
      );
      activeLayer.invalidateRenderCache();
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    };

    if (!preview) {
      commit(orig.data);
      setIsRendering(false);
      return;
    }

    const adjustmentParams: ProAdjustmentParams = {
      exposure,
      contrast,
      highlights,
      shadows,
      whites,
      blacks,
      brightness,
      gamma,
      clarity,
      temperature,
      tint,
      vibrance,
      saturation,
      hue,
    };

    setIsRendering(true);
    const timer = setTimeout(() => {
      void filterRunner
        .run(orig.data, orig.width, orig.height, {
          kind: 'adjustments',
          adjustments: adjustmentParams,
        })
        .then((result) => {
          setRenderError(null);
          commit(result.pixels);
        })
        .catch((err: any) => {
          if (err?.message === 'Filter cancelled') return;
          // Last-resort fallback: apply on the main thread rather than failing.
          try {
            const copy = new Uint8ClampedArray(orig.data);
            Adjustments.applyProAdjustments(
              new ImageData(copy, orig.width, orig.height),
              adjustmentParams as any
            );
            commit(copy);
            setRenderError(null);
          } catch (fallbackErr: any) {
            setRenderError(fallbackErr?.message || 'Preview failed');
          }
        })
        .finally(() => {
          if (seq === renderSeqRef.current) setIsRendering(false);
        });
    }, 60);

    return () => clearTimeout(timer);
  }, [
    exposure,
    contrast,
    highlights,
    shadows,
    whites,
    blacks,
    brightness,
    gamma,
    clarity,
    temperature,
    tint,
    vibrance,
    saturation,
    hue,
    preview,
    activeLayer,
    modalOpen,
  ]);

  useEffect(() => {
    if (modalOpen !== 'adjustments') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, activeLayer, layers]);

  if (modalOpen !== 'adjustments') return null;

  const handleCancel = () => {
    renderSeqRef.current++;
    setIsRendering(false);
    if (activeLayer && origDataRef.current) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      activeLayer.invalidateRenderCache();
      useEditorStore.setState({ layers: [...layers] });
    }
    openModal(null);
  };

  const handleApply = () => {
    if (!activeLayer) return;
    // Invalidate any in-flight preview so a late worker result cannot overwrite
    // the committed image.
    renderSeqRef.current++;
    setIsRendering(false);
    pushHistory('Apply Adjustments');
    origDataRef.current = null;
    setRenderError(null);
    openModal(null);
  };

  const handleResetLight = () => {
    setExposure(0);
    setContrast(0);
    setHighlights(0);
    setShadows(0);
    setWhites(0);
    setBlacks(0);
    setBrightness(0);
    setGamma(1.0);
    setClarity(0);
  };

  const handleResetColor = () => {
    setTemperature(0);
    setTint(0);
    setVibrance(0);
    setSaturation(0);
    setHue(0);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3"
    >
      <div className="bg-pea-panel border border-pea-border w-[92vw] max-w-[420px] max-h-[90vh] overflow-y-auto shadow-2xl text-pea-text text-xs rounded-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-pea-darker border-b border-pea-border">
          <span className="font-semibold text-pea-bright text-xs tracking-wide">
            Adjustments & Camera Raw
          </span>
          <button
            onClick={handleCancel}
            className="text-pea-text/70 hover:text-pea-bright p-0.5 rounded cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Tab Switcher */}
        <div className="flex border-b border-pea-border bg-pea-darkest/50">
          <button
            type="button"
            onClick={() => setActiveTab('light')}
            className={`flex-1 py-2 flex items-center justify-center space-x-1.5 text-xs font-medium cursor-pointer transition-colors ${
              activeTab === 'light'
                ? 'text-pea-bright bg-pea-panel border-b-2 border-pea-accent'
                : 'text-pea-text/60 hover:text-pea-text'
            }`}
          >
            <Sun size={13} />
            <span>Light</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('color')}
            className={`flex-1 py-2 flex items-center justify-center space-x-1.5 text-xs font-medium cursor-pointer transition-colors ${
              activeTab === 'color'
                ? 'text-pea-bright bg-pea-panel border-b-2 border-pea-accent'
                : 'text-pea-text/60 hover:text-pea-text'
            }`}
          >
            <Palette size={13} />
            <span>Color</span>
          </button>
        </div>

        {/* Controls Body */}
        <div className="p-4 space-y-4">
          {activeTab === 'light' ? (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-pea-text/60 uppercase font-semibold">Tonal Balance</span>
                <button
                  type="button"
                  onClick={handleResetLight}
                  className="text-[10px] text-pea-accent hover:underline flex items-center space-x-1 cursor-pointer"
                >
                  <RotateCcw size={10} />
                  <span>Reset Light</span>
                </button>
              </div>

              {/* Exposure */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Exposure</span>
                  <span className="font-mono text-pea-bright">{exposure > 0 ? `+${exposure}` : exposure}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={exposure}
                  onChange={(e) => setExposure(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Contrast */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Contrast</span>
                  <span className="font-mono text-pea-bright">{contrast > 0 ? `+${contrast}` : contrast}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Highlights */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Highlights</span>
                  <span className="font-mono text-pea-bright">{highlights > 0 ? `+${highlights}` : highlights}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={highlights}
                  onChange={(e) => setHighlights(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Shadows */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Shadows</span>
                  <span className="font-mono text-pea-bright">{shadows > 0 ? `+${shadows}` : shadows}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={shadows}
                  onChange={(e) => setShadows(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Whites */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Whites</span>
                  <span className="font-mono text-pea-bright">{whites > 0 ? `+${whites}` : whites}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={whites}
                  onChange={(e) => setWhites(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Blacks */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Blacks</span>
                  <span className="font-mono text-pea-bright">{blacks > 0 ? `+${blacks}` : blacks}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={blacks}
                  onChange={(e) => setBlacks(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Brightness */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Brightness</span>
                  <span className="font-mono text-pea-bright">{brightness > 0 ? `+${brightness}` : brightness}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Clarity */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Clarity</span>
                  <span className="font-mono text-pea-bright">{clarity > 0 ? `+${clarity}` : clarity}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={clarity}
                  onChange={(e) => setClarity(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Gamma */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Gamma</span>
                  <span className="font-mono text-pea-bright">{gamma.toFixed(2)}</span>
                </div>
                <input
                  type="range"
                  min="0.2"
                  max="3.0"
                  step="0.05"
                  value={gamma}
                  onChange={(e) => setGamma(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] text-pea-text/60 uppercase font-semibold">White Balance & Grading</span>
                <button
                  type="button"
                  onClick={handleResetColor}
                  className="text-[10px] text-pea-accent hover:underline flex items-center space-x-1 cursor-pointer"
                >
                  <RotateCcw size={10} />
                  <span>Reset Color</span>
                </button>
              </div>

              {/* Temperature (Cool <-> Warm) */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Temperature (White Balance)</span>
                  <span className="font-mono text-pea-bright">{temperature > 0 ? `+${temperature}` : temperature}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={temperature}
                  onChange={(e) => setTemperature(Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
              </div>

              {/* Tint (Green <-> Magenta) */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Tint (Green / Magenta)</span>
                  <span className="font-mono text-pea-bright">{tint > 0 ? `+${tint}` : tint}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={tint}
                  onChange={(e) => setTint(Number(e.target.value))}
                  className="w-full accent-pink-500 cursor-pointer"
                />
              </div>

              {/* Vibrance */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Vibrance (Smart Saturation)</span>
                  <span className="font-mono text-pea-bright">{vibrance > 0 ? `+${vibrance}` : vibrance}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={vibrance}
                  onChange={(e) => setVibrance(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Saturation */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Saturation</span>
                  <span className="font-mono text-pea-bright">{saturation > 0 ? `+${saturation}` : saturation}</span>
                </div>
                <input
                  type="range"
                  min="-100"
                  max="100"
                  value={saturation}
                  onChange={(e) => setSaturation(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Hue Delta */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-[11px]">
                  <span>Hue Shift</span>
                  <span className="font-mono text-pea-bright">{hue}°</span>
                </div>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  value={hue}
                  onChange={(e) => setHue(Number(e.target.value))}
                  className="w-full accent-indigo-500 cursor-pointer"
                />
              </div>
            </div>
          )}

          {/* Preview Toggle Checkbox */}
          <div className="pt-2 border-t border-pea-border flex items-center justify-between">
            <label className="flex items-center space-x-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={preview}
                onChange={(e) => setPreview(e.target.checked)}
                className="accent-pea-accent cursor-pointer"
              />
              <span className="text-[11px] text-pea-bright font-medium">Live Canvas Preview</span>
            </label>
            {isRendering && (
              <span className="flex items-center space-x-1 text-[10px] text-pea-text/50 font-mono">
                <Loader2 size={10} className="animate-spin" />
                <span>rendering</span>
              </span>
            )}
          </div>
          {renderError && (
            <p role="alert" className="mt-1.5 text-[10px] text-red-300 bg-red-950/40 border border-red-900/60 rounded px-2 py-1">
              {renderError}
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end space-x-2 px-4 py-2.5 bg-pea-darker border-t border-pea-border">
          <button
            type="button"
            onClick={handleCancel}
            className="px-3.5 py-1 bg-pea-panel border border-pea-border hover:border-pea-bright text-pea-text hover:text-pea-bright rounded text-xs cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-4 py-1 bg-pea-accent hover:bg-pea-accent/90 text-white font-medium rounded text-xs cursor-pointer shadow-sm"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
