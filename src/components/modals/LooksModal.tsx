import { putWithinSelection } from '../../core/filters/putWithinSelection';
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
        type="button"
        onClick={() => onSelect(preset.id)}
        aria-pressed={selected}
        title={preset.description}
        className={`group flex flex-col rounded-md overflow-hidden border text-left transition-all cursor-pointer touch-manipulation ${
          selected
            ? 'border-pea-accent ring-1 ring-pea-accent bg-pea-hover'
            : 'border-pea-border bg-pea-darker/60 hover:border-pea-text/60 hover:bg-pea-hover/60'
        }`}
      >
        <div className="w-full aspect-[4/3] bg-pea-darkest flex items-center justify-center overflow-hidden">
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
  const tw = Math.max(1, Math.round(source.width * scale));
  const th = Math.max(1, Math.round(source.height * scale));

  const srcCanvas = document.createElement('canvas');
  srcCanvas.width = source.width;
  srcCanvas.height = source.height;
  const sCtx = srcCanvas.getContext('2d');
  if (sCtx) sCtx.putImageData(source, 0, 0);

  const dstCanvas = document.createElement('canvas');
  dstCanvas.width = tw;
  dstCanvas.height = th;
  const dCtx = dstCanvas.getContext('2d');
  if (!dCtx) {
    return new ImageData(new Uint8ClampedArray(source.data), source.width, source.height);
  }
  dCtx.imageSmoothingEnabled = true;
  dCtx.imageSmoothingQuality = 'medium';
  dCtx.drawImage(srcCanvas, 0, 0, tw, th);
  return dCtx.getImageData(0, 0, tw, th);
}

export const LooksModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();
  const [selectedLookId, setSelectedLookId] = useState<LookId | null>(null);
  const [intensity, setIntensity] = useState<number>(100);
  const [preview, setPreview] = useState<boolean>(true);
  const [baseThumb, setBaseThumb] = useState<ImageData | null>(null);

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const origDataRef = useRef<ImageData | null>(null);
  const prevTriggerRef = useRef<{ lookId: LookId | null; preview: boolean }>({
    lookId: null,
    preview: true,
  });

  useEffect(() => {
    const layer = useEditorStore.getState().layers.find((l) => l.id === activeLayerId);
    if (modalOpen === 'looks' && layer) {
      setSelectedLookId(null);
      setIntensity(100);
      setPreview(true);
      prevTriggerRef.current = { lookId: null, preview: true };

      const orig = layer.ctx.getImageData(0, 0, layer.width, layer.height);
      const copy = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
      origDataRef.current = copy;
      setBaseThumb(downscaleImageData(copy));
    } else {
      origDataRef.current = null;
      setBaseThumb(null);
    }
  }, [modalOpen, activeLayerId]);

  useEffect(() => {
    if (!activeLayer || !origDataRef.current || modalOpen !== 'looks') return;

    const orig = origDataRef.current;
    const prev = prevTriggerRef.current;
    const immediate = prev.lookId !== selectedLookId || prev.preview !== preview;
    prevTriggerRef.current = { lookId: selectedLookId, preview };

    if (!preview || !selectedLookId) {
      activeLayer.ctx.putImageData(orig, 0, 0);
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
      return;
    }

    const renderLook = () => {
      const result = applyLook(orig, selectedLookId, intensity);
      putWithinSelection(activeLayer, origDataRef.current!, result);
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    };

    if (immediate) {
      renderLook();
      return;
    }

    // Debounce + rAF-coalesce rapid intensity slider drags on large photos.
    let rafId: number | null = null;
    const timerId = window.setTimeout(() => {
      rafId = window.requestAnimationFrame(renderLook);
    }, 45);

    return () => {
      window.clearTimeout(timerId);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [selectedLookId, intensity, preview, activeLayer, modalOpen]);

  const selectedPreset = useMemo(
    () => (selectedLookId ? LOOK_PRESETS.find((p) => p.id === selectedLookId) ?? null : null),
    [selectedLookId]
  );

  const handleCancel = useCallback(() => {
    if (activeLayer && origDataRef.current) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    }
    openModal(null);
  }, [activeLayer, openModal]);

  const handleApply = useCallback(() => {
    if (!activeLayer) {
      openModal(null);
      return;
    }
    if (selectedPreset && origDataRef.current) {
      const result = applyLook(origDataRef.current, selectedPreset.id, intensity);
      putWithinSelection(activeLayer, origDataRef.current!, result);
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
      pushHistory(`Look: ${selectedPreset.name}`);
    }
    origDataRef.current = null;
    openModal(null);
  }, [activeLayer, selectedPreset, intensity, pushHistory, openModal]);

  if (modalOpen !== 'looks' || !activeLayer) return null;

  return (
    <div className="fixed inset-0 z-[150] flex items-center justify-center bg-black/45 pointer-events-auto p-3 animate-backdrop-enter">
      <EscapeToCancel onEscape={handleCancel} />
      <div className="w-[460px] max-w-full bg-pea-panel border border-pea-border shadow-modal rounded-xl overflow-hidden flex flex-col text-xs text-pea-text select-none max-h-[88vh] animate-modal-enter">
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
          <div className="grid grid-cols-3 sm:grid-cols-4 gap-2">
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
            className="px-3 py-1 bg-pea-panel hover:bg-pea-hover border border-pea-border text-pea-text hover:text-pea-bright rounded cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-4 py-1 bg-pea-accent hover:bg-blue-600 text-white font-medium rounded flex items-center space-x-1 shadow-xs cursor-pointer"
          >
            <Check size={12} />
            <span>OK</span>
          </button>
        </div>
      </div>
    </div>
  );
};
