import React, { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  applyDetailEnhance,
  DEFAULT_DETAIL_PARAMS,
  DETAIL_REACH,
  DetailEnhanceParams,
} from '../../core/filters/detailEnhance';
import { useLivePreview } from '../../hooks/useLivePreview';
import type { PreviewEffect } from '../../store/livePreview';
import { Button, Modal } from '../ui';

const SLIDERS: Array<{
  key: keyof DetailEnhanceParams;
  label: string;
  hint: string;
  min: number;
  max: number;
}> = [
  { key: 'dehaze', label: 'Dehaze', hint: 'Cut through fog and atmospheric haze, or add soft mist', min: -100, max: 100 },
  { key: 'texture', label: 'Texture', hint: 'Crisp up or smooth fine surface detail without halos', min: -100, max: 100 },
  { key: 'clarity', label: 'Clarity', hint: 'Boost or soften midtone local contrast', min: -100, max: 100 },
  { key: 'denoise', label: 'Denoise', hint: 'Reduce ISO grain while keeping object edges sharp', min: 0, max: 100 },
];

export const DetailEnhanceModal: React.FC = () => {
  const { modalOpen, openModal, activeLayerId, pushHistory } = useEditorStore();
  const [params, setParams] = useState<DetailEnhanceParams>(DEFAULT_DETAIL_PARAMS);
  const [preview, setPreview] = useState(true);

  const open = modalOpen === 'detail-enhance';

  useEffect(() => {
    if (!open) return;
    setParams(DEFAULT_DETAIL_PARAMS);
    setPreview(true);
  }, [open, activeLayerId]);

  const hasChanges =
    params.dehaze !== 0 || params.texture !== 0 || params.clarity !== 0 || params.denoise !== 0;

  const effect = useMemo<PreviewEffect | null>(
    () =>
      hasChanges
        ? {
            apply: (d, scale) => applyDetailEnhance(d, params, scale),
            // Dehaze looks for the brightest air in the whole photo.
            spatial: { job: { kind: 'detail', params }, reach: params.dehaze > 0 ? 'layer' : DETAIL_REACH },
          }
        : null,
    [params, hasChanges]
  );
  const liveRef = useLivePreview(open, activeLayerId, preview ? effect : null);

  const handleClose = () => {
    if (liveRef.current && !liveRef.current.cancel()) return;
    openModal(null);
  };

  const handleApply = async () => {
    if (!(await liveRef.current?.commit(effect, 'Detail and dehaze'))) return;
    pushHistory('Detail & Dehaze');
    openModal(null);
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      titleId="detail-enhance-title"
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Detail & Dehaze</span>
        </span>
      }
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => setParams(DEFAULT_DETAIL_PARAMS)}
            disabled={!hasChanges}
            className="mr-auto"
          >
            <RotateCcw size={13} aria-hidden="true" />
            <span>Reset</span>
          </Button>
          <Button variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleApply} disabled={!hasChanges}>
            Apply
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs text-pea-text">
        {SLIDERS.map(({ key, label, hint, min, max }) => (
          <div key={key} className="space-y-1">
            <div className="flex items-center justify-between">
              <label htmlFor={`detail-${key}`} className="font-medium text-pea-bright">
                {label}
              </label>
              <span className="font-mono text-pea-accent tabular-nums">
                {params[key] > 0 && min < 0 ? `+${params[key]}` : params[key]}
              </span>
            </div>
            <input
              id={`detail-${key}`}
              type="range"
              min={min}
              max={max}
              value={params[key]}
              onChange={(e) => setParams((p) => ({ ...p, [key]: Number(e.target.value) }))}
              className="w-full"
            />
            <p className="text-ui-xs text-pea-muted">{hint}</p>
          </div>
        ))}

        <label className="flex items-center gap-2 pt-2 border-t border-pea-border/70 cursor-pointer text-pea-bright">
          <input
            type="checkbox"
            checked={preview}
            onChange={(e) => setPreview(e.target.checked)}
          />
          <span>Live preview</span>
        </label>
      </div>
    </Modal>
  );
};
