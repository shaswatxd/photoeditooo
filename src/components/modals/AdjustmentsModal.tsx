import React, { useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Adjustments } from '../../core/filters/Adjustments';
import { X } from 'lucide-react';

export const AdjustmentsModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();
  const [brightness, setBrightness] = useState(0);
  const [contrast, setContrast] = useState(0);
  const [hue, setHue] = useState(0);
  const [saturation, setSaturation] = useState(0);

  if (modalOpen !== 'adjustments') return null;

  const activeLayer = layers.find((l) => l.id === activeLayerId);

  const handleApply = () => {
    if (!activeLayer) return;

    const imgData = activeLayer.ctx.getImageData(0, 0, activeLayer.width, activeLayer.height);
    if (brightness !== 0 || contrast !== 0) {
      Adjustments.applyBrightnessContrast(imgData, brightness, contrast);
    }
    if (hue !== 0 || saturation !== 0) {
      Adjustments.applyHueSaturation(imgData, hue, saturation);
    }
    activeLayer.ctx.putImageData(imgData, 0, 0);
    useEditorStore.setState({ layers: [...layers] });
    pushHistory('Apply Adjustments');
    openModal(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-2xs">
      <div className="bg-pea-panel border border-pea-border w-[380px] shadow-xl text-pea-text text-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <span className="font-medium text-pea-bright text-xs">Adjustments</span>
          <button
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-0.5 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-3.5">
          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span>Brightness</span>
              <span className="font-mono text-pea-bright">{brightness}</span>
            </div>
            <input
              type="range"
              min="-100"
              max="100"
              value={brightness}
              onChange={(e) => setBrightness(Number(e.target.value))}
              className="w-full accent-pea-accent cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span>Contrast</span>
              <span className="font-mono text-pea-bright">{contrast}</span>
            </div>
            <input
              type="range"
              min="-100"
              max="100"
              value={contrast}
              onChange={(e) => setContrast(Number(e.target.value))}
              className="w-full accent-pea-accent cursor-pointer"
            />
          </div>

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
              className="w-full accent-pea-accent cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-[11px] mb-1">
              <span>Saturation</span>
              <span className="font-mono text-pea-bright">{saturation}</span>
            </div>
            <input
              type="range"
              min="-100"
              max="100"
              value={saturation}
              onChange={(e) => setSaturation(Number(e.target.value))}
              className="w-full accent-pea-accent cursor-pointer"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-3.5 py-2.5 bg-pea-darker border-t border-pea-border">
          <button
            onClick={() => {
              setBrightness(0);
              setContrast(0);
              setHue(0);
              setSaturation(0);
            }}
            className="px-2.5 py-1 text-xs text-pea-text hover:bg-pea-hover mr-auto cursor-pointer"
          >
            Reset
          </button>
          <button
            onClick={() => openModal(null)}
            className="px-3 py-1 text-xs text-pea-text hover:bg-pea-hover cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            className="px-4 py-1 text-xs bg-pea-accent text-white font-medium hover:bg-pea-accentHover cursor-pointer"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
