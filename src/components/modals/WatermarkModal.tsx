import React, { useEffect, useRef, useState } from 'react';
import { Stamp, Upload } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { Layer } from '../../core/Layer';
import {
  DEFAULT_WATERMARK_OPTIONS,
  loadSavedWatermarkOptions,
  renderWatermark,
  saveWatermarkOptions,
  WatermarkOptions,
  WatermarkPosition,
} from '../../core/watermark';
import { Button, Modal } from '../ui';
import { notify } from '../common/ToastContainer';
import { Compositor } from '../../core/Compositor';
import { createCanvas } from '../../utils/canvasHelper';

/** Preview box in CSS px; the canvas renders at 2x for sharpness. */
const PREVIEW_MAX_W = 448;
const PREVIEW_MAX_H = 180;

const POSITIONS: WatermarkPosition[] = [
  'top-left',
  'top-center',
  'top-right',
  'center-left',
  'center',
  'center-right',
  'bottom-left',
  'bottom-center',
  'bottom-right',
];

export const WatermarkModal: React.FC = () => {
  const { modalOpen, openModal, document: doc, layers, pushHistory } = useEditorStore();
  const [opts, setOpts] = useState<WatermarkOptions>(() => loadSavedWatermarkOptions());
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);
  const [logoName, setLogoName] = useState<string>('');
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const compositeRef = useRef<HTMLCanvasElement | null>(null);

  // Flatten the document once per open so the preview shows the real image.
  useEffect(() => {
    if (modalOpen !== 'watermark' || doc.width <= 0 || doc.height <= 0) {
      compositeRef.current = null;
      return;
    }
    const flat = createCanvas(doc.width, doc.height);
    const fctx = flat.getContext('2d');
    if (fctx) Compositor.compositeLayers(layers, fctx, doc.width, doc.height);
    compositeRef.current = flat;
  }, [modalOpen, layers, doc.width, doc.height]);

  // Live preview: the document at its own aspect ratio with the watermark on top.
  // Watermark sizing is relative to the canvas, so a scaled preview matches the result.
  useEffect(() => {
    if (modalOpen !== 'watermark') return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const boxW = PREVIEW_MAX_W * 2;
    const boxH = PREVIEW_MAX_H * 2;
    const aspect = doc.width > 0 && doc.height > 0 ? doc.width / doc.height : boxW / boxH;
    const w = Math.max(1, Math.round(aspect >= boxW / boxH ? boxW : boxH * aspect));
    const h = Math.max(1, Math.round(aspect >= boxW / boxH ? boxW / aspect : boxH));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;

    ctx.clearRect(0, 0, w, h);
    const flat = compositeRef.current;
    if (flat) {
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(flat, 0, 0, w, h);
    }
    renderWatermark(ctx, w, h, opts, logoImg);
  }, [modalOpen, opts, logoImg, layers, doc.width, doc.height]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setLogoImg(img);
      setLogoName(file.name);
      setOpts((prev) => ({ ...prev, kind: 'image' }));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      notify('Could not load logo image', 'error');
    };
    img.src = url;
  };

  const handleApply = () => {
    if (opts.kind === 'text' && !opts.text.trim()) {
      notify('Enter watermark text first', 'warn');
      return;
    }
    if (opts.kind === 'image' && !logoImg) {
      notify('Upload a logo image first', 'warn');
      return;
    }

    const wmLayer = new Layer({ name: 'Watermark', width: doc.width, height: doc.height });
    renderWatermark(wmLayer.ctx, doc.width, doc.height, opts, logoImg);
    saveWatermarkOptions(opts);

    const nextLayers = [...layers, wmLayer];
    useEditorStore.setState({
      layers: nextLayers,
      activeLayerId: wmLayer.id,
      selectedLayerIds: [wmLayer.id],
    });
    pushHistory('Add Watermark');
    notify('Watermark layer added', 'success');
    openModal(null);
  };

  return (
    <Modal
      open={modalOpen === 'watermark'}
      onClose={() => openModal(null)}
      titleId="watermark-modal-title"
      maxWidthClass="max-w-lg"
      title={
        <span className="inline-flex items-center gap-2">
          <Stamp size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Add Watermark</span>
        </span>
      }
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => setOpts(DEFAULT_WATERMARK_OPTIONS)}
            className="mr-auto"
          >
            Reset
          </Button>
          <Button variant="secondary" onClick={() => openModal(null)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleApply}>
            Add layer
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs text-pea-text">
        {/* Live preview */}
        <div
          className="rounded-md overflow-hidden border border-pea-border bg-pea-darkest flex items-center justify-center p-2"
          style={{ height: PREVIEW_MAX_H + 16 }}
        >
          <canvas
            ref={previewCanvasRef}
            aria-label="Watermark preview"
            className="max-w-full max-h-full shadow-popover"
            style={{ maxHeight: PREVIEW_MAX_H }}
          />
        </div>

        {/* Kind switcher */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOpts((p) => ({ ...p, kind: 'text' }))}
            className={`flex-1 py-1.5 rounded-md border font-medium cursor-pointer ${
              opts.kind === 'text'
                ? 'bg-pea-accent/20 border-pea-accent text-pea-bright'
                : 'bg-pea-darkest border-pea-border text-pea-text hover:text-pea-bright'
            }`}
          >
            Text watermark
          </button>
          <button
            type="button"
            onClick={() => setOpts((p) => ({ ...p, kind: 'image' }))}
            className={`flex-1 py-1.5 rounded-md border font-medium cursor-pointer ${
              opts.kind === 'image'
                ? 'bg-pea-accent/20 border-pea-accent text-pea-bright'
                : 'bg-pea-darkest border-pea-border text-pea-text hover:text-pea-bright'
            }`}
          >
            Logo image
          </button>
        </div>

        {opts.kind === 'text' ? (
          <div className="grid grid-cols-[1fr_auto] gap-2 items-center">
            <input
              type="text"
              value={opts.text}
              onChange={(e) => setOpts((p) => ({ ...p, text: e.target.value }))}
              placeholder="© Your Name or Brand"
              aria-label="Watermark text"
              className="px-2.5 py-1.5 text-xs text-pea-bright border border-pea-border"
            />
            <input
              type="color"
              value={opts.color}
              onChange={(e) => setOpts((p) => ({ ...p, color: e.target.value }))}
              aria-label="Watermark color"
              className="w-9 h-8 rounded cursor-pointer border border-pea-border bg-transparent"
            />
          </div>
        ) : (
          <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-md border border-dashed border-pea-border bg-pea-darkest cursor-pointer hover:border-pea-accent">
            <span className="inline-flex items-center gap-2 text-pea-bright truncate">
              <Upload size={14} className="text-pea-accent shrink-0" />
              <span className="truncate">{logoName || 'Choose PNG / SVG / JPG logo…'}</span>
            </span>
            <input
              type="file"
              accept="image/*"
              onChange={handleLogoUpload}
              className="sr-only"
            />
          </label>
        )}

        {/* Sliders */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-pea-bright">Opacity</span>
              <span className="font-mono text-pea-accent">{Math.round(opts.opacity * 100)}%</span>
            </div>
            <input aria-label="Opacity"
              type="range"
              min={5}
              max={100}
              value={Math.round(opts.opacity * 100)}
              onChange={(e) => setOpts((p) => ({ ...p, opacity: Number(e.target.value) / 100 }))}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-pea-bright">Size</span>
              <span className="font-mono text-pea-accent">
                {opts.kind === 'text' ? `${opts.fontSizePct}%` : `${opts.logoScalePct}%`}
              </span>
            </div>
            <input aria-label="Size"
              type="range"
              min={opts.kind === 'text' ? 2 : 6}
              max={opts.kind === 'text' ? 18 : 50}
              value={opts.kind === 'text' ? opts.fontSizePct : opts.logoScalePct}
              onChange={(e) => {
                const v = Number(e.target.value);
                setOpts((p) =>
                  p.kind === 'text' ? { ...p, fontSizePct: v } : { ...p, logoScalePct: v }
                );
              }}
              className="w-full"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-pea-bright">Rotation</span>
              <span className="font-mono text-pea-accent">{opts.angle}°</span>
            </div>
            <input aria-label="Rotation"
              type="range"
              min={-60}
              max={60}
              value={opts.angle}
              onChange={(e) => setOpts((p) => ({ ...p, angle: Number(e.target.value) }))}
              className="w-full"
            />
          </div>

          {opts.tiled ? (
            <div className="space-y-1">
              <div className="flex justify-between">
                <span className="text-pea-bright">Tile spacing</span>
                <span className="font-mono text-pea-accent">{opts.tileGapPct}%</span>
              </div>
              <input aria-label="Tile spacing"
                type="range"
                min={14}
                max={60}
                value={opts.tileGapPct}
                onChange={(e) => setOpts((p) => ({ ...p, tileGapPct: Number(e.target.value) }))}
                className="w-full"
              />
            </div>
          ) : (
            <div className="space-y-1">
              <span className="text-pea-bright block">Position</span>
              <div className="grid grid-cols-3 gap-1 w-24">
                {POSITIONS.map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    aria-label={pos}
                    aria-pressed={opts.position === pos}
                    onClick={() => setOpts((p) => ({ ...p, position: pos }))}
                    className={`h-5 rounded-xs border cursor-pointer ${
                      opts.position === pos
                        ? 'bg-pea-accent border-pea-accent'
                        : 'bg-pea-darkest border-pea-border hover:bg-pea-hover'
                    }`}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Toggles */}
        <div className="flex items-center gap-5 pt-2 border-t border-pea-border/70">
          <label className="flex items-center gap-2 cursor-pointer text-pea-bright">
            <input
              type="checkbox"
              checked={opts.tiled}
              onChange={(e) => setOpts((p) => ({ ...p, tiled: e.target.checked }))}
            />
            <span>Tile across image</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-pea-bright">
            <input
              type="checkbox"
              checked={opts.shadow}
              onChange={(e) => setOpts((p) => ({ ...p, shadow: e.target.checked }))}
            />
            <span>Drop shadow</span>
          </label>
        </div>
      </div>
    </Modal>
  );
};
