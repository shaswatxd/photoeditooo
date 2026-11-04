import React, { useState, useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Adjustments } from '../../core/filters/Adjustments';
import { X } from 'lucide-react';

export const AdjustmentsModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [hue, setHue] = useState(0);
  const [saturation, setSaturation] = useState(0);
  const [preview, setPreview] = useState(true);

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const origDataRef = useRef<ImageData | null>(null);

  // Backup original layer pixels when modal opens
  useEffect(() => {
    if (modalOpen === 'adjustments' && activeLayer) {
      setBrightness(0);
      setContrast(0);
      setHue(0);
      setSaturation(0);
      setPreview(true);

      const orig = activeLayer.ctx.getImageData(0, 0, activeLayer.width, activeLayer.height);
      // Deep copy pixel array
      const copy = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
      origDataRef.current = copy;
    } else {
      origDataRef.current = null;
    }
  }, [modalOpen, activeLayerId]);

  // Live real-time preview on canvas as sliders change
  useEffect(() => {
    if (!activeLayer || !origDataRef.current || modalOpen !== 'adjustments') return;

    if (!preview) {
      // Revert to original
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
      return;
    }

    // Clone original buffer and apply current slider transformations
    const orig = origDataRef.current;
    const working = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);

    if (brightness !== 0 || contrast !== 0) {
      Adjustments.applyBrightnessContrast(working, brightness, contrast);
    }
    if (hue !== 0 || saturation !== 0) {
      Adjustments.applyHueSaturation(working, hue, saturation);
    }

    activeLayer.ctx.putImageData(working, 0, 0);
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
  }, [brightness, contrast, hue, saturation, preview, activeLayer, modalOpen]);

  useEffect(() => {
    if (modalOpen !== 'adjustments') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCancel();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, activeLayer, layers]);

  if (modalOpen !== 'adjustments') return null;

  const handleCancel = () => {
    if (activeLayer && origDataRef.current) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      useEditorStore.setState({ layers: [...layers] });
    }
    openModal(null);
  };

  const handleApply = () => {
    if (!activeLayer) return;

    // Apply is already live-previewed on canvas, just commit to history
    pushHistory('Apply Adjustments');
    origDataRef.current = null;
    openModal(null);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3"
    >
      <div className="bg-pea-panel border border-pea-border w-[92vw] max-w-[380px] max-h-[90vh] overflow-y-auto shadow-2xl text-pea-text text-xs rounded-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <span className="font-medium text-pea-bright text-xs">Adjustments</span>
          <button
            onClick={handleCancel}
            className="text-pea-text hover:text-pea-bright p-0.5 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-3.5">
          {/* Brightness */}
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span>Brightness</span>
              <span className="font-mono text-pea-bright">{brightness > 0 ? `+${brightness}` : brightness}</span>
            </div>
            <input
              type="range"
              min="-100"
              max="100"
              value={brightness}
              onChange={(e) => setBrightness(Number(e.target.value))}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          {/* Contrast */}
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span>Contrast</span>
              <span className="font-mono text-pea-bright">{contrast > 0 ? `+${contrast}` : contrast}</span>
            </div>
            <input
              type="range"
              min="-100"
              max="100"
              value={contrast}
              onChange={(e) => setContrast(Number(e.target.value))}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          {/* Hue */}
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span>Hue</span>
              <span className="font-mono text-pea-bright">{hue}°</span>
            </div>
            <input
              type="range"
              min="-180"
              max="180"
              value={hue}
              onChange={(e) => setHue(Number(e.target.value))}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          {/* Saturation */}
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span>Saturation</span>
              <span className="font-mono text-pea-bright">{saturation > 0 ? `+${saturation}` : saturation}</span>
            </div>
            <input
              type="range"
              min="-100"
              max="100"
              value={saturation}
              onChange={(e) => setSaturation(Number(e.target.value))}
              className="w-full accent-blue-500 cursor-pointer"
            />
          </div>

          {/* Live Preview Toggle & Reset */}
          <div className="pt-2 border-t border-pea-border flex items-center justify-between text-[11px]">
            <label className="flex items-center space-x-1.5 cursor-pointer text-pea-bright">
              <input
                type="checkbox"
                checked={preview}
                onChange={(e) => setPreview(e.target.checked)}
                className="accent-blue-500 cursor-pointer"
              />
              <span>Live Preview</span>
            </label>

            <button
              type="button"
              onClick={() => {
                setBrightness(0);
                setContrast(0);
                setHue(0);
                setSaturation(0);
              }}
              className="text-pea-text hover:text-pea-bright cursor-pointer underline text-[10px]"
            >
              Reset Sliders
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-3.5 py-2.5 bg-pea-darker border-t border-pea-border">
          <button
            type="button"
            onClick={handleCancel}
            className="px-3 py-1 text-xs text-pea-text hover:bg-pea-hover cursor-pointer rounded-xs"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="px-4 py-1 text-xs bg-blue-600 hover:bg-blue-500 text-white font-medium cursor-pointer rounded-xs shadow-sm"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
