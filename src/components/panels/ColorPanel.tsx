import React, { useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { safeHexColor } from '../../utils/canvasHelper';
import { extractDominantPalette, ExtractedSwatch } from '../../utils/paletteExtractor';
import { Compositor } from '../../core/Compositor';
import { notify } from '../common/ToastContainer';
import { Pipette, Copy, Plus, Check } from 'lucide-react';

const DEFAULT_SWATCHES = [
  '#000000', '#ffffff', '#ef4444', '#f97316', '#f59e0b',
  '#10b981', '#06b6d4', '#3b82f6', '#6366f1', '#a855f7',
  '#ec4899', '#78716c', '#1e293b', '#334155', '#475569',
  '#dc2626', '#d97706', '#059669', '#2563eb', '#7c3aed',
];

function hexToRgb(hex: string): { r: number; g: number; b: number } {
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map((c) => c + c).join('');
  }
  const num = parseInt(clean, 16);
  if (isNaN(num) || clean.length !== 6) return { r: 255, g: 255, b: 255 };
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  };
}

function rgbToHex(r: number, g: number, b: number): string {
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const toHex = (v: number) => clamp(v).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

export const ColorPanel: React.FC = () => {
  const {
    foregroundColor,
    backgroundColor,
    setForegroundColor,
    setBackgroundColor,
    swapColors,
    resetColors,
    openColorPicker,
    layers,
    activeLayerId,
    document: doc,
  } = useEditorStore();

  const [activeTarget, setActiveTarget] = useState<'foreground' | 'background'>('foreground');
  const [extractedPalette, setExtractedPalette] = useState<ExtractedSwatch[]>([]);
  const [customSwatches, setCustomSwatches] = useState<string[]>([]);
  const [copiedHex, setCopiedHex] = useState<string | null>(null);

  const currentColor = activeTarget === 'foreground' ? foregroundColor : backgroundColor;
  const setCurrentColor = activeTarget === 'foreground' ? setForegroundColor : setBackgroundColor;

  const currentRgb = hexToRgb(safeHexColor(currentColor, '#ffffff'));

  const handleRgbChange = (channel: 'r' | 'g' | 'b', value: number) => {
    const next = { ...currentRgb, [channel]: Math.max(0, Math.min(255, value)) };
    setCurrentColor(rgbToHex(next.r, next.g, next.b));
  };

  const handleExtractPalette = () => {
    let swatches: ExtractedSwatch[] = [];

    if (layers.length > 0 && doc.width > 0 && doc.height > 0) {
      const compCanvas = document.createElement('canvas');
      const sampleW = 160;
      const sampleH = Math.max(1, Math.round((doc.height / doc.width) * sampleW));
      compCanvas.width = sampleW;
      compCanvas.height = sampleH;
      const cCtx = compCanvas.getContext('2d');
      if (cCtx) {
        cCtx.save();
        cCtx.scale(sampleW / doc.width, sampleH / doc.height);
        try {
          Compositor.compositeLayers(layers, cCtx, doc.width, doc.height, false);
          swatches = extractDominantPalette(compCanvas, 8);
        } catch {}
        cCtx.restore();
      }
    }

    if (swatches.length === 0) {
      const activeLayer = layers.find((l) => l.id === activeLayerId);
      if (activeLayer && activeLayer.canvas && activeLayer.canvas.width > 0) {
        swatches = extractDominantPalette(activeLayer.canvas, 8);
      }
    }

    if (swatches.length > 0) {
      setExtractedPalette(swatches);
      notify(`Extracted ${swatches.length} harmonic swatches from artwork`, 'success', 2500);
    } else {
      notify('Could not extract colors from blank canvas', 'info', 2000);
    }
  };

  const handleCopyHex = (hex: string, e: React.MouseEvent) => {
    e.stopPropagation();
    navigator.clipboard.writeText(hex).then(() => {
      setCopiedHex(hex);
      notify(`Copied ${hex} to clipboard`, 'info', 1500);
      setTimeout(() => setCopiedHex(null), 1500);
    });
  };

  const handleAddCustomSwatch = () => {
    const cleanHex = safeHexColor(currentColor, '#ffffff');
    if (!customSwatches.includes(cleanHex) && !DEFAULT_SWATCHES.includes(cleanHex)) {
      setCustomSwatches((prev) => [...prev, cleanHex]);
      notify(`Added ${cleanHex} to custom swatches`, 'success', 1800);
    }
  };

  return (
    <div className="flex flex-col h-full text-xs text-pea-text p-3 select-none space-y-4 bg-pea-panel overflow-y-auto custom-scrollbar">
      {/* Dual Foreground / Background Color Chips with Quick Swap & Reset */}
      <div className="flex items-center justify-between pb-2 border-b border-pea-border/50">
        <div className="relative w-14 h-12">
          {/* Background Chip */}
          <button
            type="button"
            onClick={() => setActiveTarget('background')}
            onDoubleClick={() => openColorPicker('background')}
            style={{ backgroundColor: safeHexColor(backgroundColor, '#000000') }}
            title="Background Color (Double-click to open picker)"
            className={`absolute bottom-0 right-0 w-8 h-8 rounded-xs border shadow-sm transition-all cursor-pointer ${
              activeTarget === 'background'
                ? 'border-pea-accent ring-2 ring-pea-accent z-10'
                : 'border-pea-border hover:border-pea-bright z-0'
            }`}
          />
          {/* Foreground Chip */}
          <button
            type="button"
            onClick={() => setActiveTarget('foreground')}
            onDoubleClick={() => openColorPicker('foreground')}
            style={{ backgroundColor: safeHexColor(foregroundColor, '#ffffff') }}
            title="Foreground Color (Double-click to open picker)"
            className={`absolute top-0 left-0 w-8 h-8 rounded-xs border shadow-sm transition-all cursor-pointer ${
              activeTarget === 'foreground'
                ? 'border-pea-accent ring-2 ring-pea-accent z-10'
                : 'border-pea-border hover:border-pea-bright z-0'
            }`}
          />
        </div>

        {/* Tools: Swap, Reset, Full Picker */}
        <div className="flex flex-col space-y-1">
          <div className="flex items-center space-x-1">
            <button
              type="button"
              onClick={swapColors}
              title="Swap Colors (X)"
              className="px-1.5 py-0.5 bg-pea-darkest border border-pea-border hover:border-pea-bright text-[11px] text-pea-bright rounded-2xs cursor-pointer"
            >
              ⇄
            </button>
            <button
              type="button"
              onClick={resetColors}
              title="Default B&W Colors (D)"
              className="px-1.5 py-0.5 bg-pea-darkest border border-pea-border hover:border-pea-bright text-[9px] text-pea-bright rounded-2xs cursor-pointer"
            >
              ⬛/⬜
            </button>
          </div>
          <button
            type="button"
            onClick={() => openColorPicker(activeTarget)}
            className="text-[10px] text-pea-accent hover:underline text-left cursor-pointer font-medium"
          >
            Color Picker...
          </button>
        </div>

        {/* Active Target Indicator & Hex */}
        <div className="w-24">
          <span className="block text-[9px] text-pea-text/60 uppercase font-semibold">
            {activeTarget === 'foreground' ? 'Foreground' : 'Background'}
          </span>
          <input
            type="text"
            value={currentColor}
            onChange={(e) => setCurrentColor(e.target.value)}
            className="w-full bg-pea-darkest border border-pea-border px-1.5 py-1 text-pea-bright font-mono text-xs focus:outline-none focus:border-pea-accent rounded-2xs"
          />
        </div>
      </div>

      {/* Real-time RGB Sliders */}
      <div className="space-y-2">
        <span className="block text-[10px] text-pea-text/70 uppercase font-semibold tracking-wider">
          RGB Sliders
        </span>

        {/* Red Slider */}
        <div className="flex items-center space-x-2">
          <span className="text-[10px] font-mono text-red-400 w-3">R</span>
          <input
            type="range"
            min={0}
            max={255}
            value={currentRgb.r}
            onChange={(e) => handleRgbChange('r', Number(e.target.value))}
            className="flex-1 h-1.5 bg-pea-darkest rounded-lg appearance-none cursor-pointer accent-red-500"
            style={{
              background: `linear-gradient(to right, rgb(0, ${currentRgb.g}, ${currentRgb.b}), rgb(255, ${currentRgb.g}, ${currentRgb.b}))`,
            }}
          />
          <input
            type="number"
            min={0}
            max={255}
            value={currentRgb.r}
            onChange={(e) => handleRgbChange('r', Number(e.target.value))}
            className="w-10 bg-pea-darkest border border-pea-border px-1 py-0.5 text-right font-mono text-[11px] text-pea-bright rounded-2xs focus:outline-none focus:border-pea-accent"
          />
        </div>

        {/* Green Slider */}
        <div className="flex items-center space-x-2">
          <span className="text-[10px] font-mono text-emerald-400 w-3">G</span>
          <input
            type="range"
            min={0}
            max={255}
            value={currentRgb.g}
            onChange={(e) => handleRgbChange('g', Number(e.target.value))}
            className="flex-1 h-1.5 bg-pea-darkest rounded-lg appearance-none cursor-pointer accent-emerald-500"
            style={{
              background: `linear-gradient(to right, rgb(${currentRgb.r}, 0, ${currentRgb.b}), rgb(${currentRgb.r}, 255, ${currentRgb.b}))`,
            }}
          />
          <input
            type="number"
            min={0}
            max={255}
            value={currentRgb.g}
            onChange={(e) => handleRgbChange('g', Number(e.target.value))}
            className="w-10 bg-pea-darkest border border-pea-border px-1 py-0.5 text-right font-mono text-[11px] text-pea-bright rounded-2xs focus:outline-none focus:border-pea-accent"
          />
        </div>

        {/* Blue Slider */}
        <div className="flex items-center space-x-2">
          <span className="text-[10px] font-mono text-blue-400 w-3">B</span>
          <input
            type="range"
            min={0}
            max={255}
            value={currentRgb.b}
            onChange={(e) => handleRgbChange('b', Number(e.target.value))}
            className="flex-1 h-1.5 bg-pea-darkest rounded-lg appearance-none cursor-pointer accent-blue-500"
            style={{
              background: `linear-gradient(to right, rgb(${currentRgb.r}, ${currentRgb.g}, 0), rgb(${currentRgb.r}, ${currentRgb.g}, 255))`,
            }}
          />
          <input
            type="number"
            min={0}
            max={255}
            value={currentRgb.b}
            onChange={(e) => handleRgbChange('b', Number(e.target.value))}
            className="w-10 bg-pea-darkest border border-pea-border px-1 py-0.5 text-right font-mono text-[11px] text-pea-bright rounded-2xs focus:outline-none focus:border-pea-accent"
          />
        </div>
      </div>

      {/* Smart Document Palette Extractor */}
      <div className="space-y-2 pt-2 border-t border-pea-border/50">
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-pea-text/70 uppercase font-semibold tracking-wider flex items-center space-x-1">
            <Pipette size={11} className="text-sky-400" />
            <span>Document Palette</span>
          </span>
          <button
            type="button"
            onClick={handleExtractPalette}
            className="px-2 py-0.5 bg-pea-darkest hover:bg-pea-hover text-sky-400 border border-pea-border hover:border-sky-400/50 rounded-2xs text-[10px] font-medium transition-colors cursor-pointer"
          >
            Extract Palette
          </button>
        </div>

        {extractedPalette.length > 0 ? (
          <div className="space-y-1.5 bg-pea-darkest/60 border border-pea-border/60 rounded-xs p-2">
            <div className="grid grid-cols-4 gap-1.5">
              {extractedPalette.map((swatch, idx) => (
                <div
                  key={idx}
                  onClick={() => setCurrentColor(swatch.hex)}
                  title={`${swatch.label}: ${swatch.hex} (${swatch.percentage ?? ''}%)`}
                  className="group relative flex flex-col items-center p-1 rounded-2xs hover:bg-pea-hover cursor-pointer transition-colors border border-transparent hover:border-pea-border"
                >
                  <div
                    style={{ backgroundColor: swatch.hex }}
                    className="w-full h-6 rounded-2xs border border-black/40 shadow-xs relative"
                  >
                    <button
                      type="button"
                      onClick={(e) => handleCopyHex(swatch.hex, e)}
                      title="Copy HEX"
                      className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center text-white transition-opacity rounded-2xs"
                    >
                      {copiedHex === swatch.hex ? <Check size={11} /> : <Copy size={11} />}
                    </button>
                  </div>
                  <span className="font-mono text-[9px] text-pea-bright mt-1 truncate max-w-full">
                    {swatch.hex}
                  </span>
                </div>
              ))}
            </div>
            <div className="text-[9px] text-pea-text/50 text-center">
              Click swatch to apply · hover to copy HEX
            </div>
          </div>
        ) : (
          <div className="text-[10px] text-pea-text/60 italic bg-pea-darkest/30 p-2 rounded-2xs text-center border border-dashed border-pea-border/60">
            Click "Extract Palette" to grab dominant colors from artwork
          </div>
        )}
      </div>

      {/* Preset & Custom Swatches Palette */}
      <div className="space-y-2 pt-2 border-t border-pea-border/50">
        <div className="flex items-center justify-between">
          <span className="text-[10px] text-pea-text/70 uppercase font-semibold tracking-wider">
            Preset Swatches
          </span>
          <button
            type="button"
            onClick={handleAddCustomSwatch}
            title="Save current color as swatch"
            className="flex items-center space-x-0.5 text-[10px] text-pea-accent hover:underline cursor-pointer"
          >
            <Plus size={10} />
            <span>Add Swatch</span>
          </button>
        </div>

        <div className="grid grid-cols-5 gap-1.5">
          {DEFAULT_SWATCHES.concat(customSwatches).map((color, idx) => (
            <button
              key={idx}
              onClick={() => setCurrentColor(color)}
              title={color}
              style={{ backgroundColor: color }}
              className={`h-6 rounded-2xs border border-black/30 hover:scale-105 transition-transform cursor-pointer ${
                currentColor.toLowerCase() === color.toLowerCase()
                  ? 'ring-2 ring-pea-accent'
                  : ''
              }`}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
