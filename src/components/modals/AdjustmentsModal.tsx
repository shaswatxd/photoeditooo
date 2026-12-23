import { putWithinSelection } from '../../core/filters/putWithinSelection';
import { previewDocked } from '../ui';
import React, { useState, useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { recordPixelEdit } from '../../store/pixelEdits';
import { Adjustments } from '../../core/filters/Adjustments';
import { filterRunner } from '../../core/workers/FilterRunner';
import { ProAdjustmentParams } from '../../core/workers/filterJob';
import { X, Sun, Palette, RotateCcw, Loader2, Film } from 'lucide-react';

interface CinematicPreset {
  id: string;
  name: string;
  swatch: string;
  params: Partial<ProAdjustmentParams>;
}

const CINEMATIC_PRESETS: CinematicPreset[] = [
  {
    id: 'cyberpunk',
    name: 'Cyberpunk Neon',
    swatch: 'linear-gradient(135deg, #ec4899, #06b6d4)',
    params: { exposure: 8, contrast: 28, highlights: 15, shadows: -18, clarity: 22, temperature: -25, tint: 38, vibrance: 45, saturation: 20, hue: -8 },
  },
  {
    id: 'teal-orange',
    name: 'Teal & Orange',
    swatch: 'linear-gradient(135deg, #0d9488, #f97316)',
    params: { exposure: 5, contrast: 22, highlights: -10, shadows: 12, clarity: 18, temperature: 18, tint: -12, vibrance: 35, saturation: 12, hue: 0 },
  },
  {
    id: 'kodachrome',
    name: 'Kodachrome 64',
    swatch: 'linear-gradient(135deg, #b91c1c, #f59e0b)',
    params: { exposure: 4, contrast: 30, highlights: -15, shadows: -10, blacks: -12, clarity: 15, temperature: 22, tint: 8, vibrance: 28, saturation: 10, gamma: 0.95 },
  },
  {
    id: 'matte-noir',
    name: 'Matte Noir B&W',
    swatch: 'linear-gradient(135deg, #18181b, #a1a1aa)',
    params: { exposure: 0, contrast: 38, highlights: 12, shadows: 18, blacks: 22, clarity: 30, saturation: -100, vibrance: -100, gamma: 1.05 },
  },
  {
    id: 'golden-hour',
    name: 'Golden Hour',
    swatch: 'linear-gradient(135deg, #f59e0b, #fde047)',
    params: { exposure: 10, contrast: 12, highlights: 8, shadows: 16, temperature: 42, tint: 10, vibrance: 30, saturation: 14, gamma: 1.05 },
  },
  {
    id: 'fuji-velvia',
    name: 'Fuji Velvia Vivid',
    swatch: 'linear-gradient(135deg, #16a34a, #2563eb)',
    params: { exposure: 2, contrast: 26, whites: 10, blacks: -15, clarity: 20, temperature: -6, vibrance: 48, saturation: 24 },
  },
  {
    id: 'arctic-cold',
    name: 'Arctic Frost',
    swatch: 'linear-gradient(135deg, #0284c7, #e0f2fe)',
    params: { exposure: 12, contrast: 16, highlights: 20, shadows: 8, clarity: 15, temperature: -45, tint: -8, vibrance: 15, saturation: -12 },
  },
  {
    id: 'faded-retro',
    name: 'Faded Vintage',
    swatch: 'linear-gradient(135deg, #78716c, #fcd34d)',
    params: { exposure: 6, contrast: -18, highlights: -20, shadows: 28, blacks: 25, temperature: 20, tint: 6, vibrance: -10, saturation: -22, gamma: 1.1 },
  },
  {
    id: 'high-pop',
    name: 'HDR Clarity Pop',
    swatch: 'linear-gradient(135deg, #7c3aed, #f43f5e)',
    params: { exposure: 6, contrast: 32, highlights: -22, shadows: 26, whites: 18, blacks: -14, clarity: 42, vibrance: 32 },
  },
  {
    id: 'sepia-warmth',
    name: 'Warm Sepia Tone',
    swatch: 'linear-gradient(135deg, #78350f, #d97706)',
    params: { exposure: 4, contrast: 15, shadows: 10, temperature: 58, tint: 16, saturation: -55, vibrance: -20 },
  },
  {
    id: 'emerald-forest',
    name: 'Emerald Cinema',
    swatch: 'linear-gradient(135deg, #064e3b, #10b981)',
    params: { exposure: -4, contrast: 20, shadows: 14, blacks: -10, clarity: 16, temperature: -14, tint: -28, vibrance: 22, hue: -6 },
  },
  {
    id: 'pastel-dream',
    name: 'Pastel Dream',
    swatch: 'linear-gradient(135deg, #f9a8d4, #a5b4fc)',
    params: { exposure: 14, contrast: -14, highlights: -12, shadows: 30, whites: 12, clarity: -15, temperature: 8, tint: 18, vibrance: 20, saturation: -14, gamma: 1.12 },
  },
];

export const AdjustmentsModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();

  // Active Tab: Light, Color, or Cinematic Presets
  const [activeTab, setActiveTab] = useState<'light' | 'color' | 'presets'>('light');
  const [activePresetId, setActivePresetId] = useState<string | null>(null);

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
    const layer = useEditorStore.getState().layers.find((l) => l.id === activeLayerId);
    if (modalOpen === 'adjustments' && layer) {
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

      const orig = layer.ctx.getImageData(0, 0, layer.width, layer.height);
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
      putWithinSelection(
        activeLayer,
        orig,
        new ImageData(new Uint8ClampedArray(pixels), orig.width, orig.height)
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
        .catch((err: unknown) => {
          if (err instanceof Error && err.message === 'Filter cancelled') return;
          // Last-resort fallback: apply on the main thread rather than failing.
          try {
            const copy = new Uint8ClampedArray(orig.data);
            Adjustments.applyProAdjustments(
              new ImageData(copy, orig.width, orig.height),
              adjustmentParams
            );
            commit(copy);
            setRenderError(null);
          } catch (fallbackErr: unknown) {
            setRenderError(fallbackErr instanceof Error ? fallbackErr.message : 'Preview failed');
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

  const handleCancelRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (modalOpen !== 'adjustments') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCancelRef.current();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen]);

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
  handleCancelRef.current = handleCancel;

  const handleApply = () => {
    if (!activeLayer) return;
    // Invalidate any in-flight preview so a late worker result cannot overwrite
    // the committed image.
    renderSeqRef.current++;
    const adjustments: ProAdjustmentParams = {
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
    // Flush current slider values synchronously when a preview was still pending or toggled off.
    if (origDataRef.current && (isRendering || !preview)) {
      const orig = origDataRef.current;
      const copy = new Uint8ClampedArray(orig.data);
      Adjustments.applyProAdjustments(new ImageData(copy, orig.width, orig.height), adjustments);
      putWithinSelection(
        activeLayer,
        orig,
        new ImageData(copy, orig.width, orig.height)
      );
      activeLayer.invalidateRenderCache();
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    }
    setIsRendering(false);
    pushHistory('Apply adjustments');
    recordPixelEdit({ kind: 'adjustments', adjustments }, 'Adjustments');
    origDataRef.current = null;
    setRenderError(null);
    openModal(null);
  };
  handleCancelRef.current = handleCancel;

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

  const applyCinematicPreset = (preset: CinematicPreset) => {
    const p = preset.params;
    setActivePresetId(preset.id);
    setExposure(p.exposure ?? 0);
    setContrast(p.contrast ?? 0);
    setHighlights(p.highlights ?? 0);
    setShadows(p.shadows ?? 0);
    setWhites(p.whites ?? 0);
    setBlacks(p.blacks ?? 0);
    setBrightness(p.brightness ?? 0);
    setGamma(p.gamma ?? 1.0);
    setClarity(p.clarity ?? 0);
    setTemperature(p.temperature ?? 0);
    setTint(p.tint ?? 0);
    setVibrance(p.vibrance ?? 0);
    setSaturation(p.saturation ?? 0);
    setHue(p.hue ?? 0);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !previewDocked()) handleCancel();
      }}
      className="preview-dock fixed inset-0 z-modal flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3 animate-backdrop-enter"
    >
      <div role="dialog" aria-modal="true" aria-label="Adjustments" className="bg-pea-panel border border-pea-border w-[92vw] max-w-[420px] max-h-[90vh] overflow-y-auto shadow-2xl text-pea-text text-xs rounded-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-pea-darker border-b border-pea-border">
          <span className="font-semibold text-pea-bright text-xs tracking-wide">
            Adjustments
          </span>
          <button
            type="button"
            aria-label="Close adjustments"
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
          <button
            type="button"
            onClick={() => setActiveTab('presets')}
            className={`flex-1 py-2 flex items-center justify-center space-x-1.5 text-xs font-medium cursor-pointer transition-colors ${
              activeTab === 'presets'
                ? 'text-pea-bright bg-pea-panel border-b-2 border-pea-accent'
                : 'text-pea-text/60 hover:text-pea-text'
            }`}
          >
            <Film size={13} />
            <span>Presets</span>
          </button>
        </div>

        {/* Controls Body */}
        <div className="p-4 space-y-4">
          {activeTab === 'light' ? (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-ui-xs text-pea-text/60 font-semibold">Tonal balance</span>
                <button
                  type="button"
                  onClick={handleResetLight}
                  className="text-ui-xs text-pea-accent hover:underline flex items-center space-x-1 cursor-pointer"
                >
                  <RotateCcw size={10} />
                  <span>Reset light</span>
                </button>
              </div>

              {/* Exposure */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Exposure</span>
                  <span className="font-mono text-pea-bright">{exposure > 0 ? `+${exposure}` : exposure}</span>
                </div>
                <input aria-label="Exposure"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Contrast</span>
                  <span className="font-mono text-pea-bright">{contrast > 0 ? `+${contrast}` : contrast}</span>
                </div>
                <input aria-label="Contrast"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Highlights</span>
                  <span className="font-mono text-pea-bright">{highlights > 0 ? `+${highlights}` : highlights}</span>
                </div>
                <input aria-label="Highlights"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Shadows</span>
                  <span className="font-mono text-pea-bright">{shadows > 0 ? `+${shadows}` : shadows}</span>
                </div>
                <input aria-label="Shadows"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Whites</span>
                  <span className="font-mono text-pea-bright">{whites > 0 ? `+${whites}` : whites}</span>
                </div>
                <input aria-label="Whites"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Blacks</span>
                  <span className="font-mono text-pea-bright">{blacks > 0 ? `+${blacks}` : blacks}</span>
                </div>
                <input aria-label="Blacks"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Brightness</span>
                  <span className="font-mono text-pea-bright">{brightness > 0 ? `+${brightness}` : brightness}</span>
                </div>
                <input aria-label="Brightness"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Clarity</span>
                  <span className="font-mono text-pea-bright">{clarity > 0 ? `+${clarity}` : clarity}</span>
                </div>
                <input aria-label="Clarity"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Gamma</span>
                  <span className="font-mono text-pea-bright">{gamma.toFixed(2)}</span>
                </div>
                <input aria-label="Gamma"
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
          ) : activeTab === 'presets' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-ui-xs text-pea-text/60 font-semibold">
                  Preset looks
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActivePresetId(null);
                    handleResetLight();
                    handleResetColor();
                  }}
                  className="text-ui-xs text-pea-accent hover:underline flex items-center space-x-1 cursor-pointer"
                >
                  <RotateCcw size={10} />
                  <span>Reset all</span>
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {CINEMATIC_PRESETS.map((preset) => {
                  const isSelected = activePresetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyCinematicPreset(preset)}
                      className={`flex items-center space-x-2 p-2 rounded border text-left cursor-pointer transition-all ${
                        isSelected
                          ? 'bg-pea-accent/20 border-pea-accent text-pea-bright shadow-2xs'
                          : 'bg-pea-darkest/80 border-pea-border hover:border-pea-text/40 text-pea-text hover:text-pea-bright'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full shrink-0 border border-white/20 shadow-inner"
                        style={{ background: preset.swatch }}
                      />
                      <span className="text-ui-xs font-medium truncate">{preset.name}</span>
                    </button>
                  );
                })}
              </div>
              <p className="text-ui-xs text-pea-text/50">
                Select a look, then fine-tune individual sliders in the Light & Color tabs.
              </p>
            </div>
          ) : (
            <div className="space-y-3.5">
              <div className="flex items-center justify-between">
                <span className="text-ui-xs text-pea-text/60 font-semibold">White balance & grading</span>
                <button
                  type="button"
                  onClick={handleResetColor}
                  className="text-ui-xs text-pea-accent hover:underline flex items-center space-x-1 cursor-pointer"
                >
                  <RotateCcw size={10} />
                  <span>Reset color</span>
                </button>
              </div>

              {/* Temperature (Cool <-> Warm) */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Temperature (white balance)</span>
                  <span className="font-mono text-pea-bright">{temperature > 0 ? `+${temperature}` : temperature}</span>
                </div>
                <input aria-label="Temperature (white balance)"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Tint (green / magenta)</span>
                  <span className="font-mono text-pea-bright">{tint > 0 ? `+${tint}` : tint}</span>
                </div>
                <input aria-label="Tint (green / magenta)"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Vibrance (smart saturation)</span>
                  <span className="font-mono text-pea-bright">{vibrance > 0 ? `+${vibrance}` : vibrance}</span>
                </div>
                <input aria-label="Vibrance (smart saturation)"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Saturation</span>
                  <span className="font-mono text-pea-bright">{saturation > 0 ? `+${saturation}` : saturation}</span>
                </div>
                <input aria-label="Saturation"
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
                <div className="flex justify-between items-center text-ui-xs">
                  <span>Hue Shift</span>
                  <span className="font-mono text-pea-bright">{hue}°</span>
                </div>
                <input aria-label="Hue Shift"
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
            <label className="flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={preview}
                onChange={(e) => setPreview(e.target.checked)}
                className="accent-pea-accent cursor-pointer"
              />
              <span className="text-ui-xs text-pea-bright font-medium">Live canvas preview</span>
            </label>
            {isRendering && (
              <span className="flex items-center space-x-1 text-ui-xs text-pea-text/50 font-mono">
                <Loader2 size={10} className="animate-spin" />
                <span>rendering</span>
              </span>
            )}
          </div>
          {renderError && (
            <p role="alert" className="mt-1.5 text-ui-xs text-red-300 bg-red-950/40 border border-red-900/60 rounded px-2 py-1">
              {renderError}
            </p>
          )}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-end space-x-2 px-4 py-2.5 bg-pea-darker border-t border-pea-border">
          <button
            type="button"
            onClick={handleCancel}
            className="dlg-btn"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="dlg-btn dlg-btn-primary"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
