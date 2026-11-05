import React, { useState, useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Adjustments } from '../../core/filters/Adjustments';
import { X, Sun, Palette, RotateCcw } from 'lucide-react';

export const AdjustmentsModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();

  // Active Tab: Light or Color
  const [activeTab, setActiveTab] = useState<'light' | 'color'>('light');

  // Light adjustments
  const [exposure, setExposure] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [highlights, setHighlights] = useState(0);
  const [shadows, setShadows] = useState(0);
  const [brightness, setBrightness] = useState(0);

  // Color adjustments
  const [temperature, setTemperature] = useState(0);
  const [tint, setTint] = useState(0);
  const [vibrance, setVibrance] = useState(0);
  const [saturation, setSaturation] = useState(0);
  const [hue, setHue] = useState(0);

  const [preview, setPreview] = useState(true);

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const origDataRef = useRef<ImageData | null>(null);

  // Backup original layer pixels when modal opens
  useEffect(() => {
    if (modalOpen === 'adjustments' && activeLayer) {
      setExposure(0);
      setContrast(0);
      setHighlights(0);
      setShadows(0);
      setBrightness(0);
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

  // Live real-time single-pass preview on canvas
  useEffect(() => {
    if (!activeLayer || !origDataRef.current || modalOpen !== 'adjustments') return;

    if (!preview) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
      return;
    }

    const orig = origDataRef.current;
    const working = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);

    Adjustments.applyProAdjustments(working, {
      exposure,
      contrast,
      highlights,
      shadows,
      brightness,
      temperature,
      tint,
      vibrance,
      saturation,
      hue,
    });

    activeLayer.ctx.putImageData(working, 0, 0);
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
  }, [
    exposure,
    contrast,
    highlights,
    shadows,
    brightness,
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
    if (activeLayer && origDataRef.current) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      useEditorStore.setState({ layers: [...layers] });
    }
    openModal(null);
  };

  const handleApply = () => {
    if (!activeLayer) return;
    pushHistory('Apply Adjustments');
    origDataRef.current = null;
    openModal(null);
  };

  const handleResetLight = () => {
    setExposure(0);
    setContrast(0);
    setHighlights(0);
    setShadows(0);
    setBrightness(0);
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
          </div>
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
