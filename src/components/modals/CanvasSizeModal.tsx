import React, { useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { X } from 'lucide-react';

export const CanvasSizeModal: React.FC = () => {
  const { modalOpen, openModal, document: doc, layers, pushHistory } = useEditorStore();
  const [width, setWidth] = useState(doc.width);
  const [height, setHeight] = useState(doc.height);

  if (modalOpen !== 'canvas-size') return null;

  const handleApply = () => {
    const nw = Math.max(10, Number(width));
    const nh = Math.max(10, Number(height));

    for (const layer of layers) {
      layer.resize(nw, nh);
    }

    useEditorStore.setState((state) => ({
      document: {
        ...state.document,
        width: nw,
        height: nh,
      },
    }));

    pushHistory(`Canvas Size: ${nw}×${nh}`);
    openModal(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs">
      <div className="bg-pea-panel border border-pea-border w-[380px] shadow-2xl text-pea-text text-sm">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2 bg-pea-darker border-b border-pea-border">
          <span className="font-semibold text-pea-bright text-xs">Canvas Size</span>
          <button
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-1"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          <div className="text-xs text-pea-text/80 mb-2">
            Current size: {doc.width} × {doc.height} px
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-pea-text mb-1">New Width (px)</label>
              <input
                type="number"
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border px-3 py-1.5 text-pea-bright text-xs focus:outline-none focus:border-pea-accent"
              />
            </div>
            <div>
              <label className="block text-xs text-pea-text mb-1">New Height (px)</label>
              <input
                type="number"
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border px-3 py-1.5 text-pea-bright text-xs focus:outline-none focus:border-pea-accent"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-3 bg-pea-darker border-t border-pea-border">
          <button
            onClick={() => openModal(null)}
            className="px-4 py-1.5 text-xs text-pea-text hover:bg-pea-hover"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            className="px-5 py-1.5 text-xs bg-pea-accent text-white font-medium hover:bg-pea-accentHover"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
