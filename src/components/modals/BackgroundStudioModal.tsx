import React, { useEffect, useRef, useState } from 'react';
import { Image as ImageIcon, Layers, Upload } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { Layer } from '../../core/Layer';
import {
  BackgroundStudioOptions,
  DEFAULT_STUDIO_OPTIONS,
  renderStudioBackdrop,
  STUDIO_GRADIENT_PRESETS,
  STUDIO_SOLID_SWATCHES,
} from '../../core/backgroundStudio';
import { Button, Modal } from '../ui';
import { notify } from '../common/ToastContainer';

export const BackgroundStudioModal: React.FC = () => {
  const { modalOpen, openModal, document: doc, layers, activeLayerId, pushHistory } = useEditorStore();
  const [opts, setOpts] = useState<BackgroundStudioOptions>(DEFAULT_STUDIO_OPTIONS);
  const [backdropImg, setBackdropImg] = useState<HTMLImageElement | null>(null);
  const [backdropName, setBackdropName] = useState('');
  const previewRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (modalOpen !== 'background-studio') return;
    const canvas = previewRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    renderStudioBackdrop(ctx, canvas.width, canvas.height, opts, backdropImg);

    // Draw a subtle preview of the active layer centered on top
    const active = layers.find((l) => l.id === activeLayerId);
    if (active && !active.isGroup && active.width > 0 && active.height > 0) {
      const scale = Math.min(canvas.width / doc.width, canvas.height / doc.height);
      const dw = active.width * scale;
      const dh = active.height * scale;
      const dx = (canvas.width - doc.width * scale) / 2 + active.x * scale;
      const dy = (canvas.height - doc.height * scale) / 2 + active.y * scale;
      ctx.save();
      if (opts.addSubjectShadow) {
        ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
        ctx.shadowBlur = 12;
        ctx.shadowOffsetY = 6;
      }
      ctx.drawImage(active.canvas, dx, dy, dw, dh);
      ctx.restore();
    }
  }, [modalOpen, opts, backdropImg, layers, activeLayerId, doc.width, doc.height]);

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      setBackdropImg(img);
      setBackdropName(file.name);
      setOpts((p) => ({ ...p, kind: 'image' }));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      notify('Could not load backdrop photo', 'error');
    };
    img.src = url;
  };

  const handleApply = () => {
    if (opts.kind === 'image' && !backdropImg) {
      notify('Choose a backdrop photo first', 'warn');
      return;
    }

    const bgLayer = new Layer({ name: 'Studio Backdrop', width: doc.width, height: doc.height });
    renderStudioBackdrop(bgLayer.ctx, doc.width, doc.height, opts, backdropImg);

    const activeIdx = layers.findIndex((l) => l.id === activeLayerId);
    const nextLayers = [...layers];

    // Layers are stored bottom-to-top, so inserting at `activeIdx` places the backdrop directly beneath the subject.
    const insertAt = activeIdx >= 0 ? activeIdx : 0;
    nextLayers.splice(insertAt, 0, bgLayer);

    // Optionally add a natural soft studio drop shadow onto the active subject layer
    if (opts.addSubjectShadow && activeIdx >= 0) {
      const subject = nextLayers[activeIdx + 1];
      if (subject && !subject.isGroup) {
        subject.styles = {
          ...(subject.styles || {}),
          dropShadow: {
            enabled: true,
            color: '#000000',
            opacity: 0.35,
            offsetX: 0,
            offsetY: Math.max(8, Math.round(Math.min(doc.width, doc.height) * 0.015)),
            blur: Math.max(16, Math.round(Math.min(doc.width, doc.height) * 0.03)),
          },
        };
        subject.invalidateRenderCache();
      }
    }

    useEditorStore.setState({ layers: nextLayers });
    pushHistory('Background Studio');
    notify('Studio backdrop added behind subject', 'success');
    openModal(null);
  };

  return (
    <Modal
      open={modalOpen === 'background-studio'}
      onClose={() => openModal(null)}
      titleId="background-studio-title"
      maxWidthClass="max-w-lg"
      title={
        <span className="inline-flex items-center gap-2">
          <Layers size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Background Studio</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => openModal(null)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleApply}>
            Add backdrop layer
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs text-pea-text">
        {/* Live composite preview */}
        <div className="rounded-md overflow-hidden border border-pea-border bg-pea-darkest flex items-center justify-center">
          <canvas
            ref={previewRef}
            width={420}
            height={200}
            className="w-full h-[175px] object-contain"
          />
        </div>

        {/* Backdrop type selector */}
        <div className="flex gap-2">
          {([
            ['gradient', 'Studio gradients'],
            ['solid', 'Solid color'],
            ['image', 'Photo backdrop'],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setOpts((p) => ({ ...p, kind: id }))}
              className={`flex-1 py-1.5 rounded-md border font-medium cursor-pointer ${
                opts.kind === id
                  ? 'bg-pea-accent/20 border-pea-accent text-pea-bright'
                  : 'bg-pea-darkest border-pea-border text-pea-text hover:text-pea-bright'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {opts.kind === 'gradient' && (
          <div className="space-y-3">
            <div className="grid grid-cols-5 gap-2">
              {STUDIO_GRADIENT_PRESETS.map((preset) => {
                const selected =
                  opts.gradientFrom === preset.from && opts.gradientTo === preset.to;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    title={preset.name}
                    onClick={() =>
                      setOpts((p) => ({
                        ...p,
                        gradientFrom: preset.from,
                        gradientTo: preset.to,
                        gradientAngle: preset.angle,
                      }))
                    }
                    className={`h-9 rounded-md border cursor-pointer ${
                      selected
                        ? 'border-pea-accent ring-2 ring-pea-accent/50'
                        : 'border-pea-border hover:border-pea-bright/50'
                    }`}
                    style={{
                      background: `linear-gradient(${preset.angle}deg, ${preset.from}, ${preset.to})`,
                    }}
                  />
                );
              })}
            </div>

            <div className="grid grid-cols-[auto_auto_1fr] gap-3 items-center">
              <label className="flex items-center gap-1.5">
                <span className="text-pea-muted">From</span>
                <input
                  type="color"
                  value={opts.gradientFrom}
                  onChange={(e) => setOpts((p) => ({ ...p, gradientFrom: e.target.value }))}
                  className="w-7 h-7 rounded cursor-pointer bg-transparent"
                />
              </label>
              <label className="flex items-center gap-1.5">
                <span className="text-pea-muted">To</span>
                <input
                  type="color"
                  value={opts.gradientTo}
                  onChange={(e) => setOpts((p) => ({ ...p, gradientTo: e.target.value }))}
                  className="w-7 h-7 rounded cursor-pointer bg-transparent"
                />
              </label>
              <div className="space-y-0.5">
                <div className="flex justify-between">
                  <span className="text-pea-muted">Angle</span>
                  <span className="font-mono text-pea-accent">{opts.gradientAngle}°</span>
                </div>
                <input aria-label="Angle"
                  type="range"
                  min={0}
                  max={360}
                  value={opts.gradientAngle}
                  onChange={(e) => setOpts((p) => ({ ...p, gradientAngle: Number(e.target.value) }))}
                  className="w-full"
                />
              </div>
            </div>
          </div>
        )}

        {opts.kind === 'solid' && (
          <div className="space-y-3">
            <div className="grid grid-cols-6 gap-2">
              {STUDIO_SOLID_SWATCHES.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  title={hex}
                  onClick={() => setOpts((p) => ({ ...p, solidColor: hex }))}
                  className={`h-8 rounded-md border cursor-pointer ${
                    opts.solidColor.toLowerCase() === hex.toLowerCase()
                      ? 'border-pea-accent ring-2 ring-pea-accent/50'
                      : 'border-pea-border'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
            <label className="flex items-center gap-2">
              <span className="text-pea-bright">Custom color</span>
              <input
                type="color"
                value={opts.solidColor}
                onChange={(e) => setOpts((p) => ({ ...p, solidColor: e.target.value }))}
                className="w-8 h-7 rounded cursor-pointer bg-transparent"
              />
              <span className="font-mono text-pea-muted">{opts.solidColor}</span>
            </label>
          </div>
        )}

        {opts.kind === 'image' && (
          <div className="space-y-3">
            <label className="flex items-center gap-2.5 px-3 py-2.5 rounded-md border border-dashed border-pea-border bg-pea-darkest cursor-pointer hover:border-pea-accent">
              {backdropImg ? (
                <ImageIcon size={15} className="text-emerald-400 shrink-0" />
              ) : (
                <Upload size={15} className="text-pea-accent shrink-0" />
              )}
              <span className="text-pea-bright truncate">
                {backdropName || 'Choose custom background photo…'}
              </span>
              <input
                type="file"
                accept="image/*"
                onChange={handleImageUpload}
                className="sr-only"
              />
            </label>

            <div className="space-y-1">
              <div className="flex justify-between">
                <span className="text-pea-bright">Background bokeh blur</span>
                <span className="font-mono text-pea-accent">{opts.imageBlurPx} px</span>
              </div>
              <input aria-label="Background bokeh blur"
                type="range"
                min={0}
                max={24}
                value={opts.imageBlurPx}
                onChange={(e) => setOpts((p) => ({ ...p, imageBlurPx: Number(e.target.value) }))}
                className="w-full"
              />
            </div>
          </div>
        )}

        <label className="flex items-center gap-2 pt-2 border-t border-pea-border/70 cursor-pointer text-pea-bright">
          <input
            type="checkbox"
            checked={opts.addSubjectShadow}
            onChange={(e) => setOpts((p) => ({ ...p, addSubjectShadow: e.target.checked }))}
          />
          <span>Add soft studio drop shadow behind subject</span>
        </label>
      </div>
    </Modal>
  );
};
