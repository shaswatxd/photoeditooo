import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Pipette, X } from 'lucide-react';
import { createCanvas } from '../../utils/canvasHelper';

import { EscapeToCancel } from '../common/EscapeToCancel';
export const ColorRangeModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, document: doc, selectionMask, pushHistory, foregroundColor } = useEditorStore();
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  const activeLayer = useMemo(() => {
    return layers.find((l) => l.id === activeLayerId) || layers[0] || null;
  }, [layers, activeLayerId]);

  const [fuzziness, setFuzziness] = useState<number>(40);
  const [invert, setInvert] = useState<boolean>(false);
  const [preset, setPreset] = useState<string>('sampled');
  const [sampledColor, setSampledColor] = useState<{ r: number; g: number; b: number; hex: string }>({
    r: 255,
    g: 255,
    b: 255,
    hex: '#ffffff',
  });

  // Initialize sampled color from foregroundColor when modal opens
  useEffect(() => {
    if (modalOpen !== 'color-range') return;

    let r = 255, g = 255, b = 255;
    if (foregroundColor && foregroundColor.startsWith('#')) {
      const hex = foregroundColor.slice(1);
      const parseChan = (s: string) => {
        const n = parseInt(s, 16);
        return Number.isNaN(n) ? 255 : n;
      };
      if (hex.length === 3) {
        r = parseChan(hex[0] + hex[0]);
        g = parseChan(hex[1] + hex[1]);
        b = parseChan(hex[2] + hex[2]);
      } else if (hex.length >= 6) {
        r = parseChan(hex.substring(0, 2));
        g = parseChan(hex.substring(2, 4));
        b = parseChan(hex.substring(4, 6));
      }
    }
    setSampledColor({ r, g, b, hex: foregroundColor || '#ffffff' });
    setFuzziness(40);
    setInvert(false);
    setPreset('sampled');
  }, [modalOpen, foregroundColor]);

  // Handle Preset Selection
  const handlePresetChange = (p: string) => {
    setPreset(p);
    switch (p) {
      case 'reds':
        setSampledColor({ r: 255, g: 0, b: 0, hex: '#ff0000' });
        break;
      case 'yellows':
        setSampledColor({ r: 255, g: 255, b: 0, hex: '#ffff00' });
        break;
      case 'greens':
        setSampledColor({ r: 0, g: 255, b: 0, hex: '#00ff00' });
        break;
      case 'cyans':
        setSampledColor({ r: 0, g: 255, b: 255, hex: '#00ffff' });
        break;
      case 'blues':
        setSampledColor({ r: 0, g: 0, b: 255, hex: '#0000ff' });
        break;
      case 'magentas':
        setSampledColor({ r: 255, g: 0, b: 255, hex: '#ff00ff' });
        break;
      case 'highlights':
        setSampledColor({ r: 255, g: 255, b: 255, hex: '#ffffff' });
        break;
      case 'shadows':
        setSampledColor({ r: 0, g: 0, b: 0, hex: '#000000' });
        break;
      default:
        break;
    }
  };

  // Live High-Speed Preview Render (<1ms single-pass)
  useEffect(() => {
    if (modalOpen !== 'color-range' || !previewCanvasRef.current || !activeLayer) return;

    const previewCanvas = previewCanvasRef.current;
    const ctx = previewCanvas.getContext('2d');
    if (!ctx) return;

    const srcCanvas = activeLayer.getRenderCanvas ? activeLayer.getRenderCanvas() : activeLayer.canvas;
    const pw = previewCanvas.width;
    const ph = previewCanvas.height;

    // Draw downscaled layer into an offscreen temp canvas to read pixels
    const temp = createCanvas(pw, ph);
    const tempCtx = temp.getContext('2d');
    if (!tempCtx) return;

    tempCtx.drawImage(srcCanvas, 0, 0, pw, ph);
    const imgData = tempCtx.getImageData(0, 0, pw, ph);
    const d = imgData.data;

    const outData = ctx.createImageData(pw, ph);
    const od = outData.data;

    const maxDist = Math.max(1, fuzziness * 2.2);
    const { r: tr, g: tg, b: tb } = sampledColor;

    for (let i = 0; i < d.length; i += 4) {
      const alpha = d[i + 3];
      if (alpha === 0) {
        od[i] = 0;
        od[i + 1] = 0;
        od[i + 2] = 0;
        od[i + 3] = 255;
        continue;
      }

      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];

      const dist = Math.hypot(r - tr, g - tg, b - tb);
      let val = 0;
      if (dist <= maxDist) {
        val = Math.round(255 * (1 - dist / maxDist));
      }

      if (invert) {
        val = 255 - val;
      }

      od[i] = val;
      od[i + 1] = val;
      od[i + 2] = val;
      od[i + 3] = 255;
    }

    ctx.putImageData(outData, 0, 0);
  }, [modalOpen, activeLayer, sampledColor, fuzziness, invert]);

  // Click on Preview Canvas to Sample Color
  const handlePreviewClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !activeLayer) return;

    const rect = canvas.getBoundingClientRect();
    const x = Math.max(0, Math.min(canvas.width - 1, Math.floor((e.clientX - rect.left) * (canvas.width / rect.width))));
    const y = Math.max(0, Math.min(canvas.height - 1, Math.floor((e.clientY - rect.top) * (canvas.height / rect.height))));

    const srcCanvas = activeLayer.getRenderCanvas ? activeLayer.getRenderCanvas() : activeLayer.canvas;
    const temp = createCanvas(canvas.width, canvas.height);
    const tctx = temp.getContext('2d');
    if (!tctx) return;

    tctx.drawImage(srcCanvas, 0, 0, canvas.width, canvas.height);
    const p = tctx.getImageData(x, y, 1, 1).data;

    const r = p[0], g = p[1], b = p[2];
    const hex = '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
    setSampledColor({ r, g, b, hex });
    setPreset('sampled');
  };

  // Apply Color Range Selection to Document
  const handleApply = () => {
    if (!activeLayer) return;

    const dw = doc.width;
    const dh = doc.height;
    const srcCanvas = activeLayer.getRenderCanvas ? activeLayer.getRenderCanvas() : activeLayer.canvas;

    const temp = createCanvas(dw, dh);
    const tctx = temp.getContext('2d');
    if (!tctx) return;

    // Draw active layer in its layer position
    tctx.drawImage(srcCanvas, activeLayer.x, activeLayer.y);
    const imgData = tctx.getImageData(0, 0, dw, dh);
    const d = imgData.data;

    const maskData = new Uint8Array(dw * dh);
    const maxDist = Math.max(1, fuzziness * 2.2);
    const { r: tr, g: tg, b: tb } = sampledColor;

    for (let i = 0; i < maskData.length; i++) {
      const idx = i * 4;
      const alpha = d[idx + 3];
      if (alpha === 0) {
        maskData[i] = invert ? 255 : 0;
        continue;
      }

      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];

      const dist = Math.hypot(r - tr, g - tg, b - tb);
      let val = 0;
      if (dist <= maxDist) {
        val = Math.round(255 * (1 - dist / maxDist));
      }

      if (invert) {
        val = 255 - val;
      }

      maskData[i] = val;
    }

    selectionMask.syncFromMaskData(maskData, dw, dh);
    useEditorStore.setState({ selectionMask });
    pushHistory('Color range selection');
    openModal(null);
  };

  if (modalOpen !== 'color-range') return null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) openModal(null);
      }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 select-none animate-backdrop-enter"
    >
      <EscapeToCancel onEscape={() => openModal(null)} />
      <div role="dialog" aria-modal="true" aria-label="Select by color" className="w-[94vw] max-w-[380px] max-h-[92dvh] bg-pea-darker border border-pea-border rounded-xs shadow-2xl flex flex-col overflow-y-auto text-pea-text text-xs">
        {/* Header */}
        <div className="h-8 bg-pea-darkest px-3 flex items-center justify-between border-b border-pea-border">
          <span className="font-semibold text-pea-bright flex items-center gap-1.5">
            <Pipette size={14} className="text-pea-accent" />
            Color range
          </span>
          <button
            type="button"
            aria-label="Close color range"
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-0.5 rounded cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="p-4 space-y-3.5">
          {/* Preset Select */}
          <div className="flex items-center justify-between gap-2">
            <label className="text-pea-text/80 shrink-0">Select:</label>
            <select aria-label="Select"
              value={preset}
              onChange={(e) => handlePresetChange(e.target.value)}
              className="flex-1 bg-pea-darkest border border-pea-border rounded px-2 py-1 text-pea-bright outline-hidden cursor-pointer text-xs"
            >
              <option value="sampled">Sampled colors</option>
              <option value="reds">Reds</option>
              <option value="yellows">Yellows</option>
              <option value="greens">Greens</option>
              <option value="cyans">Cyans</option>
              <option value="blues">Blues</option>
              <option value="magentas">Magentas</option>
              <option value="highlights">Highlights</option>
              <option value="shadows">Shadows</option>
            </select>
          </div>

          {/* Fuzziness Slider */}
          <div className="space-y-1">
            <div className="flex justify-between items-center text-xs">
              <span className="text-pea-text/80">Fuzziness:</span>
              <span className="font-mono text-pea-bright">{fuzziness}</span>
            </div>
            <input aria-label="Fuzziness"
              type="range"
              min="0"
              max="200"
              value={fuzziness}
              onChange={(e) => setFuzziness(parseInt(e.target.value, 10))}
              className="w-full accent-pea-accent h-1.5 bg-pea-darkest rounded cursor-pointer"
            />
          </div>

          {/* Sampled Color Preview Pill */}
          <div className="flex items-center justify-between bg-pea-darkest/60 border border-pea-border/60 p-2 rounded">
            <div className="flex items-center gap-2">
              <div
                className="w-6 h-6 rounded-xs border border-pea-border shadow-inner"
                style={{ backgroundColor: sampledColor.hex }}
              />
              <span className="font-mono text-ui-xs text-pea-bright uppercase">
                {sampledColor.hex}
              </span>
            </div>
            <label className="flex items-center gap-1.5 cursor-pointer text-xs text-pea-text hover:text-pea-bright">
              <input
                type="checkbox"
                checked={invert}
                onChange={(e) => setInvert(e.target.checked)}
                className="accent-pea-accent rounded cursor-pointer"
              />
              Invert
            </label>
          </div>

          {/* Live Mask Preview Canvas */}
          <div className="space-y-1">
            <div className="flex items-center justify-between text-ui-xs text-pea-text/60">
              <span>Selection Preview (Click image to sample):</span>
              <span className="text-pea-accent text-ui-xs">White = selected</span>
            </div>
            <div className="w-full h-44 bg-pea-darkest border border-pea-border flex items-center justify-center p-1 rounded overflow-hidden">
              <canvas
                ref={previewCanvasRef}
                width={260}
                height={160}
                onClick={handlePreviewClick}
                className="max-w-full max-h-full object-contain cursor-crosshair rounded-xs border border-pea-border/40 shadow-2xs"
                title="Click anywhere to sample color"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="h-10 bg-pea-darkest px-3 flex items-center justify-end gap-2 border-t border-pea-border">
          <button
            onClick={() => openModal(null)}
            className="dlg-btn"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            className="dlg-btn dlg-btn-primary"
          >
            Select
          </button>
        </div>
      </div>
    </div>
  );
};
