import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, Sparkles } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  applyDetailEnhance,
  DEFAULT_DETAIL_PARAMS,
  DetailEnhanceParams,
} from '../../core/filters/detailEnhance';
import { putWithinSelection } from '../../core/filters/putWithinSelection';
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
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();
  const [params, setParams] = useState<DetailEnhanceParams>(DEFAULT_DETAIL_PARAMS);
  const [preview, setPreview] = useState(true);

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const originalRef = useRef<ImageData | null>(null);
  const debounceRef = useRef<number | null>(null);

  useEffect(() => {
    if (modalOpen !== 'detail-enhance' || !activeLayer) return;
    originalRef.current = activeLayer.ctx.getImageData(0, 0, activeLayer.width, activeLayer.height);
    setParams(DEFAULT_DETAIL_PARAMS);
    setPreview(true);
    return () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
      if (originalRef.current && activeLayer) {
        activeLayer.ctx.putImageData(originalRef.current, 0, 0);
        useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
      }
      originalRef.current = null;
    };
  }, [modalOpen, activeLayer]);

  useEffect(() => {
    if (modalOpen !== 'detail-enhance' || !activeLayer || !originalRef.current) return;

    if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => {
      if (!originalRef.current || !activeLayer) return;
      if (!preview) {
        activeLayer.ctx.putImageData(originalRef.current, 0, 0);
        useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
        return;
      }
      const working = new ImageData(
        new Uint8ClampedArray(originalRef.current.data),
        originalRef.current.width,
        originalRef.current.height
      );
      applyDetailEnhance(working, params);
      putWithinSelection(activeLayer, originalRef.current, working);
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    }, 40);

    return () => {
      if (debounceRef.current !== null) window.clearTimeout(debounceRef.current);
    };
  }, [modalOpen, activeLayer, params, preview]);

  const handleClose = () => {
    if (originalRef.current && activeLayer) {
      activeLayer.ctx.putImageData(originalRef.current, 0, 0);
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    }
    originalRef.current = null;
    openModal(null);
  };

  const handleApply = () => {
    if (!activeLayer || !originalRef.current) {
      openModal(null);
      return;
    }
    const working = new ImageData(
      new Uint8ClampedArray(originalRef.current.data),
      originalRef.current.width,
      originalRef.current.height
    );
    applyDetailEnhance(working, params);
    putWithinSelection(activeLayer, originalRef.current, working);
    originalRef.current = null;
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    pushHistory('Detail & Dehaze');
    openModal(null);
  };

  const hasChanges =
    params.dehaze !== 0 || params.texture !== 0 || params.clarity !== 0 || params.denoise !== 0;

  return (
    <Modal
      open={modalOpen === 'detail-enhance'}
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
