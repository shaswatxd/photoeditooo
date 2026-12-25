import { useLivePreview } from '../../hooks/useLivePreview';
import { shrinkRegion, type PreviewEffect } from '../../store/livePreview';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { LOOK_PRESETS, LookId, LookPreset, applyLook } from '../../core/filters/looks';
import { EscapeToCancel } from '../common/EscapeToCancel';
import { Sparkles, X, Check, RotateCcw } from 'lucide-react';

const THUMB_MAX_DIM = 96;

interface LookThumbnailProps {
  preset: LookPreset;
  baseThumb: ImageData | null;
  selected: boolean;
  onSelect: (id: LookId) => void;
}

const LookThumbnail: React.FC<LookThumbnailProps> = React.memo(
  ({ preset, baseThumb, selected, onSelect }) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);

    // The look chosen before the dialog opened may lie outside the row.
    useEffect(() => {
      if (selected) buttonRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
    }, [selected]);

    useEffect(() => {
      const canvas = canvasRef.current;
      if (!canvas || !baseThumb) return;
      canvas.width = baseThumb.width;
      canvas.height = baseThumb.height;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const styled = applyLook(baseThumb, preset.id, 100);
      ctx.putImageData(styled, 0, 0);
    }, [baseThumb, preset.id]);

    return (
      <button
        ref={buttonRef}
        type="button"
        onClick={() => onSelect(preset.id)}
        aria-pressed={selected}
        title={preset.description}
        className={`group flex flex-col max-md:w-22 max-md:shrink-0 rounded-md overflow-hidden border text-left transition-all cursor-pointer touch-manipulation ${
          selected
            ? 'border-pea-accent ring-1 ring-pea-accent bg-pea-hover'
            : 'border-pea-border bg-pea-darker/60 hover:border-pea-text/60 hover:bg-pea-hover/60'
        }`}
      >
        <div className="w-full aspect-4/3 bg-pea-darkest flex items-center justify-center overflow-hidden">
          {baseThumb ? (
            <canvas
              ref={canvasRef}
              className="w-full h-full object-cover pointer-events-none"
            />
          ) : (
            <div className="w-full h-full bg-pea-darker" />
          )}
        </div>
        <div className="px-2 py-1.5 flex items-center justify-between gap-1">
          <span
            className={`text-ui-xs truncate ${
              selected ? 'text-pea-bright font-semibold' : 'text-pea-text group-hover:text-pea-bright'
            }`}
          >
            {preset.name}
          </span>
        </div>
      </button>
    );
  }
);

LookThumbnail.displayName = 'LookThumbnail';

function downscaleImageData(source: ImageData): ImageData {
  const scale = Math.min(1, THUMB_MAX_DIM / Math.max(1, source.width, source.height));
  const whole = { x: 0, y: 0, width: source.width, height: source.height };
  return shrinkRegion(source, whole, Math.max(1, Math.round(source.width * scale)), Math.max(1, Math.round(source.height * scale)));
}

export const LooksModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();
  const [selectedLookId, setSelectedLookId] = useState<LookId | null>(null);
  const [intensity, setIntensity] = useState<number>(100);
  const [preview, setPreview] = useState<boolean>(true);
  const [baseThumb, setBaseThumb] = useState<ImageData | null>(null);

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const effect = useMemo<PreviewEffect | null>(
    () =>
      selectedLookId
        ? { apply: (d) => d.data.set(applyLook(d, selectedLookId, intensity).data) }
        : null,
    [selectedLookId, intensity]
  );
  const liveRef = useLivePreview(modalOpen === 'looks', activeLayerId, preview ? effect : null);

  useEffect(() => {
    const layer = useEditorStore.getState().layers.find((l) => l.id === activeLayerId);
    if (modalOpen === 'looks' && layer) {
      setSelectedLookId(useEditorStore.getState().looksPreset);
      setIntensity(100);
      setPreview(true);
      setBaseThumb(liveRef.current ? downscaleImageData(liveRef.current.original) : null);
    } else {
      setBaseThumb(null);
    }
  }, [modalOpen, activeLayerId, liveRef]);

  const selectedPreset = useMemo(
    () => (selectedLookId ? LOOK_PRESETS.find((p) => p.id === selectedLookId) ?? null : null),
    [selectedLookId]
  );

  const handleCancel = useCallback(() => {
    if (liveRef.current && !liveRef.current.cancel()) return;
    openModal(null);
  }, [liveRef, openModal]);

  const handleApply = useCallback(async () => {
    if (!selectedPreset) {
      handleCancel();
      return;
    }
    const label = `Look: ${selectedPreset.name}`;
    if (!(await liveRef.current?.commit(effect, label))) return;
    pushHistory(label);
    openModal(null);
  }, [liveRef, selectedPreset, effect, handleCancel, pushHistory, openModal]);

  if (modalOpen !== 'looks' || !activeLayer) return null;

  return (
    <div className="preview-dock fixed inset-0 z-modal flex items-center justify-center bg-black/45 pointer-events-auto p-3 animate-backdrop-enter">
      <EscapeToCancel onEscape={handleCancel} />
      <div role="dialog" aria-modal="true" aria-label="Looks" className="w-[460px] max-w-full bg-pea-panel border border-pea-border shadow-modal rounded-xl overflow-hidden flex flex-col text-xs text-pea-text select-none max-h-[88vh] animate-modal-enter">
        {/* Header */}
        <div className="flex items-center justify-between px-3 py-2 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2">
            <Sparkles size={14} className="text-pea-accent" />
            <span className="font-semibold text-pea-bright">Looks presets</span>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Close looks dialog"
            className="text-pea-text hover:text-pea-bright p-1 rounded cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Body */}
        <div className="p-3 space-y-3 overflow-y-auto">
          {/* One row on phones, so the photo above stays large. */}
          <div className="grid grid-cols-4 gap-2 max-md:flex max-md:overflow-x-auto no-scrollbar max-md:-mx-3 max-md:px-3 max-md:py-0.5">
            {LOOK_PRESETS.map((preset) => (
              <LookThumbnail
                key={preset.id}
                preset={preset}
                baseThumb={baseThumb}
                selected={selectedLookId === preset.id}
                onSelect={setSelectedLookId}
              />
            ))}
          </div>

          {/* Intensity Slider */}
          <div className="pt-2 border-t border-pea-border space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="looks-intensity" className="text-pea-bright font-medium">
                Intensity
              </label>
              <span className="font-mono text-pea-text">{intensity}%</span>
            </div>
            <input
              id="looks-intensity"
              type="range"
              min={0}
              max={100}
              value={intensity}
              disabled={!selectedLookId}
              onChange={(e) => setIntensity(Number(e.target.value))}
              className="w-full accent-pea-accent cursor-pointer disabled:opacity-40"
            />
          </div>

          {/* Preview & Reset */}
          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center space-x-2 cursor-pointer">
              <input
                type="checkbox"
                checked={preview}
                onChange={(e) => setPreview(e.target.checked)}
                className="rounded border-pea-border bg-pea-darkest text-pea-accent focus:ring-0"
              />
              <span className="text-pea-bright font-medium">Live preview</span>
            </label>

            <button
              type="button"
              onClick={() => {
                setSelectedLookId(null);
                setIntensity(100);
              }}
              className="flex items-center space-x-1 px-2 py-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded border border-pea-border cursor-pointer"
            >
              <RotateCcw size={11} />
              <span>Reset</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end space-x-2 px-3 py-2 bg-pea-darker border-t border-pea-border">
          <button
            type="button"
            onClick={handleCancel}
            className="dlg-btn"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="dlg-btn dlg-btn-primary"
          >
            <Check size={12} />
            <span>Apply look</span>
          </button>
        </div>
      </div>
    </div>
  );
};
