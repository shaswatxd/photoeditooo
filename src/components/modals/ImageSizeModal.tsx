import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { clampDimensions } from '../../utils/canvasHelper';
import { X, Link2, Unlink } from 'lucide-react';

export const ImageSizeModal: React.FC = () => {
  const { modalOpen, openModal, document: doc, resampleDocument } = useEditorStore();
  const [unit, setUnit] = useState<'px' | '%'>('px');
  const [width, setWidth] = useState<number>(doc.width);
  const [height, setHeight] = useState<number>(doc.height);
  const [constrainAspect, setConstrainAspect] = useState<boolean>(true);
  const [resampleMethod, setResampleMethod] = useState<'bilinear' | 'nearest'>('bilinear');

  useEffect(() => {
    if (modalOpen !== 'image-size') return;
    setWidth(doc.width);
    setHeight(doc.height);
    setUnit('px');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, doc.width, doc.height, openModal]);

  if (modalOpen !== 'image-size') return null;

  const currentRatio = doc.width / (doc.height || 1);

  const handleWidthChange = (val: number) => {
    setWidth(val);
    if (constrainAspect) {
      if (unit === 'px') {
        setHeight(Math.max(1, Math.round(val / currentRatio)));
      } else {
        setHeight(val);
      }
    }
  };

  const handleHeightChange = (val: number) => {
    setHeight(val);
    if (constrainAspect) {
      if (unit === 'px') {
        setWidth(Math.max(1, Math.round(val * currentRatio)));
      } else {
        setWidth(val);
      }
    }
  };

  const handleApply = () => {
    let targetW = width;
    let targetH = height;

    if (unit === '%') {
      targetW = Math.round((doc.width * width) / 100);
      targetH = Math.round((doc.height * height) / 100);
    }

    const { width: nw, height: nh } = clampDimensions(targetW, targetH);
    resampleDocument(nw, nh, resampleMethod);
    openModal(null);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) openModal(null);
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3"
    >
      <div className="bg-pea-panel border border-pea-border w-[92vw] max-w-[380px] max-h-[90vh] overflow-y-auto shadow-2xl text-pea-text text-xs rounded-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-pea-darker border-b border-pea-border">
          <span className="font-semibold text-pea-bright text-xs">Image Size</span>
          <button
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-0.5 cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          <div className="text-[11px] text-pea-text/75 bg-pea-darkest px-3 py-2 border border-pea-border flex items-center justify-between">
            <span>Original Dimensions:</span>
            <span className="font-mono text-pea-bright font-semibold">
              {doc.width} × {doc.height} px
            </span>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[11px] font-medium text-pea-bright">Units:</span>
              <div className="flex rounded border border-pea-border overflow-hidden">
                <button
                  type="button"
                  onClick={() => {
                    if (unit !== 'px') {
                      setWidth(doc.width);
                      setHeight(doc.height);
                      setUnit('px');
                    }
                  }}
                  className={`px-3 py-0.5 text-[11px] cursor-pointer ${
                    unit === 'px' ? 'bg-pea-accent text-white font-medium' : 'bg-pea-darkest text-pea-text'
                  }`}
                >
                  Pixels
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (unit !== '%') {
                      setWidth(100);
                      setHeight(100);
                      setUnit('%');
                    }
                  }}
                  className={`px-3 py-0.5 text-[11px] cursor-pointer ${
                    unit === '%' ? 'bg-pea-accent text-white font-medium' : 'bg-pea-darkest text-pea-text'
                  }`}
                >
                  Percent (%)
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 space-y-2">
                <div>
                  <label className="block text-[11px] text-pea-text mb-1">Width</label>
                  <input
                    type="number"
                    min={1}
                    value={width}
                    onChange={(e) => handleWidthChange(Number(e.target.value))}
                    className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright font-mono text-xs focus:outline-none focus:border-pea-accent"
                  />
                </div>
                <div>
                  <label className="block text-[11px] text-pea-text mb-1">Height</label>
                  <input
                    type="number"
                    min={1}
                    value={height}
                    onChange={(e) => handleHeightChange(Number(e.target.value))}
                    className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright font-mono text-xs focus:outline-none focus:border-pea-accent"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => setConstrainAspect(!constrainAspect)}
                title={constrainAspect ? 'Aspect ratio linked' : 'Aspect ratio unlinked'}
                className={`p-2 rounded border border-pea-border self-center cursor-pointer transition-colors ${
                  constrainAspect ? 'bg-pea-accent/20 text-pea-accent border-pea-accent/40' : 'bg-pea-darkest text-pea-text/50'
                }`}
              >
                {constrainAspect ? <Link2 size={16} /> : <Unlink size={16} />}
              </button>
            </div>

            <div>
              <label className="block text-[11px] text-pea-text mb-1">Resample Quality</label>
              <select
                value={resampleMethod}
                onChange={(e) => setResampleMethod(e.target.value as 'bilinear' | 'nearest')}
                className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright text-xs focus:outline-none focus:border-pea-accent cursor-pointer"
              >
                <option value="bilinear">Bilinear (High Quality / Smooth)</option>
                <option value="nearest">Nearest Neighbor (Pixel Art / Hard Edges)</option>
              </select>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-3.5 py-2.5 bg-pea-darker border-t border-pea-border">
          <button
            onClick={() => openModal(null)}
            className="px-3.5 py-1 text-xs text-pea-text hover:bg-pea-hover cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            className="px-4 py-1 text-xs bg-pea-accent text-white font-medium hover:bg-pea-accentHover cursor-pointer shadow-sm"
          >
            OK
          </button>
        </div>
      </div>
    </div>
  );
};
