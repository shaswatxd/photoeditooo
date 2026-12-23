import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { BlendMode } from '../../types/editor';
import { BLEND_MODE_OPTIONS, compositeCustomBlend, isCustomBlendMode } from '../../core/blendModes';
import { X } from 'lucide-react';

export const FillModal: React.FC = () => {
  const {
    modalOpen,
    openModal,
    activeLayerId,
    layers,
    foregroundColor,
    backgroundColor,
    selectionMask,
    pushHistory,
  } = useEditorStore();

  const [contents, setContents] = useState<'fg' | 'bg' | 'white' | 'black' | 'gray' | 'custom'>('fg');
  const [customColor, setCustomColor] = useState('#ff0000');
  const [blendMode, setBlendMode] = useState<BlendMode>('source-over');
  const [opacity, setOpacity] = useState<number>(100);
  const [preserveTransparency, setPreserveTransparency] = useState<boolean>(false);

  useEffect(() => {
    if (modalOpen !== 'fill') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, openModal]);

  if (modalOpen !== 'fill') return null;

  const handleApply = () => {
    const activeLayer = layers.find((l) => l.id === activeLayerId);
    if (!activeLayer || activeLayer.locked || activeLayer.lockPixels) {
      openModal(null);
      return;
    }

    let fillColor = foregroundColor;
    if (contents === 'bg') fillColor = backgroundColor;
    else if (contents === 'white') fillColor = '#ffffff';
    else if (contents === 'black') fillColor = '#000000';
    else if (contents === 'gray') fillColor = '#808080';
    else if (contents === 'custom') fillColor = customColor;

    const alpha = Math.max(0, Math.min(1, opacity / 100));
    const ctx = activeLayer.ctx;

    if (isCustomBlendMode(blendMode)) {
      const fillCanvas = document.createElement('canvas');
      fillCanvas.width = activeLayer.width;
      fillCanvas.height = activeLayer.height;
      const fCtx = fillCanvas.getContext('2d');
      if (fCtx) {
        if (selectionMask.hasSelection()) {
          selectionMask.applyClip(fCtx, activeLayer.x, activeLayer.y);
        }
        fCtx.fillStyle = fillColor;
        fCtx.fillRect(0, 0, activeLayer.width, activeLayer.height);
        if (preserveTransparency) {
          fCtx.globalCompositeOperation = 'destination-in';
          fCtx.drawImage(activeLayer.canvas, 0, 0);
        }
        compositeCustomBlend(ctx, fillCanvas, 0, 0, blendMode, alpha);
      }
      fillCanvas.width = 0;
      fillCanvas.height = 0;
    } else if (preserveTransparency && blendMode !== 'source-over') {
      // Blend the fill against the existing pixels on a scratch canvas, then
      // mask back by the layer's original alpha so both blend mode and alpha hold.
      const scratch = document.createElement('canvas');
      scratch.width = activeLayer.width;
      scratch.height = activeLayer.height;
      const sCtx = scratch.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(activeLayer.canvas, 0, 0);
        sCtx.save();
        sCtx.globalCompositeOperation = blendMode as GlobalCompositeOperation;
        sCtx.globalAlpha = alpha;
        if (selectionMask.hasSelection()) {
          selectionMask.applyClip(sCtx, activeLayer.x, activeLayer.y);
        }
        sCtx.fillStyle = fillColor;
        sCtx.fillRect(0, 0, activeLayer.width, activeLayer.height);
        sCtx.restore();
        sCtx.globalCompositeOperation = 'destination-in';
        sCtx.drawImage(activeLayer.canvas, 0, 0);

        ctx.save();
        ctx.clearRect(0, 0, activeLayer.width, activeLayer.height);
        ctx.drawImage(scratch, 0, 0);
        ctx.restore();
      }
      scratch.width = 0;
      scratch.height = 0;
    } else {
      ctx.save();
      ctx.globalCompositeOperation = preserveTransparency
        ? 'source-atop'
        : (blendMode as GlobalCompositeOperation);
      ctx.globalAlpha = alpha;
      if (selectionMask.hasSelection()) {
        selectionMask.applyClip(ctx, activeLayer.x, activeLayer.y);
      }
      ctx.fillStyle = fillColor;
      ctx.fillRect(0, 0, activeLayer.width, activeLayer.height);
      ctx.restore();
    }

    activeLayer.invalidateRenderCache();
    useEditorStore.setState({
      layers: [...layers],
      isDirty: true,
    });

    pushHistory(`Fill (${contents})`);
    openModal(null);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) openModal(null);
      }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3 animate-backdrop-enter"
    >
      <div role="dialog" aria-modal="true" aria-label="Fill" className="bg-pea-panel border border-pea-border w-[92vw] max-w-[360px] max-h-[90vh] overflow-y-auto shadow-2xl text-pea-text text-xs rounded-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-pea-darker border-b border-pea-border">
          <span className="font-semibold text-pea-bright text-xs">Fill</span>
          <button
            type="button"
            aria-label="Close fill dialog"
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-0.5 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          <div className="space-y-1">
            <label className="block text-ui-xs font-medium text-pea-bright">Contents</label>
            <select aria-label="Contents"
              value={contents}
              onChange={(e) => setContents(e.target.value as 'fg' | 'bg' | 'white' | 'black' | 'gray' | 'custom')}
              className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright text-xs focus:outline-hidden focus:border-pea-accent cursor-pointer"
            >
              <option value="fg">Foreground color</option>
              <option value="bg">Background color</option>
              <option value="white">White</option>
              <option value="black">Black</option>
              <option value="gray">50% Gray</option>
              <option value="custom">Color...</option>
            </select>
          </div>

          {contents === 'custom' && (
            <div className="flex items-center gap-2">
              <input aria-label="Custom color"
                type="color"
                value={customColor}
                onChange={(e) => setCustomColor(e.target.value)}
                className="w-8 h-8 rounded border border-pea-border cursor-pointer bg-transparent"
              />
              <span className="font-mono text-pea-bright">{customColor.toUpperCase()}</span>
            </div>
          )}

          <div className="border-t border-pea-border pt-3 space-y-3">
            <span className="block text-ui-xs font-medium text-pea-bright">Blending</span>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-ui-xs text-pea-text mb-1">Mode</label>
                <select aria-label="Mode"
                  value={blendMode}
                  onChange={(e) => setBlendMode(e.target.value as BlendMode)}
                  className="w-full bg-pea-darkest border border-pea-border px-2 py-1 text-pea-bright text-xs focus:outline-hidden focus:border-pea-accent cursor-pointer"
                >
                  {BLEND_MODE_OPTIONS.map((b) => (
                    <option key={b.value} value={b.value}>
                      {b.label}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-ui-xs text-pea-text mb-1">Opacity (%)</label>
                <input aria-label="Opacity (%)"
                  type="number"
                  min={0}
                  max={100}
                  value={opacity}
                  onChange={(e) => setOpacity(Math.max(0, Math.min(100, Number(e.target.value))))}
                  className="w-full bg-pea-darkest border border-pea-border px-2 py-1 text-pea-bright font-mono text-xs focus:outline-hidden focus:border-pea-accent"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 pt-1 text-ui-xs text-pea-text cursor-pointer select-none">
              <input
                type="checkbox"
                checked={preserveTransparency}
                onChange={(e) => setPreserveTransparency(e.target.checked)}
                className="rounded border-pea-border bg-pea-darkest text-pea-accent focus:ring-0 cursor-pointer"
              />
              <span>Preserve transparency</span>
            </label>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-3.5 py-2.5 bg-pea-darker border-t border-pea-border">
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
            Fill
          </button>
        </div>
      </div>
    </div>
  );
};
