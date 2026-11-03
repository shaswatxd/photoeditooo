import React, { useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { X, Scaling } from 'lucide-react';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs">
      <div className="bg-pea-panel border border-pea-border w-[400px] shadow-2xl rounded-lg text-pea-text text-sm overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2">
            <Scaling size={14} className="text-indigo-400" />
            <span className="font-semibold text-pea-bright text-xs">Resize Canvas</span>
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
          <div className="text-xs text-pea-text/80 bg-pea-darkest p-2 rounded-md border border-pea-border/60">
            Current Dimensions: <span className="font-mono text-pea-bright">{doc.width} × {doc.height} px</span>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-pea-bright mb-1">New Width (px)</label>
              <input
                type="number"
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border rounded-md px-3 py-1.5 text-pea-bright text-xs font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-pea-bright mb-1">New Height (px)</label>
              <input
                type="number"
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border rounded-md px-3 py-1.5 text-pea-bright text-xs font-mono focus:outline-none focus:border-indigo-500"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3 bg-pea-darker border-t border-pea-border">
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
            Apply Resize
          </button>
        </div>
      </div>
    </div>
  );
};
