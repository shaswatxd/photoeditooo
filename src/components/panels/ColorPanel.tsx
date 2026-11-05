import React, { useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { safeHexColor } from '../../utils/canvasHelper';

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
  } = useEditorStore();

  const [activeTarget, setActiveTarget] = useState<'foreground' | 'background'>('foreground');

  const currentColor = activeTarget === 'foreground' ? foregroundColor : backgroundColor;
  const setCurrentColor = activeTarget === 'foreground' ? setForegroundColor : setBackgroundColor;

  const currentRgb = hexToRgb(safeHexColor(currentColor, '#ffffff'));

  const handleRgbChange = (channel: 'r' | 'g' | 'b', value: number) => {
    const next = { ...currentRgb, [channel]: Math.max(0, Math.min(255, value)) };
    setCurrentColor(rgbToHex(next.r, next.g, next.b));
  };

  return (
    <div className="flex flex-col h-full text-xs text-pea-text p-3 select-none space-y-4 bg-pea-panel overflow-y-auto">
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

      {/* Preset Swatches Palette */}
      <div>
        <div className="flex items-center justify-between mb-2">
          <span className="text-[10px] text-pea-text/70 uppercase font-semibold tracking-wider">
            Preset Swatches
          </span>
          <span className="text-[9px] text-pea-text/50">
            Applying to {activeTarget === 'foreground' ? 'FG' : 'BG'}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5">
          {DEFAULT_SWATCHES.map((color, idx) => (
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
