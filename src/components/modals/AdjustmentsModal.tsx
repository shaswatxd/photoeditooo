import React, { useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Adjustments } from '../../core/filters/Adjustments';
import { X, SlidersHorizontal } from 'lucide-react';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs">
      <div className="bg-pea-panel border border-pea-border w-[440px] shadow-2xl rounded-lg text-pea-text text-sm overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2">
            <SlidersHorizontal size={14} className="text-indigo-400" />
            <span className="font-semibold text-pea-bright text-xs">Tone & Color Adjustments</span>
          </div>
          <button
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-1 cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4">
          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>Brightness</span>
              <span className="font-mono text-pea-bright">{brightness}</span>
            </div>
            <input
              type="range"
              min="-100"
              max="100"
              value={brightness}
              onChange={(e) => setBrightness(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>Contrast</span>
              <span className="font-mono text-pea-bright">{contrast}</span>
            </div>
            <input
              type="range"
              min="-100"
              max="100"
              value={contrast}
              onChange={(e) => setContrast(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>Hue Shift</span>
              <span className="font-mono text-pea-bright">{hue}°</span>
            </div>
            <input
              type="range"
              min="-180"
              max="180"
              value={hue}
              onChange={(e) => setHue(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span>Saturation</span>
              <span className="font-mono text-pea-bright">{saturation}</span>
            </div>
            <input
              type="range"
              min="-100"
              max="100"
              value={saturation}
              onChange={(e) => setSaturation(Number(e.target.value))}
              className="w-full accent-indigo-500 cursor-pointer"
            />
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3 bg-pea-darker border-t border-pea-border">
          <button
            onClick={() => {
              setBrightness(0);
              setContrast(0);
              setHue(0);
              setSaturation(0);
            }}
            className="px-3 py-1.5 text-xs text-pea-text hover:bg-pea-hover mr-auto rounded-md cursor-pointer"
          >
            Reset All
          </button>
          <button
            onClick={() => openModal(null)}
            className="px-4 py-1.5 text-xs text-pea-text hover:bg-pea-hover rounded-md cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            className="px-5 py-1.5 text-xs bg-indigo-600 text-white font-medium hover:bg-indigo-500 rounded-md shadow-brand transition-colors cursor-pointer"
          >
            Apply Changes
          </button>
        </div>
      </div>
    </div>
  );
};
