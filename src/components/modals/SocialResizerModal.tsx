import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { SOCIAL_PRESETS, SOCIAL_PLATFORMS, ExportPreset, fitInside, fillCrop } from '../../core/io/exportPresets';
import { Compositor } from '../../core/Compositor';
import { ImageExporter } from '../../core/io/ImageExporter';
import { notify } from '../common/ToastContainer';
import {
  X,
  Share2,
  Maximize2,
  Download,
  Check,
} from 'lucide-react';

import { EscapeToCancel } from '../common/EscapeToCancel';
export const SocialResizerModal: React.FC = () => {
  const { modalOpen, openModal, document: doc, layers } =
    useEditorStore();

  const isOpen = modalOpen === 'social-resizer';
  const [selectedPreset, setSelectedPreset] = useState<ExportPreset>(SOCIAL_PRESETS[0]);
  const [cropMode, setCropMode] = useState<'fit' | 'fill'>('fit');
  const [activeTab, setActiveTab] = useState<string>('all');
  const [isExporting, setIsExporting] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const compositeCacheRef = useRef<HTMLCanvasElement | null>(null);

  const drawPreview = useCallback(() => {
    const canvas = previewCanvasRef.current;
    const cache = compositeCacheRef.current;
    if (!canvas || !cache) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const pw = canvas.width;
    const ph = canvas.height;
    ctx.clearRect(0, 0, pw, ph);

    // Dark check pattern
    const patSize = 10;
    for (let x = 0; x < pw; x += patSize) {
      for (let y = 0; y < ph; y += patSize) {
        ctx.fillStyle = (Math.floor(x / patSize) + Math.floor(y / patSize)) % 2 === 0 ? '#1a1a1a' : '#262626';
        ctx.fillRect(x, y, patSize, patSize);
      }
    }

    // Calculate fit of selected preset inside the preview box (pw x ph)
    const margin = 20;
    const availW = pw - margin * 2;
    const availH = ph - margin * 2;
    const pScale = Math.min(availW / selectedPreset.width, availH / selectedPreset.height);
    const boxW = Math.round(selectedPreset.width * pScale);
    const boxH = Math.round(selectedPreset.height * pScale);
    const boxX = Math.round((pw - boxW) / 2);
    const boxY = Math.round((ph - boxH) / 2);

    // Draw preset frame background
    ctx.fillStyle = '#0f1115';
    ctx.fillRect(boxX, boxY, boxW, boxH);

    // Render artwork inside the frame based on cropMode
    ctx.save();
    ctx.beginPath();
    ctx.rect(boxX, boxY, boxW, boxH);
    ctx.clip();

    const fit = cropMode === 'fit'
      ? fitInside(doc.width, doc.height, selectedPreset)
      : fillCrop(doc.width, doc.height, selectedPreset);

    const artX = boxX + fit.x * pScale;
    const artY = boxY + fit.y * pScale;
    const artW = fit.width * pScale;
    const artH = fit.height * pScale;

    ctx.drawImage(cache, artX, artY, artW, artH);
    ctx.restore();

    // Profile photos are shown as a circle: dim the corners that get cut off.
    if (selectedPreset.round) {
      const cx = boxX + boxW / 2;
      const cy = boxY + boxH / 2;
      const r = Math.min(boxW, boxH) / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(boxX, boxY, boxW, boxH);
      ctx.arc(cx, cy, r, 0, Math.PI * 2, true);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
      ctx.fill('evenodd');
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.lineWidth = 1.5;
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([5, 4]);
      ctx.stroke();
      ctx.restore();
    }

    // Outline
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(boxX, boxY, boxW, boxH);
  }, [cropMode, doc.height, doc.width, selectedPreset]);

  // Render cached composite of current document
  useEffect(() => {
    if (!isOpen || layers.length === 0) return;

    if (!compositeCacheRef.current) {
      compositeCacheRef.current = document.createElement('canvas');
    }
    const cache = compositeCacheRef.current;
    cache.width = doc.width;
    cache.height = doc.height;
    const cCtx = cache.getContext('2d');
    if (!cCtx) return;

    cCtx.clearRect(0, 0, doc.width, doc.height);
    try {
      Compositor.compositeLayers(layers, cCtx, doc.width, doc.height, false);
    } catch {}

    drawPreview();
  }, [isOpen, layers, doc.width, doc.height, drawPreview]);

  useEffect(() => {
    if (isOpen) {
      drawPreview();
    }
  }, [isOpen, drawPreview]);

  if (!isOpen) return null;

  const categories = [{ id: 'all', label: 'All formats' }, ...SOCIAL_PLATFORMS];

  const filteredPresets = activeTab === 'all'
    ? SOCIAL_PRESETS
    : SOCIAL_PRESETS.filter((p) => p.category === activeTab);

  const handleResizeDocument = () => {
    const nw = selectedPreset.width;
    const nh = selectedPreset.height;

    // Same fit as the preview and the downloads: the picture is scaled and centred.
    useEditorStore
      .getState()
      .fitDocumentToSize(nw, nh, cropMode, `Resize canvas to ${selectedPreset.label} (${nw}×${nh})`);
    notify(`Canvas resized to ${nw}×${nh}`, 'success', 2500);
    openModal(null);
  };

  const downloadPreset = (preset: ExportPreset) =>
    ImageExporter.downloadPreset(
      layers,
      doc.width,
      doc.height,
      preset,
      doc.name.replace(/\.[^/.]+$/, ''),
      'png',
      cropMode
    );

  const handleDownloadAll = async () => {
    setIsExporting(true);
    let done = 0;
    for (const preset of filteredPresets) {
      try {
        if (await downloadPreset(preset)) done += 1;
      } catch {
        // Counted as failed below; carry on with the remaining sizes.
      }
      // Browsers drop downloads fired back to back.
      await new Promise((resolve) => setTimeout(resolve, 300));
    }
    setIsExporting(false);
    const total = filteredPresets.length;
    notify(`Exported ${done} of ${total} sizes`, done === total ? 'success' : 'warn', 3000);
  };

  const handleDownloadSingle = async () => {
    setIsExporting(true);
    try {
      if (!(await downloadPreset(selectedPreset))) throw new Error('Export failed');
      notify(`Downloaded ${selectedPreset.label} (${selectedPreset.width}×${selectedPreset.height})`, 'success', 2500);
    } catch {
      notify('Export failed', 'error');
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) openModal(null);
      }}
      className="fixed inset-0 z-modal bg-black/70 backdrop-blur-xs flex items-center justify-center p-3 animate-backdrop-enter"
    >
      <EscapeToCancel onEscape={() => openModal(null)} />
      <div role="dialog" aria-modal="true" aria-label="Resize for social media" className="bg-pea-panel border border-pea-border rounded-lg shadow-2xl w-full max-w-4xl max-h-[92dvh] text-pea-text overflow-hidden flex flex-col">
        {/* Header */}
        <div className="px-4 py-3 bg-pea-darker border-b border-pea-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Share2 size={16} className="text-pea-accent" />
            <div>
              <h2 className="text-sm font-semibold text-pea-bright">Resize for social media</h2>
              <p className="text-ui-xs text-pea-text/60">
                Resize your artwork for Instagram, YouTube, WhatsApp, X, Facebook, TikTok, LinkedIn and Pinterest
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close social resizer"
            onClick={() => openModal(null)}
            className="p-1 hover:bg-pea-hover text-pea-text hover:text-pea-bright rounded transition-colors cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex flex-col md:grid md:grid-cols-12 flex-1 min-h-0 overflow-y-auto md:overflow-hidden">
          {/* Left / Presets Column */}
          <div className="md:col-span-7 p-4 md:border-r border-pea-border/60 flex flex-col space-y-3 shrink-0 md:shrink md:overflow-y-auto custom-scrollbar">
            {/* Category tabs */}
            <div className="flex flex-wrap gap-1 pb-1 border-b border-pea-border/50">
              {categories.map((cat) => (
                <button
                  key={cat.id}
                  onClick={() => setActiveTab(cat.id)}
                  className={`px-2.5 py-1 text-ui-xs rounded-xs transition-colors cursor-pointer ${
                    activeTab === cat.id
                      ? 'bg-pea-accent text-pea-onAccent font-medium'
                      : 'bg-pea-darkest text-pea-text hover:text-pea-bright hover:bg-pea-hover border border-pea-border/60'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {/* Presets list */}
            <div className="space-y-1.5 md:flex-1 min-h-0 max-h-56 md:max-h-none overflow-y-auto custom-scrollbar pr-1">
              {filteredPresets.map((preset) => {
                const isSelected = selectedPreset.id === preset.id;
                return (
                  <button
                    key={preset.id}
                    onClick={() => setSelectedPreset(preset)}
                    className={`w-full flex items-center justify-between p-2.5 rounded-xs border text-left transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-pea-accent/15 border-pea-accent text-pea-bright shadow-2xs'
                        : 'bg-pea-darkest/70 border-pea-border/70 hover:border-pea-border hover:bg-pea-hover/60 text-pea-text'
                    }`}
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center space-x-2">
                        <span className="font-medium text-xs text-pea-bright">{preset.label}</span>
                        {isSelected && <Check size={13} className="text-pea-accent" />}
                      </div>
                      <span className="text-ui-xs text-pea-text/60 font-mono">{preset.note}</span>
                    </div>

                    <div className="text-right">
                      <span className="font-mono text-xs text-pea-bright font-semibold">
                        {preset.width} × {preset.height}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Framing mode */}
            <div className="pt-2 border-t border-pea-border/60 flex items-center justify-between">
              <span className="text-ui-xs font-semibold text-pea-text/80">Fit</span>
              <div className="flex items-center space-x-1 bg-pea-darkest p-0.5 rounded-xs border border-pea-border">
                <button
                  onClick={() => setCropMode('fit')}
                  className={`px-2.5 py-1 text-ui-xs rounded-2xs transition-colors cursor-pointer ${
                    cropMode === 'fit'
                      ? 'bg-pea-accent text-pea-onAccent font-medium'
                      : 'text-pea-text hover:text-pea-bright'
                  }`}
                >
                  Show all, add borders
                </button>
                <button
                  onClick={() => setCropMode('fill')}
                  className={`px-2.5 py-1 text-ui-xs rounded-2xs transition-colors cursor-pointer ${
                    cropMode === 'fill'
                      ? 'bg-pea-accent text-pea-onAccent font-medium'
                      : 'text-pea-text hover:text-pea-bright'
                  }`}
                >
                  Fill, crop edges
                </button>
              </div>
            </div>
          </div>

          {/* Right / Live Frame Preview */}
          <div className="md:col-span-5 p-4 bg-pea-darkest/40 flex flex-col justify-between space-y-3">
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-ui-xs font-semibold text-pea-text/80">
                  Preview
                </span>
                <span className="font-mono text-ui-xs text-pea-accent font-medium">
                  {selectedPreset.label}
                </span>
              </div>

              {/* Canvas viewport container */}
              <div className="relative border border-pea-border rounded-xs overflow-hidden bg-black/40 flex items-center justify-center p-2">
                <canvas
                  ref={previewCanvasRef}
                  width={320}
                  height={240}
                  className="w-full h-auto max-h-[260px] object-contain rounded-2xs shadow-inner"
                />
              </div>

              <div className="text-ui-xs text-pea-text/60 text-center space-y-0.5">
                <div>Target canvas: <span className="font-mono text-pea-bright">{selectedPreset.width} × {selectedPreset.height} px</span></div>
                <div>Current document: <span className="font-mono text-pea-text">{doc.width} × {doc.height} px</span></div>
              </div>
            </div>

            {/* Actions */}
            <div className="space-y-2 pt-2 border-t border-pea-border/50">
              <button
                onClick={handleResizeDocument}
                className="dlg-btn dlg-btn-primary w-full"
              >
                <Maximize2 size={13} />
                <span>Resize current project canvas</span>
              </button>

              <button
                disabled={isExporting}
                onClick={handleDownloadSingle}
                className="w-full flex items-center justify-center space-x-1.5 px-3 py-2 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download size={13} className="text-pea-accent" />
                <span>Download this size as PNG</span>
              </button>

              <button
                disabled={isExporting}
                onClick={handleDownloadAll}
                className="w-full flex items-center justify-center space-x-1.5 px-3 py-2 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs font-medium transition-colors cursor-pointer disabled:opacity-50"
              >
                <Download size={13} className="text-pea-accent" />
                <span>Download all {filteredPresets.length} sizes as PNG</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
