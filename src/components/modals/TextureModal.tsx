import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Layers, Shuffle } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { Layer } from '../../core/Layer';
import { Compositor } from '../../core/Compositor';
import { createCanvas } from '../../utils/canvasHelper';
import { runWithProgress } from '../../store/useProgressStore';
import {
  DEFAULT_TEXTURE,
  renderTexture,
  TEXTURES,
  type TextureBlend,
  type TextureKind,
  type TextureOptions,
} from '../../core/textures';
import { Button, Modal } from '../ui';
import { notify } from '../common/ToastContainer';

/** Preview box in CSS px; the canvas renders at 2x for sharpness. */
const PREVIEW_MAX_W = 448;
const PREVIEW_MAX_H = 200;
const THUMB = 64;

const BLENDS: { id: TextureBlend; label: string }[] = [
  { id: 'overlay', label: 'Overlay' },
  { id: 'soft-light', label: 'Soft light' },
  { id: 'hard-light', label: 'Hard light' },
];

const info = (kind: TextureKind) => TEXTURES.find((t) => t.kind === kind) ?? TEXTURES[0];

/** A texture drawn at 1:1 into a small canvas, for the picker buttons. */
const Thumb: React.FC<{ opts: TextureOptions }> = ({ opts }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ctx) return;
    const img = ctx.createImageData(THUMB, THUMB);
    renderTexture(img.data, THUMB, THUMB, opts);
    ctx.putImageData(img, 0, 0);
  }, [opts]);
  return <canvas ref={ref} width={THUMB} height={THUMB} className="w-12 h-12 rounded-sm" aria-hidden="true" />;
};

export const TextureModal: React.FC = () => {
  const { modalOpen, openModal, document: doc, layers, pushHistory } = useEditorStore();
  const open = modalOpen === 'textures';
  const [opts, setOpts] = useState<TextureOptions>(DEFAULT_TEXTURE);
  const [blend, setBlend] = useState<TextureBlend>(info(DEFAULT_TEXTURE.kind).blend);
  const [strength, setStrength] = useState(info(DEFAULT_TEXTURE.kind).strength);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const compositeRef = useRef<HTMLCanvasElement | null>(null);

  // Flatten the document once per open so the preview shows the real image.
  useEffect(() => {
    if (!open || doc.width <= 0 || doc.height <= 0) {
      compositeRef.current = null;
      return;
    }
    const flat = createCanvas(doc.width, doc.height);
    const fctx = flat.getContext('2d');
    if (fctx) Compositor.compositeLayers(layers, fctx, doc.width, doc.height);
    compositeRef.current = flat;
  }, [open, layers, doc.width, doc.height]);

  const size = useMemo(() => {
    const boxW = PREVIEW_MAX_W * 2, boxH = PREVIEW_MAX_H * 2;
    const aspect = doc.width > 0 && doc.height > 0 ? doc.width / doc.height : boxW / boxH;
    return {
      w: Math.max(1, Math.round(aspect >= boxW / boxH ? boxW : boxH * aspect)),
      h: Math.max(1, Math.round(aspect >= boxW / boxH ? boxW / aspect : boxH)),
    };
  }, [doc.width, doc.height]);

  // While a slider moves the preview is drawn at its own size, which is up to 9 times less work.
  const [settledOpts, setSettledOpts] = useState(opts);
  useEffect(() => {
    const timer = setTimeout(() => setSettledOpts(opts), 160);
    return () => clearTimeout(timer);
  }, [opts]);
  const settled = settledOpts === opts;

  // The texture for the preview, at the document's scale. Drawn at up to 3x the
  // preview size and shrunk smoothly: sampled straight at preview size, fine
  // patterns such as canvas weave turn into false stripes.
  const previewTexture = useMemo(() => {
    if (!open) return null;
    const factor = settled ? Math.max(1, Math.min(3, doc.width / size.w)) : 1;
    const w = Math.round(size.w * factor), h = Math.round(size.h * factor);
    const big = createCanvas(w, h);
    const bctx = big.getContext('2d');
    if (!bctx) return null;
    const img = bctx.createImageData(w, h);
    renderTexture(img.data, w, h, opts, doc.width > 0 ? doc.width / w : 1);
    bctx.putImageData(img, 0, 0);
    if (factor === 1) return big;
    const canvas = createCanvas(size.w, size.h);
    const ctx = canvas.getContext('2d');
    if (!ctx) return big;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(big, 0, 0, size.w, size.h);
    return canvas;
  }, [open, opts, settled, size, doc.width]);

  useEffect(() => {
    const canvas = previewRef.current;
    const ctx = canvas?.getContext('2d');
    if (!open || !canvas || !ctx) return;
    if (canvas.width !== size.w) canvas.width = size.w;
    if (canvas.height !== size.h) canvas.height = size.h;
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.clearRect(0, 0, size.w, size.h);
    if (compositeRef.current) {
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(compositeRef.current, 0, 0, size.w, size.h);
    }
    if (previewTexture) {
      ctx.globalCompositeOperation = blend;
      ctx.globalAlpha = strength;
      ctx.drawImage(previewTexture, 0, 0);
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }, [open, previewTexture, blend, strength, size, layers]);

  const pick = (kind: TextureKind) => {
    setOpts((p) => ({ ...p, kind }));
    setBlend(info(kind).blend);
    setStrength(info(kind).strength);
  };

  const apply = async () => {
    const { width, height } = doc;
    if (width <= 0 || height <= 0) return;
    const label = info(opts.kind).label;
    const added = await runWithProgress(
      { label: 'Add texture', detail: `Drawing ${label.toLowerCase()}…`, percent: null, completeDetail: 'Texture added' },
      async ({ reportAndYield }) => {
        await reportAndYield(10, `Drawing ${label.toLowerCase()}…`);
        const layer = new Layer({ name: `Texture: ${label}`, width, height, blendMode: blend, opacity: strength });
        const img = layer.ctx.createImageData(width, height);
        renderTexture(img.data, width, height, opts);
        layer.ctx.putImageData(img, 0, 0);
        layer.invalidateRenderCache();
        const state = useEditorStore.getState();
        useEditorStore.setState({
          layers: [...state.layers, layer],
          activeLayerId: layer.id,
          selectedLayerIds: [layer.id],
        });
        pushHistory(`Add texture: ${label}`);
        return true;
      }
    ).catch(() => false);
    if (added) {
      notify(`${label} added as its own layer. Change its strength with the layer opacity.`, 'success');
      openModal(null);
    } else {
      notify('The texture could not be added. The image may be too large.', 'error');
    }
  };

  return (
    <Modal
      open={open}
      onClose={() => openModal(null)}
      titleId="texture-modal-title"
      maxWidthClass="max-w-lg"
      title={
        <span className="inline-flex items-center gap-2">
          <Layers size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Add texture</span>
        </span>
      }
      footer={
        <>
          <Button
            variant="ghost"
            className="mr-auto"
            onClick={() => setOpts((p) => ({ ...p, seed: (p.seed % 9973) + 1 + Math.floor(Math.random() * 1000) }))}
          >
            <Shuffle size={13} aria-hidden="true" className="mr-1" />
            New pattern
          </Button>
          <Button variant="secondary" onClick={() => openModal(null)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={() => void apply()}>
            Add layer
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs text-pea-text">
        <div
          className="rounded-md overflow-hidden border border-pea-border bg-pea-darkest flex items-center justify-center p-2"
          style={{ height: PREVIEW_MAX_H + 16 }}
        >
          <canvas
            ref={previewRef}
            aria-label="Texture preview"
            className="max-w-full max-h-full shadow-popover"
            style={{ maxHeight: PREVIEW_MAX_H }}
          />
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2" role="radiogroup" aria-label="Texture">
          {TEXTURES.map((t) => (
            <button
              key={t.kind}
              type="button"
              role="radio"
              aria-checked={opts.kind === t.kind}
              title={t.hint}
              onClick={() => pick(t.kind)}
              className={`flex items-center gap-2 p-1.5 rounded-md border cursor-pointer text-left ${
                opts.kind === t.kind
                  ? 'bg-pea-accent/20 border-pea-accent text-pea-bright'
                  : 'bg-pea-darkest border-pea-border text-pea-text hover:text-pea-bright'
              }`}
            >
              <Thumb opts={{ ...opts, kind: t.kind }} />
              <span className="leading-tight">{t.label}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-3">
          {[
            { label: 'Strength', value: Math.round(strength * 100), min: 5, max: 100, unit: '%', set: (v: number) => setStrength(v / 100) },
            { label: 'Contrast', value: Math.round(opts.contrast * 100), min: 5, max: 100, unit: '%', set: (v: number) => setOpts((p) => ({ ...p, contrast: v / 100 })) },
            { label: 'Size', value: Math.round(opts.scale * 100), min: 50, max: 400, unit: '%', set: (v: number) => setOpts((p) => ({ ...p, scale: v / 100 })) },
          ].map((s) => (
            <label key={s.label} className="space-y-1 block">
              <span className="flex justify-between">
                <span className="text-pea-bright">{s.label}</span>
                <span className="font-mono text-pea-accent">
                  {s.value}
                  {s.unit}
                </span>
              </span>
              <input
                type="range"
                min={s.min}
                max={s.max}
                value={s.value}
                onChange={(e) => s.set(Number(e.target.value))}
                className="w-full"
              />
            </label>
          ))}
          <label className="space-y-1 block">
            <span className="text-pea-bright block">Blend</span>
            <select
              value={blend}
              onChange={(e) => setBlend(e.target.value as TextureBlend)}
              className="w-full bg-pea-darkest border border-pea-border px-2 py-1 text-pea-bright text-xs"
            >
              {BLENDS.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.label}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>
    </Modal>
  );
};
