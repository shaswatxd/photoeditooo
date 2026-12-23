import { putWithinSelection } from '../../core/filters/putWithinSelection';
import { previewDocked } from '../ui';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { recordPixelEdit } from '../../store/pixelEdits';
import {
  Adjustments,
  ToneBalance,
  ChannelMixerMatrix,
  SelectiveColorData,
  SelectiveColorKey,
  CubeLUT3D,
} from '../../core/filters/Adjustments';
import { X, Check, RotateCcw, Upload, Palette } from 'lucide-react';

import { EscapeToCancel } from '../common/EscapeToCancel';
const GRADIENT_PRESETS: Record<string, { offset: number; color: string }[]> = {
  bw: [
    { offset: 0, color: '#000000' },
    { offset: 1, color: '#ffffff' },
  ],
  sepia: [
    { offset: 0, color: '#2b1d12' },
    { offset: 0.5, color: '#8f6540' },
    { offset: 1, color: '#f3e5d0' },
  ],
  sunset: [
    { offset: 0, color: '#1a0b2e' },
    { offset: 0.4, color: '#c81d77' },
    { offset: 0.75, color: '#ff6b35' },
    { offset: 1, color: '#ffdf6b' },
  ],
  cyberpunk: [
    { offset: 0, color: '#0d0221' },
    { offset: 0.5, color: '#00f5d4' },
    { offset: 1, color: '#ff007f' },
  ],
  emerald: [
    { offset: 0, color: '#041f1e' },
    { offset: 0.5, color: '#1e824c' },
    { offset: 1, color: '#d4fc79' },
  ],
};

export const ColorGradingModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();
  const activeLayer = layers.find((l) => l.id === activeLayerId);

  const [activeTab, setActiveTab] = useState<
    'color-balance' | 'channel-mixer' | 'selective-color' | 'gradient-map' | 'lut'
  >('color-balance');

  // 1. Color Balance state
  const [cbTone, setCbTone] = useState<'shadows' | 'midtones' | 'highlights'>('midtones');
  const [cbShadows, setCbShadows] = useState<ToneBalance>({ cyanRed: 0, magentaGreen: 0, yellowBlue: 0 });
  const [cbMidtones, setCbMidtones] = useState<ToneBalance>({ cyanRed: 0, magentaGreen: 0, yellowBlue: 0 });
  const [cbHighlights, setCbHighlights] = useState<ToneBalance>({ cyanRed: 0, magentaGreen: 0, yellowBlue: 0 });
  const [cbPreserveLum, setCbPreserveLum] = useState(true);

  // 2. Channel Mixer state
  const [cmOutput, setCmOutput] = useState<'red' | 'green' | 'blue' | 'mono'>('red');
  const [cmMatrix, setCmMatrix] = useState<ChannelMixerMatrix>({
    red: { r: 100, g: 0, b: 0, constant: 0 },
    green: { r: 0, g: 100, b: 0, constant: 0 },
    blue: { r: 0, g: 0, b: 100, constant: 0 },
    mono: { r: 40, g: 40, b: 20, constant: 0 },
    monochrome: false,
  });

  // 3. Selective Color state
  const [scColor, setScColor] = useState<SelectiveColorKey>('reds');
  const [scData, setScData] = useState<SelectiveColorData>({});
  const [scRelative, setScRelative] = useState(true);

  // 4. Gradient Map state
  const [gmPreset, setGmPreset] = useState<'bw' | 'sepia' | 'sunset' | 'cyberpunk' | 'emerald'>('sunset');

  // 5. LUT state
  const [lutObject, setLutObject] = useState<CubeLUT3D | null>(null);
  const [lutName, setLutName] = useState<string>('None');
  const [lutIntensity, setLutIntensity] = useState(1.0);

  const [preview, setPreview] = useState(true);
  const origDataRef = useRef<ImageData | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Snapshot original layer data when modal opens
  useEffect(() => {
    const layer = useEditorStore.getState().layers.find((l) => l.id === activeLayerId);
    if (modalOpen === 'color-grading' && layer) {
      const orig = layer.ctx.getImageData(0, 0, layer.width, layer.height);
      origDataRef.current = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
      setPreview(true);
    } else {
      origDataRef.current = null;
    }
  }, [modalOpen, activeLayerId]);

  const applyCurrentTabEffect = useCallback(
    (targetImg: ImageData) => {
      switch (activeTab) {
        case 'color-balance':
          Adjustments.applyColorBalance(
            targetImg,
            cbShadows,
            cbMidtones,
            cbHighlights,
            cbPreserveLum
          );
          break;
        case 'channel-mixer':
          Adjustments.applyChannelMixer(targetImg, cmMatrix);
          break;
        case 'selective-color':
          Adjustments.applySelectiveColor(targetImg, scData, scRelative);
          break;
        case 'gradient-map':
          Adjustments.applyGradientMap(targetImg, GRADIENT_PRESETS[gmPreset] || GRADIENT_PRESETS.bw);
          break;
        case 'lut':
          if (lutObject) {
            if (lutIntensity >= 0.99) {
              Adjustments.apply3DLUT(targetImg, lutObject);
            } else if (lutIntensity > 0) {
              const copy = new ImageData(
                new Uint8ClampedArray(targetImg.data),
                targetImg.width,
                targetImg.height
              );
              Adjustments.apply3DLUT(copy, lutObject);
              const d = targetImg.data;
              const cd = copy.data;
              const factor = lutIntensity;
              for (let i = 0; i < d.length; i += 4) {
                d[i] = Math.round(d[i] + (cd[i] - d[i]) * factor);
                d[i + 1] = Math.round(d[i + 1] + (cd[i + 1] - d[i + 1]) * factor);
                d[i + 2] = Math.round(d[i + 2] + (cd[i + 2] - d[i + 2]) * factor);
              }
            }
          }
          break;
      }
    },
    [
      activeTab,
      cbShadows,
      cbMidtones,
      cbHighlights,
      cbPreserveLum,
      cmMatrix,
      scData,
      scRelative,
      gmPreset,
      lutObject,
      lutIntensity,
    ]
  );

  // Live preview loop
  useEffect(() => {
    if (modalOpen !== 'color-grading' || !activeLayer || !origDataRef.current) return;

    const orig = origDataRef.current;
    const working = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);

    if (preview) {
      applyCurrentTabEffect(working);
    }

    putWithinSelection(activeLayer, origDataRef.current!, working);
    activeLayer.invalidateRenderCache();
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
  }, [modalOpen, activeLayer, preview, applyCurrentTabEffect]);

  if (modalOpen !== 'color-grading' || !activeLayer) return null;

  const handleCancel = () => {
    if (activeLayer && origDataRef.current) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      activeLayer.invalidateRenderCache();
      useEditorStore.setState({ layers: [...layers] });
    }
    openModal(null);
  };

  const handleApply = () => {
    if (!activeLayer) return;
    if (!preview && origDataRef.current) {
      const orig = origDataRef.current;
      const copy = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
      applyCurrentTabEffect(copy);
      putWithinSelection(activeLayer, orig, copy);
      activeLayer.invalidateRenderCache();
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    }
    const tabLabels: Record<string, string> = {
      'color-balance': 'Color balance',
      'channel-mixer': 'Channel mixer',
      'selective-color': 'Selective color',
      'gradient-map': 'Gradient map',
      lut: `3D LUT: ${lutName}`,
    };
    pushHistory(`Color grading: ${tabLabels[activeTab] || 'Grade'}`);
    // Not recorded for .cube files: the table is too large to save in an action.
    if (activeTab !== 'lut') {
      const params = {
        'color-balance': {
          shadows: cbShadows,
          midtones: cbMidtones,
          highlights: cbHighlights,
          preserveLuminosity: cbPreserveLum,
        },
        'channel-mixer': { ...cmMatrix },
        'selective-color': { adjustments: scData, relative: scRelative },
        'gradient-map': { stops: GRADIENT_PRESETS[gmPreset] },
      }[activeTab];
      recordPixelEdit({ kind: 'data', adjustment: { type: activeTab, params } }, tabLabels[activeTab]);
    }
    origDataRef.current = null;
    openModal(null);
  };

  const handleLoadCubeFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = Adjustments.parseCubeLUT(text);
      if (parsed) {
        setLutObject(parsed);
        setLutName(parsed.title || file.name.replace(/\.[^/.]+$/, ''));
      }
    } catch {
      // Allow re-selecting the same file after fixing it.
    } finally {
      input.value = '';
    }
  };

  const currentScValues = scData[scColor] || { cyan: 0, magenta: 0, yellow: 0, black: 0 };

  const updateScValue = (field: 'cyan' | 'magenta' | 'yellow' | 'black', val: number) => {
    setScData((prev) => ({
      ...prev,
      [scColor]: {
        ...(prev[scColor] || { cyan: 0, magenta: 0, yellow: 0, black: 0 }),
        [field]: val,
      },
    }));
  };

  const currentCb = cbTone === 'shadows' ? cbShadows : cbTone === 'midtones' ? cbMidtones : cbHighlights;
  const setCbCurrent = (val: Partial<ToneBalance>) => {
    if (cbTone === 'shadows') setCbShadows((p) => ({ ...p, ...val }));
    else if (cbTone === 'midtones') setCbMidtones((p) => ({ ...p, ...val }));
    else setCbHighlights((p) => ({ ...p, ...val }));
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !previewDocked()) handleCancel();
      }}
      className="preview-dock fixed inset-0 z-modal flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3 select-none animate-backdrop-enter"
    >
      <EscapeToCancel onEscape={handleCancel} />
      <div role="dialog" aria-modal="true" aria-label="Color grading" className="bg-pea-panel border border-pea-border w-[94vw] max-w-[480px] max-h-[92vh] flex flex-col shadow-2xl text-pea-text text-xs rounded-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2">
            <Palette size={14} className="text-pea-accent" />
            <span className="font-semibold text-pea-bright text-xs tracking-wide">
              Color grading
            </span>
          </div>
          <button
            type="button"
            aria-label="Close color grading"
            onClick={handleCancel}
            className="text-pea-text/70 hover:text-pea-bright p-0.5 rounded cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Studio Sub-Nav */}
        <div className="flex bg-pea-darkest/75 border-b border-pea-border overflow-x-auto text-ui-xs">
          <button
            onClick={() => setActiveTab('color-balance')}
            className={`px-3 py-2 border-b-2 font-medium shrink-0 transition-colors ${
              activeTab === 'color-balance'
                ? 'border-pea-accent text-pea-bright bg-pea-panel'
                : 'border-transparent text-pea-text/70 hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            Color balance
          </button>
          <button
            onClick={() => setActiveTab('channel-mixer')}
            className={`px-3 py-2 border-b-2 font-medium shrink-0 transition-colors ${
              activeTab === 'channel-mixer'
                ? 'border-pea-accent text-pea-bright bg-pea-panel'
                : 'border-transparent text-pea-text/70 hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            Channel mixer
          </button>
          <button
            onClick={() => setActiveTab('selective-color')}
            className={`px-3 py-2 border-b-2 font-medium shrink-0 transition-colors ${
              activeTab === 'selective-color'
                ? 'border-pea-accent text-pea-bright bg-pea-panel'
                : 'border-transparent text-pea-text/70 hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            Selective color
          </button>
          <button
            onClick={() => setActiveTab('gradient-map')}
            className={`px-3 py-2 border-b-2 font-medium shrink-0 transition-colors ${
              activeTab === 'gradient-map'
                ? 'border-pea-accent text-pea-bright bg-pea-panel'
                : 'border-transparent text-pea-text/70 hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            Gradient map
          </button>
          <button
            onClick={() => setActiveTab('lut')}
            className={`px-3 py-2 border-b-2 font-medium shrink-0 transition-colors ${
              activeTab === 'lut'
                ? 'border-pea-accent text-pea-bright bg-pea-panel'
                : 'border-transparent text-pea-text/70 hover:text-pea-bright hover:bg-pea-hover'
            }`}
          >
            3D LUT (.cube)
          </button>
        </div>

        {/* Tab Body */}
        <div className="p-4 space-y-4 overflow-y-auto flex-1">
          {/* TAB 1: COLOR BALANCE */}
          {activeTab === 'color-balance' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex bg-pea-darkest rounded p-0.5 space-x-1 border border-pea-border text-ui-xs">
                  {(['shadows', 'midtones', 'highlights'] as const).map((tone) => (
                    <button
                      key={tone}
                      onClick={() => setCbTone(tone)}
                      className={`px-2.5 py-1 rounded capitalize ${
                        cbTone === tone ? 'bg-pea-accent text-white font-medium' : 'text-pea-text/80 hover:text-pea-bright'
                      }`}
                    >
                      {tone}
                    </button>
                  ))}
                </div>
                <button
                  onClick={() => {
                    setCbShadows({ cyanRed: 0, magentaGreen: 0, yellowBlue: 0 });
                    setCbMidtones({ cyanRed: 0, magentaGreen: 0, yellowBlue: 0 });
                    setCbHighlights({ cyanRed: 0, magentaGreen: 0, yellowBlue: 0 });
                  }}
                  className="text-ui-xs text-pea-accent hover:underline flex items-center space-x-1"
                >
                  <RotateCcw size={10} />
                  <span>Reset all</span>
                </button>
              </div>

              {/* Cyan - Red */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-ui-xs">
                  <span className="text-cyan-400">Cyan</span>
                  <span className="font-mono text-pea-bright">{currentCb.cyanRed > 0 ? `+${currentCb.cyanRed}` : currentCb.cyanRed}</span>
                  <span className="text-red-400">Red</span>
                </div>
                <input aria-label="Cyan to red"
                  type="range"
                  min="-100"
                  max="100"
                  value={currentCb.cyanRed}
                  onChange={(e) => setCbCurrent({ cyanRed: Number(e.target.value) })}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Magenta - Green */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-ui-xs">
                  <span className="text-fuchsia-400">Magenta</span>
                  <span className="font-mono text-pea-bright">{currentCb.magentaGreen > 0 ? `+${currentCb.magentaGreen}` : currentCb.magentaGreen}</span>
                  <span className="text-emerald-400">Green</span>
                </div>
                <input aria-label="Magenta to green"
                  type="range"
                  min="-100"
                  max="100"
                  value={currentCb.magentaGreen}
                  onChange={(e) => setCbCurrent({ magentaGreen: Number(e.target.value) })}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              {/* Yellow - Blue */}
              <div className="space-y-1">
                <div className="flex justify-between items-center text-ui-xs">
                  <span className="text-yellow-400">Yellow</span>
                  <span className="font-mono text-pea-bright">{currentCb.yellowBlue > 0 ? `+${currentCb.yellowBlue}` : currentCb.yellowBlue}</span>
                  <span className="text-blue-400">Blue</span>
                </div>
                <input aria-label="Yellow to blue"
                  type="range"
                  min="-100"
                  max="100"
                  value={currentCb.yellowBlue}
                  onChange={(e) => setCbCurrent({ yellowBlue: Number(e.target.value) })}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>

              <label className="flex items-center space-x-2 text-ui-xs cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={cbPreserveLum}
                  onChange={(e) => setCbPreserveLum(e.target.checked)}
                  className="accent-pea-accent"
                />
                <span>Preserve luminosity</span>
              </label>
            </div>
          )}

          {/* TAB 2: CHANNEL MIXER */}
          {activeTab === 'channel-mixer' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="text-ui-xs text-pea-text/70">Output:</span>
                  <div className="flex bg-pea-darkest rounded p-0.5 border border-pea-border text-ui-xs">
                    {(['red', 'green', 'blue', 'mono'] as const).map((ch) => (
                      <button
                        key={ch}
                        onClick={() => {
                          setCmOutput(ch);
                          if (ch === 'mono') {
                            setCmMatrix((m) => ({ ...m, monochrome: true }));
                          } else {
                            setCmMatrix((m) => ({ ...m, monochrome: false }));
                          }
                        }}
                        className={`px-2 py-0.5 rounded uppercase ${
                          cmOutput === ch ? 'bg-pea-accent text-white font-medium' : 'text-pea-text/80 hover:text-pea-bright'
                        }`}
                      >
                        {ch}
                      </button>
                    ))}
                  </div>
                </div>
                <button
                  onClick={() =>
                    setCmMatrix({
                      red: { r: 100, g: 0, b: 0, constant: 0 },
                      green: { r: 0, g: 100, b: 0, constant: 0 },
                      blue: { r: 0, g: 0, b: 100, constant: 0 },
                      mono: { r: 40, g: 40, b: 20, constant: 0 },
                      monochrome: false,
                    })
                  }
                  className="text-ui-xs text-pea-accent hover:underline flex items-center space-x-1"
                >
                  <RotateCcw size={10} />
                  <span>Reset</span>
                </button>
              </div>

              {(() => {
                const cur =
                  cmOutput === 'mono'
                    ? cmMatrix.mono || { r: 40, g: 40, b: 20, constant: 0 }
                    : cmMatrix[cmOutput] || { r: 0, g: 0, b: 0, constant: 0 };

                const updateCur = (field: 'r' | 'g' | 'b' | 'constant', val: number) => {
                  setCmMatrix((prev) => {
                    if (cmOutput === 'mono') {
                      return {
                        ...prev,
                        mono: { ...(prev.mono || { r: 40, g: 40, b: 20, constant: 0 }), [field]: val },
                      };
                    }
                    return {
                      ...prev,
                      [cmOutput]: {
                        ...(prev[cmOutput] || { r: 0, g: 0, b: 0, constant: 0 }),
                        [field]: val,
                      },
                    };
                  });
                };

                return (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-ui-xs">
                        <span className="text-red-400">Source red</span>
                        <span className="font-mono text-pea-bright">{cur.r}%</span>
                      </div>
                      <input aria-label="Source red"
                        type="range"
                        min="-200"
                        max="200"
                        value={cur.r}
                        onChange={(e) => updateCur('r', Number(e.target.value))}
                        className="w-full accent-red-500 cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-ui-xs">
                        <span className="text-emerald-400">Source green</span>
                        <span className="font-mono text-pea-bright">{cur.g}%</span>
                      </div>
                      <input aria-label="Source green"
                        type="range"
                        min="-200"
                        max="200"
                        value={cur.g}
                        onChange={(e) => updateCur('g', Number(e.target.value))}
                        className="w-full accent-emerald-500 cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-ui-xs">
                        <span className="text-blue-400">Source blue</span>
                        <span className="font-mono text-pea-bright">{cur.b}%</span>
                      </div>
                      <input aria-label="Source blue"
                        type="range"
                        min="-200"
                        max="200"
                        value={cur.b}
                        onChange={(e) => updateCur('b', Number(e.target.value))}
                        className="w-full accent-blue-500 cursor-pointer"
                      />
                    </div>
                    <div className="space-y-1">
                      <div className="flex justify-between items-center text-ui-xs">
                        <span>Constant offset</span>
                        <span className="font-mono text-pea-bright">{cur.constant ?? 0}%</span>
                      </div>
                      <input aria-label="Constant offset"
                        type="range"
                        min="-100"
                        max="100"
                        value={cur.constant ?? 0}
                        onChange={(e) => updateCur('constant', Number(e.target.value))}
                        className="w-full accent-pea-accent cursor-pointer"
                      />
                    </div>
                    <div className="text-ui-xs text-pea-text/50 font-mono text-right">
                      Total weight: {cur.r + cur.g + cur.b}%
                    </div>
                  </div>
                );
              })()}
            </div>
          )}

          {/* TAB 3: SELECTIVE COLOR */}
          {activeTab === 'selective-color' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="text-ui-xs text-pea-text/70">Color zone:</span>
                  <select aria-label="Color zone"
                    value={scColor}
                    onChange={(e) => setScColor(e.target.value as SelectiveColorKey)}
                    className="bg-pea-darkest border border-pea-border text-pea-bright text-xs px-2 py-1 rounded"
                  >
                    <option value="reds">Reds</option>
                    <option value="yellows">Yellows</option>
                    <option value="greens">Greens</option>
                    <option value="cyans">Cyans</option>
                    <option value="blues">Blues</option>
                    <option value="magentas">Magentas</option>
                    <option value="whites">Whites</option>
                    <option value="neutrals">Neutrals</option>
                    <option value="blacks">Blacks</option>
                  </select>
                </div>
                <div className="flex items-center space-x-2 text-ui-xs">
                  <label className="flex items-center space-x-1 cursor-pointer">
                    <input
                      type="radio"
                      checked={scRelative}
                      onChange={() => setScRelative(true)}
                      className="accent-pea-accent"
                    />
                    <span>Relative</span>
                  </label>
                  <label className="flex items-center space-x-1 cursor-pointer">
                    <input
                      type="radio"
                      checked={!scRelative}
                      onChange={() => setScRelative(false)}
                      className="accent-pea-accent"
                    />
                    <span>Absolute</span>
                  </label>
                </div>
              </div>

              {/* CMYK Sliders */}
              <div className="space-y-3">
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-ui-xs">
                    <span className="text-cyan-400">Cyan</span>
                    <span className="font-mono text-pea-bright">{currentScValues.cyan > 0 ? `+${currentScValues.cyan}` : currentScValues.cyan}%</span>
                  </div>
                  <input aria-label="Cyan"
                    type="range"
                    min="-100"
                    max="100"
                    value={currentScValues.cyan}
                    onChange={(e) => updateScValue('cyan', Number(e.target.value))}
                    className="w-full accent-cyan-500 cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-ui-xs">
                    <span className="text-fuchsia-400">Magenta</span>
                    <span className="font-mono text-pea-bright">{currentScValues.magenta > 0 ? `+${currentScValues.magenta}` : currentScValues.magenta}%</span>
                  </div>
                  <input aria-label="Magenta"
                    type="range"
                    min="-100"
                    max="100"
                    value={currentScValues.magenta}
                    onChange={(e) => updateScValue('magenta', Number(e.target.value))}
                    className="w-full accent-fuchsia-500 cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-ui-xs">
                    <span className="text-yellow-400">Yellow</span>
                    <span className="font-mono text-pea-bright">{currentScValues.yellow > 0 ? `+${currentScValues.yellow}` : currentScValues.yellow}%</span>
                  </div>
                  <input aria-label="Yellow"
                    type="range"
                    min="-100"
                    max="100"
                    value={currentScValues.yellow}
                    onChange={(e) => updateScValue('yellow', Number(e.target.value))}
                    className="w-full accent-yellow-400 cursor-pointer"
                  />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-ui-xs">
                    <span>Black</span>
                    <span className="font-mono text-pea-bright">{currentScValues.black > 0 ? `+${currentScValues.black}` : currentScValues.black}%</span>
                  </div>
                  <input aria-label="Black"
                    type="range"
                    min="-100"
                    max="100"
                    value={currentScValues.black}
                    onChange={(e) => updateScValue('black', Number(e.target.value))}
                    className="w-full accent-pea-accent cursor-pointer"
                  />
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: GRADIENT MAP */}
          {activeTab === 'gradient-map' && (
            <div className="space-y-3.5">
              <span className="text-ui-xs text-pea-text/70 block">Select gradient ramp preset:</span>
              <div className="grid grid-cols-2 gap-2">
                {([
                  { id: 'sunset', label: 'Sunset glow', colors: 'from-purple-900 via-rose-600 to-amber-300' },
                  { id: 'cyberpunk', label: 'Cyberpunk neon', colors: 'from-blue-950 via-teal-500 to-pink-500' },
                  { id: 'sepia', label: 'Vintage sepia', colors: 'from-amber-950 via-amber-700 to-amber-100' },
                  { id: 'emerald', label: 'Emerald forest', colors: 'from-green-950 via-emerald-600 to-green-100' },
                  { id: 'bw', label: 'High contrast B&W', colors: 'from-black to-white' },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    onClick={() => setGmPreset(item.id)}
                    className={`flex flex-col p-2 rounded border text-left cursor-pointer transition-all ${
                      gmPreset === item.id
                        ? 'border-pea-accent bg-pea-hover'
                        : 'border-pea-border bg-pea-darkest hover:border-pea-text/40'
                    }`}
                  >
                    <div className={`h-4 w-full rounded-xs bg-linear-to-r ${item.colors} mb-1.5`} />
                    <span className="text-ui-xs font-medium text-pea-bright">{item.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* TAB 5: 3D LUT */}
          {activeTab === 'lut' && (
            <div className="space-y-4">
              <div className="p-3 bg-pea-darkest border border-pea-border rounded space-y-2">
                <span className="text-ui-xs font-semibold text-pea-bright block">Import .cube color lookup</span>
                <p className="text-ui-xs text-pea-text/70">
                  Load a .cube 3D lookup table (Adobe or DaVinci Resolve format) and apply it as a color grade.
                </p>
                <div className="flex items-center space-x-2 pt-1">
                  <input
                    type="file"
                    ref={fileInputRef}
                    accept=".cube"
                    onChange={handleLoadCubeFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 bg-pea-accent hover:bg-pea-accentHover text-white rounded text-ui-xs flex items-center space-x-1.5 font-medium cursor-pointer"
                  >
                    <Upload size={12} />
                    <span>Load .cube file...</span>
                  </button>
                  <span className="text-ui-xs text-pea-bright font-mono truncate max-w-[200px]">
                    {lutName}
                  </span>
                </div>
              </div>

              {lutObject && (
                <div className="space-y-1">
                  <div className="flex justify-between items-center text-ui-xs">
                    <span>LUT Intensity</span>
                    <span className="font-mono text-pea-bright">{Math.round(lutIntensity * 100)}%</span>
                  </div>
                  <input aria-label="LUT Intensity"
                    type="range"
                    min="0"
                    max="1"
                    step="0.01"
                    value={lutIntensity}
                    onChange={(e) => setLutIntensity(Number(e.target.value))}
                    className="w-full accent-pea-accent cursor-pointer"
                  />
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-pea-darker border-t border-pea-border">
          <label className="flex items-center space-x-2 text-ui-xs cursor-pointer">
            <input
              type="checkbox"
              checked={preview}
              onChange={(e) => setPreview(e.target.checked)}
              className="accent-pea-accent"
            />
            <span>Live preview</span>
          </label>

          <div className="flex items-center space-x-2">
            <button
              onClick={handleCancel}
              className="dlg-btn"
            >
              Cancel
            </button>
            <button
              onClick={handleApply}
              className="dlg-btn dlg-btn-primary"
            >
              <Check size={12} />
              <span>Apply grade</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
