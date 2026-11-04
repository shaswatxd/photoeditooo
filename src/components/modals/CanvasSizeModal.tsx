import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { clampDimensions } from '../../utils/canvasHelper';
import { X } from 'lucide-react';

export const CanvasSizeModal: React.FC = () => {
  const { modalOpen, openModal, document: doc, layers, pushHistory } = useEditorStore();
  const [width, setWidth] = useState(doc.width);
  const [height, setHeight] = useState(doc.height);

  useEffect(() => {
    if (modalOpen !== 'canvas-size') return;
    setWidth(doc.width);
    setHeight(doc.height);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, doc.width, doc.height, openModal]);

  if (modalOpen !== 'canvas-size') return null;

  const handleApply = () => {
    const { width: nw, height: nh } = clampDimensions(Number(width), Number(height));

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
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) openModal(null);
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3"
    >
      <div className="bg-pea-panel border border-pea-border w-[92vw] max-w-[360px] max-h-[90vh] overflow-y-auto shadow-xl text-pea-text text-xs rounded-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <span className="font-medium text-pea-bright text-xs">Canvas Size</span>
          <button
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-0.5 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-3">
          <div className="text-[11px] text-pea-text/75 bg-pea-darkest px-2.5 py-1.5 border border-pea-border">
            Current size: <span className="font-mono text-pea-bright">{doc.width} × {doc.height} px</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-pea-text mb-1">New Width (px)</label>
              <input
                type="number"
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright font-mono text-xs focus:outline-none focus:border-pea-accent"
              />
            </div>
            <div>
              <label className="block text-[11px] text-pea-text mb-1">New Height (px)</label>
              <input
                type="number"
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright font-mono text-xs focus:outline-none focus:border-pea-accent"
              />
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-3.5 py-2.5 bg-pea-darker border-t border-pea-border">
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
