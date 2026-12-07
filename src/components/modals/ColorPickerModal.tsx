import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { X, Check } from 'lucide-react';
import { safeHexColor } from '../../utils/canvasHelper';

// Color conversion helpers
function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    return isNaN(r) || isNaN(g) || isNaN(b) ? null : { r, g, b };
  }
  if (clean.length === 6) {
    const r = parseInt(clean.substring(0, 2), 16);
    const g = parseInt(clean.substring(2, 4), 16);
    const b = parseInt(clean.substring(4, 6), 16);
    return isNaN(r) || isNaN(g) || isNaN(b) ? null : { r, g, b };
  }
  return null;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (c: number) => {
    const clamped = Math.max(0, Math.min(255, Math.round(c)));
    return clamped.toString(16).padStart(2, '0');
  };
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
}

function rgbToHsv(r: number, g: number, b: number): { h: number; s: number; v: number } {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  const s = max === 0 ? 0 : d / max;
  const v = max;

  if (d !== 0) {
    if (max === rn) {
      h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    } else if (max === gn) {
      h = ((bn - rn) / d + 2) * 60;
    } else {
      h = ((rn - gn) / d + 4) * 60;
    }
  }

  return { h: Math.round(h), s: Math.round(s * 100), v: Math.round(v * 100) };
}

function hsvToRgb(h: number, s: number, v: number): { r: number; g: number; b: number } {
  const hn = (h % 360 + 360) % 360;
  const sn = Math.max(0, Math.min(100, s)) / 100;
  const vn = Math.max(0, Math.min(100, v)) / 100;

  const c = vn * sn;
  const x = c * (1 - Math.abs(((hn / 60) % 2) - 1));
  const m = vn - c;

  let rn = 0;
  let gn = 0;
  let bn = 0;

  if (hn >= 0 && hn < 60) {
    rn = c; gn = x; bn = 0;
  } else if (hn >= 60 && hn < 120) {
    rn = x; gn = c; bn = 0;
  } else if (hn >= 120 && hn < 180) {
    rn = 0; gn = c; bn = x;
  } else if (hn >= 180 && hn < 240) {
    rn = 0; gn = x; bn = c;
  } else if (hn >= 240 && hn < 300) {
    rn = x; gn = 0; bn = c;
  } else {
    rn = c; gn = 0; bn = x;
  }

  return {
    r: Math.round((rn + m) * 255),
    g: Math.round((gn + m) * 255),
    b: Math.round((bn + m) * 255),
  };
}

const PALETTE = [
  '#000000', '#ffffff', '#ef4444', '#f97316', '#f59e0b',
  '#10b981', '#06b6d4', '#3b82f6', '#6366f1', '#a855f7',
  '#ec4899', '#78716c', '#1e293b', '#334155', '#475569',
  '#dc2626',
];

export const ColorPickerModal: React.FC = () => {
  const {
    colorPickerOpen,
    colorPickerTarget,
    closeColorPicker,
    foregroundColor,
    backgroundColor,
    setForegroundColor,
    setBackgroundColor,
  } = useEditorStore();

  const initialColor = colorPickerTarget === 'background' ? backgroundColor : foregroundColor;

  const [hue, setHue] = useState(0);
  const [sat, setSat] = useState(100);
  const [val, setVal] = useState(100);
  const [rgb, setRgb] = useState({ r: 255, g: 255, b: 255 });
  const [hexInput, setHexInput] = useState('#ffffff');
  const [originalColor, setOriginalColor] = useState('#ffffff');

  const spectrumCanvasRef = useRef<HTMLCanvasElement>(null);
  const hueCanvasRef = useRef<HTMLCanvasElement>(null);
  const isDraggingSpectrumRef = useRef(false);
  const isDraggingHueRef = useRef(false);

  // Sync state whenever modal opens
  useEffect(() => {
    if (!colorPickerOpen) return;
    const cleanHex = safeHexColor(initialColor, '#ffffff');
    setOriginalColor(cleanHex);
    setHexInput(cleanHex);
    const parsed = hexToRgb(cleanHex) || { r: 255, g: 255, b: 255 };
    setRgb(parsed);
    const hsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
    setHue(hsv.h);
    setSat(hsv.s);
    setVal(hsv.v);
  }, [colorPickerOpen, initialColor]);

  // Redraw 2D Saturation-Brightness Spectrum
  const drawSpectrum = useCallback(() => {
    const canvas = spectrumCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // 1. Base pure hue
    ctx.fillStyle = `hsl(${hue}, 100%, 50%)`;
    ctx.fillRect(0, 0, w, h);

    // 2. White horizontal gradient (Saturation: 0% -> 100%)
    const whiteGrad = ctx.createLinearGradient(0, 0, w, 0);
    whiteGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    whiteGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = whiteGrad;
    ctx.fillRect(0, 0, w, h);

    // 3. Black vertical gradient (Brightness/Value: 100% -> 0%)
    const blackGrad = ctx.createLinearGradient(0, 0, 0, h);
    blackGrad.addColorStop(0, 'rgba(0, 0, 0, 0)');
    blackGrad.addColorStop(1, 'rgba(0, 0, 0, 1)');
    ctx.fillStyle = blackGrad;
    ctx.fillRect(0, 0, w, h);

    // 4. Reticle indicator
    const rx = (sat / 100) * w;
    const ry = (1 - val / 100) * h;

    ctx.save();
    ctx.beginPath();
    ctx.arc(rx, ry, 6, 0, Math.PI * 2);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(rx, ry, 5, 0, Math.PI * 2);
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }, [hue, sat, val]);

  // Redraw vertical Hue strip
  const drawHueStrip = useCallback(() => {
    const canvas = hueCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0 / 6, '#ff0000');
    grad.addColorStop(1 / 6, '#ffff00');
    grad.addColorStop(2 / 6, '#00ff00');
    grad.addColorStop(3 / 6, '#00ffff');
    grad.addColorStop(4 / 6, '#0000ff');
    grad.addColorStop(5 / 6, '#ff00ff');
    grad.addColorStop(6 / 6, '#ff0000');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Hue indicator notch
    const ny = (hue / 360) * h;
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 1.5;

    ctx.beginPath();
    ctx.rect(0, Math.max(0, Math.min(h - 4, ny - 2)), w, 4);
    ctx.fill();
    ctx.stroke();
  }, [hue]);

  useEffect(() => {
    if (colorPickerOpen) {
      drawSpectrum();
      drawHueStrip();
    }
  }, [colorPickerOpen, drawSpectrum, drawHueStrip]);

  // Update RGB & Hex when HSV changes
  const applyHsv = (newH: number, newS: number, newV: number) => {
    setHue(newH);
    setSat(newS);
    setVal(newV);
    const newRgb = hsvToRgb(newH, newS, newV);
    setRgb(newRgb);
    setHexInput(rgbToHex(newRgb.r, newRgb.g, newRgb.b));
  };

  // Spectrum interaction
  const handleSpectrumPointer = (clientX: number, clientY: number) => {
    const canvas = spectrumCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(rect.width, clientX - rect.left));
    const y = Math.max(0, Math.min(rect.height, clientY - rect.top));

    const newS = Math.round((x / rect.width) * 100);
    const newV = Math.round((1 - y / rect.height) * 100);
    applyHsv(hue, newS, newV);
  };

  // Hue strip interaction
  const handleHuePointer = (clientY: number) => {
    const canvas = hueCanvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const y = Math.max(0, Math.min(rect.height, clientY - rect.top));
    const newH = Math.round((y / rect.height) * 360) % 360;
    applyHsv(newH, sat, val);
  };

  const spectrumPointerRef = useRef(handleSpectrumPointer);
  const huePointerRef = useRef(handleHuePointer);
  spectrumPointerRef.current = handleSpectrumPointer;
  huePointerRef.current = handleHuePointer;

  // Global mouse up for continuous dragging
  useEffect(() => {
    const handleGlobalPointerMove = (e: PointerEvent) => {
      if (isDraggingSpectrumRef.current) {
        spectrumPointerRef.current(e.clientX, e.clientY);
      } else if (isDraggingHueRef.current) {
        huePointerRef.current(e.clientY);
      }
    };
    const handleGlobalPointerUp = () => {
      isDraggingSpectrumRef.current = false;
      isDraggingHueRef.current = false;
    };

    window.addEventListener('pointermove', handleGlobalPointerMove);
    window.addEventListener('pointerup', handleGlobalPointerUp);
    return () => {
      window.removeEventListener('pointermove', handleGlobalPointerMove);
      window.removeEventListener('pointerup', handleGlobalPointerUp);
    };
  }, []);

  // Handle direct Hex input change
  const handleHexChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setHexInput(val);
    const parsed = hexToRgb(val);
    if (parsed) {
      setRgb(parsed);
      const hsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
      setHue(hsv.h);
      setSat(hsv.s);
      setVal(hsv.v);
    }
  };

  // Handle RGB direct inputs
  const handleRgbChange = (channel: 'r' | 'g' | 'b', valStr: string) => {
    const num = Math.max(0, Math.min(255, Number(valStr) || 0));
    const newRgb = { ...rgb, [channel]: num };
    setRgb(newRgb);
    setHexInput(rgbToHex(newRgb.r, newRgb.g, newRgb.b));
    const hsv = rgbToHsv(newRgb.r, newRgb.g, newRgb.b);
    setHue(hsv.h);
    setSat(hsv.s);
    setVal(hsv.v);
  };

  // Commit selected color to store
  const handleCommit = useCallback(() => {
    const finalHex = safeHexColor(hexInput, '#ffffff');
    if (colorPickerTarget === 'background') {
      setBackgroundColor(finalHex);
    } else {
      setForegroundColor(finalHex);
    }
    closeColorPicker();
  }, [hexInput, colorPickerTarget, setBackgroundColor, setForegroundColor, closeColorPicker]);

  // Keyboard accessibility: Escape to cancel, Enter to commit
  useEffect(() => {
    if (!colorPickerOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Keeps a dialog underneath (e.g. Layer Styles) open.
        e.preventDefault();
        closeColorPicker();
      } else if (e.key === 'Enter') {
        handleCommit();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [colorPickerOpen, closeColorPicker, handleCommit]);

  if (!colorPickerOpen) return null;

  const currentHex = safeHexColor(hexInput, '#ffffff');

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) closeColorPicker();
      }}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 select-none"
    >
      <div className="bg-pea-panel border border-pea-border rounded-xs shadow-2xl w-full max-w-[540px] text-xs text-pea-text animate-fade-in">
        {/* Header */}
        <div className="h-9 bg-pea-darker border-b border-pea-border px-3.5 flex items-center justify-between">
          <span className="font-semibold text-pea-bright">
            Color picker ({colorPickerTarget === 'background' ? 'background color' : 'foreground color'})
          </span>
          <button
            onClick={closeColorPicker}
            className="text-pea-text hover:text-white p-1 rounded-xs transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 flex flex-col sm:flex-row gap-4">
          {/* Left: 2D Spectrum & Hue Strip */}
          <div className="flex gap-3 shrink-0">
            {/* 256x256 Saturation / Value Canvas */}
            <div className="relative border border-pea-border shadow-xs">
              <canvas
                ref={spectrumCanvasRef}
                width={256}
                height={256}
                onPointerDown={(e) => {
                  isDraggingSpectrumRef.current = true;
                  handleSpectrumPointer(e.clientX, e.clientY);
                }}
                className="cursor-crosshair block"
              />
            </div>

            {/* Vertical Hue Rainbow Strip */}
            <div className="relative border border-pea-border shadow-xs">
              <canvas
                ref={hueCanvasRef}
                width={28}
                height={256}
                onPointerDown={(e) => {
                  isDraggingHueRef.current = true;
                  handleHuePointer(e.clientY);
                }}
                className="cursor-pointer block"
              />
            </div>
          </div>

          {/* Right: Color Previews, Inputs, and Actions */}
          <div className="flex-1 flex flex-col justify-between space-y-3">
            {/* Current vs New Comparator */}
            <div>
              <span className="block text-ui-xs font-medium text-pea-bright mb-1">Preview</span>
              <div className="flex h-12 border border-pea-border rounded-xs overflow-hidden shadow-xs">
                <div
                  style={{ backgroundColor: currentHex }}
                  title="New color"
                  className="flex-1 flex items-center justify-center font-mono text-ui-xs text-white/80 shadow-inner"
                >
                  New
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const parsed = hexToRgb(originalColor) || { r: 255, g: 255, b: 255 };
                    setRgb(parsed);
                    setHexInput(originalColor);
                    const hsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
                    setHue(hsv.h);
                    setSat(hsv.s);
                    setVal(hsv.v);
                  }}
                  style={{ backgroundColor: originalColor }}
                  title="Click to revert to original"
                  className="flex-1 flex items-center justify-center font-mono text-ui-xs text-white/80 hover:opacity-90"
                >
                  Current
                </button>
              </div>
            </div>

            {/* Hex & Numeric Inputs */}
            <div className="space-y-2 bg-pea-darkest/40 p-2.5 rounded-xs border border-pea-border/50">
              {/* Hex Code */}
              <div className="flex items-center justify-between">
                <label className="font-mono text-pea-bright">HEX</label>
                <input
                  type="text"
                  value={hexInput}
                  onChange={handleHexChange}
                  className="w-24 bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright font-mono text-center focus:outline-none focus:border-pea-accent"
                />
              </div>

              {/* RGB Inputs */}
              <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-pea-border/40">
                <label className="flex items-center space-x-1">
                  <span className="font-mono text-pea-text/70">R:</span>
                  <input
                    type="number"
                    min="0"
                    max="255"
                    value={rgb.r}
                    onChange={(e) => handleRgbChange('r', e.target.value)}
                    className="w-full min-w-0 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-center focus:outline-none focus:border-pea-accent [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
                <label className="flex items-center space-x-1">
                  <span className="font-mono text-pea-text/70">G:</span>
                  <input
                    type="number"
                    min="0"
                    max="255"
                    value={rgb.g}
                    onChange={(e) => handleRgbChange('g', e.target.value)}
                    className="w-full min-w-0 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-center focus:outline-none focus:border-pea-accent [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
                <label className="flex items-center space-x-1">
                  <span className="font-mono text-pea-text/70">B:</span>
                  <input
                    type="number"
                    min="0"
                    max="255"
                    value={rgb.b}
                    onChange={(e) => handleRgbChange('b', e.target.value)}
                    className="w-full min-w-0 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-center focus:outline-none focus:border-pea-accent [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                  />
                </label>
              </div>

              {/* HSB / HSV Inputs */}
              <div className="grid grid-cols-3 gap-1.5 pt-1 border-t border-pea-border/40">
                <div className="flex items-center space-x-1 font-mono text-ui-xs">
                  <span className="text-pea-text/70">H:</span>
                  <span className="text-pea-bright">{hue}°</span>
                </div>
                <div className="flex items-center space-x-1 font-mono text-ui-xs">
                  <span className="text-pea-text/70">S:</span>
                  <span className="text-pea-bright">{sat}%</span>
                </div>
                <div className="flex items-center space-x-1 font-mono text-ui-xs">
                  <span className="text-pea-text/70">B:</span>
                  <span className="text-pea-bright">{val}%</span>
                </div>
              </div>
            </div>

            {/* Quick Swatches Palette */}
            <div>
              <span className="block text-ui-xs text-pea-text/70 mb-1">Preset swatches</span>
              <div className="grid grid-cols-8 gap-1">
                {PALETTE.map((c, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setHexInput(c);
                      const parsed = hexToRgb(c);
                      if (parsed) {
                        setRgb(parsed);
                        const hsv = rgbToHsv(parsed.r, parsed.g, parsed.b);
                        setHue(hsv.h);
                        setSat(hsv.s);
                        setVal(hsv.v);
                      }
                    }}
                    style={{ backgroundColor: c }}
                    title={c}
                    className="h-4 rounded-2xs border border-white/20 hover:scale-110 transition-transform cursor-pointer"
                  />
                ))}
              </div>
            </div>

            {/* Modal Actions */}
            <div className="flex items-center justify-end space-x-2 pt-2 border-t border-pea-border">
              <button
                type="button"
                onClick={closeColorPicker}
                className="px-3.5 py-1.5 rounded-xs bg-pea-darkest border border-pea-border text-pea-bright hover:bg-pea-hover transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCommit}
                className="px-4 py-1.5 rounded-xs bg-pea-accent hover:bg-pea-accent/90 text-white font-medium flex items-center space-x-1.5 transition-colors cursor-pointer"
              >
                <Check size={14} />
                <span>OK</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
