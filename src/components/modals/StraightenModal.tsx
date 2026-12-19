import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { Compositor } from '../../core/Compositor';
import { MAX_STRAIGHTEN_DEG, straightenCropRect } from '../../core/straighten';
import { createCanvas } from '../../utils/canvasHelper';
import { runWithProgress } from '../../store/useProgressStore';
import { EscapeToCancel } from '../common/EscapeToCancel';

const PREVIEW_W = 560;
const PREVIEW_H = 360;
/** Spacing of the guide lines over the preview, in preview pixels. */
const GRID = 28;

export const StraightenModal: React.FC = () => {
  const openModal = useEditorStore((s) => s.openModal);
  const layers = useEditorStore((s) => s.layers);
  const doc = useEditorStore((s) => s.document);
  const straightenDocument = useEditorStore((s) => s.straightenDocument);

  const [angle, setAngle] = useState(0);
  const [crop, setCrop] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // A small flattened copy of the document, made once, so the slider stays smooth.
  const snapshot = useMemo(() => {
    const scale = Math.min(PREVIEW_W / doc.width, PREVIEW_H / doc.height) * 0.86;
    const full = createCanvas(doc.width, doc.height);
    const fctx = full.getContext('2d');
    if (fctx) Compositor.compositeLayers(layers, fctx, doc.width, doc.height, false);
    const w = Math.max(1, Math.round(doc.width * scale));
    const h = Math.max(1, Math.round(doc.height * scale));
    const small = createCanvas(w, h);
    small.getContext('2d')?.drawImage(full, 0, 0, w, h);
    full.width = 0;
    return { canvas: small, w, h };
  }, [layers, doc.width, doc.height]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx) return;
    const { canvas: img, w, h } = snapshot;
    const rad = (angle * Math.PI) / 180;
    ctx.clearRect(0, 0, PREVIEW_W, PREVIEW_H);
    ctx.save();
    ctx.translate(PREVIEW_W / 2, PREVIEW_H / 2);
    ctx.rotate(rad);
    ctx.drawImage(img, -w / 2, -h / 2);
    ctx.restore();

    // Shade what the crop will remove.
    const r = straightenCropRect(w, h, rad);
    const left = (PREVIEW_W - w) / 2 + (crop ? r.x : 0);
    const top = (PREVIEW_H - h) / 2 + (crop ? r.y : 0);
    const cw = crop ? r.width : w;
    const ch = crop ? r.height : h;
    if (crop) {
      ctx.fillStyle = 'rgba(16, 17, 20, 0.62)';
      ctx.beginPath();
      ctx.rect(0, 0, PREVIEW_W, PREVIEW_H);
      ctx.rect(left, top, cw, ch);
      ctx.fill('evenodd');
    }

    // Level guide lines, to line up a horizon or a wall.
    ctx.save();
    ctx.beginPath();
    ctx.rect(left, top, cw, ch);
    ctx.clip();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = left + GRID; x < left + cw; x += GRID) {
      ctx.moveTo(Math.round(x) + 0.5, top);
      ctx.lineTo(Math.round(x) + 0.5, top + ch);
    }
    for (let y = top + GRID; y < top + ch; y += GRID) {
      ctx.moveTo(left, Math.round(y) + 0.5);
      ctx.lineTo(left + cw, Math.round(y) + 0.5);
    }
    ctx.stroke();
    ctx.restore();
    ctx.strokeStyle = '#60a5fa';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.round(left) + 0.5, Math.round(top) + 0.5, Math.round(cw) - 1, Math.round(ch) - 1);
  }, [snapshot, angle, crop]);

  const close = () => openModal(null);

  const apply = () => {
    const a = angle;
    const c = crop;
    close();
    if (Math.abs(a) < 0.05) return;
    void runWithProgress(
      { label: 'Straighten', detail: 'Turning layers…', percent: 30, completeDetail: 'Straightened' },
      async () => {
        straightenDocument(a, c);
      }
    );
  };

  const finalSize = useMemo(() => {
    if (!crop || Math.abs(angle) < 0.05) return `${doc.width} × ${doc.height} px`;
    const r = straightenCropRect(doc.width, doc.height, (angle * Math.PI) / 180);
    return `${r.width} × ${r.height} px`;
  }, [crop, angle, doc.width, doc.height]);

  return (
    <div
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 select-none"
      onClick={close}
      role="presentation"
    >
      <EscapeToCancel onEscape={close} />
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="straighten-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') close();
        }}
        onSubmit={(e) => {
          e.preventDefault();
          apply();
        }}
        className="animate-modal-enter w-full max-w-[600px] bg-pea-panel border border-pea-border rounded-sm shadow-modal flex flex-col text-pea-text text-sm"
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-pea-darker border-b border-pea-border">
          <h2 id="straighten-title" className="m-0 text-xs font-semibold text-pea-bright">
            Straighten
          </h2>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="text-pea-text hover:text-pea-bright p-1 rounded-xs hover:bg-pea-panel cursor-pointer transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        <div className="p-4 flex flex-col gap-4">
          <canvas
            ref={canvasRef}
            width={PREVIEW_W}
            height={PREVIEW_H}
            className="w-full h-auto rounded-xs border border-pea-border bg-pea-darkest"
            role="img"
            aria-label={`Preview turned by ${angle.toFixed(1)} degrees`}
          />
          <p className="m-0 text-ui-sm text-pea-muted">
            Line up a horizon or a wall with the guide lines. Text and shape layers stay level.
          </p>

          <div className="flex items-center gap-3">
            <label htmlFor="straighten-angle" className="text-pea-bright shrink-0">
              Angle
            </label>
            <input
              id="straighten-angle"
              type="range"
              min={-MAX_STRAIGHTEN_DEG}
              max={MAX_STRAIGHTEN_DEG}
              step={0.1}
              value={angle}
              onChange={(e) => setAngle(Number(e.target.value))}
              className="flex-1"
            />
            <input
              type="number"
              aria-label="Angle in degrees"
              min={-MAX_STRAIGHTEN_DEG}
              max={MAX_STRAIGHTEN_DEG}
              step={0.1}
              value={Number(angle.toFixed(1))}
              onChange={(e) => {
                const v = Number(e.target.value);
                if (Number.isFinite(v)) setAngle(Math.max(-MAX_STRAIGHTEN_DEG, Math.min(MAX_STRAIGHTEN_DEG, v)));
              }}
              className="w-20 h-8 px-2 rounded-xs border border-pea-border bg-pea-darkest text-pea-bright tabular-nums text-right"
            />
            <span aria-hidden="true">°</span>
            <button
              type="button"
              onClick={() => setAngle(0)}
              title="Back to 0°"
              aria-label="Reset angle"
              className="w-8 h-8 flex items-center justify-center rounded-xs text-pea-text hover:text-pea-bright hover:bg-pea-hover cursor-pointer"
            >
              <RotateCcw size={14} />
            </button>
          </div>

          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={crop} onChange={(e) => setCrop(e.target.checked)} className="accent-pea-accent" />
            <span>Crop the empty corners</span>
            <span className="ml-auto text-ui-sm text-pea-muted tabular-nums">Result: {finalSize}</span>
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-pea-border">
          <button type="button" onClick={close} className="dlg-btn">
            Cancel
          </button>
          <button type="submit" disabled={Math.abs(angle) < 0.05} className="dlg-btn dlg-btn-primary">
            Straighten
          </button>
        </div>
      </form>
    </div>
  );
};
