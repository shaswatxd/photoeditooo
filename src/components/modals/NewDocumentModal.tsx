import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';
import { clampDimensions, sanitizeFilename } from '../../utils/canvasHelper';
import { X } from 'lucide-react';

interface Preset {
  name: string;
  width: number;
  height: number;
  category: string;
}

const PRESETS: Preset[] = [
  { name: 'HD Canvas', width: 1920, height: 1080, category: 'Screen' },
  { name: 'Standard HD', width: 1280, height: 720, category: 'Screen' },
  { name: 'Cinema 4K', width: 3840, height: 2160, category: 'Screen' },
  { name: 'Square Art', width: 1080, height: 1080, category: 'Social' },
  { name: 'Portrait Post', width: 1080, height: 1350, category: 'Social' },
  { name: 'Banner Wide', width: 1200, height: 630, category: 'Social' },
];

export const NewDocumentModal: React.FC = () => {
  const { modalOpen, openModal, initDocument } = useEditorStore();
  const [docName, setDocName] = useState('photoeditooo-canvas');
  const [width, setWidth] = useState(1280);
  const [height, setHeight] = useState(720);
  const [bgType, setBgType] = useState<'white' | 'transparent'>('white');

  useEffect(() => {
    if (modalOpen !== 'new-doc') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, openModal]);

  if (modalOpen !== 'new-doc') return null;

  const handleCreate = () => {
    const clamped = clampDimensions(Number(width), Number(height));
    const createAction = () => {
      initDocument({
        name: sanitizeFilename(docName, 'photoeditooo-canvas'),
        width: clamped.width,
        height: clamped.height,
        fillWhite: bgType === 'white',
      });
      openModal(null);
    };

    const store = useEditorStore.getState();
    if (store.hasDocument && store.isDirty) {
      store.requestDiscardConfirmation(
        createAction,
        `Document "${store.document.name}" has unsaved changes. Creating a new document will discard your edits.`,
        'New Document'
      );
    } else {
      createAction();
    }
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) openModal(null);
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3"
    >
      <div className="bg-pea-panel border border-pea-border w-[92vw] max-w-[460px] max-h-[90vh] overflow-y-auto shadow-xl text-pea-text text-xs rounded-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2">
            <PhotoeditoooIcon size={14} />
            <span className="font-medium text-pea-bright text-xs">New Document</span>
          </div>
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
            <label className="block text-[11px] text-pea-text mb-1">Name</label>
            <input
              type="text"
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright text-xs focus:outline-none focus:border-pea-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] text-pea-text mb-1">Width (px)</label>
              <input
                type="number"
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright font-mono text-xs focus:outline-none focus:border-pea-accent"
              />
            </div>
            <div>
              <label className="block text-[11px] text-pea-text mb-1">Height (px)</label>
              <input
                type="number"
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright font-mono text-xs focus:outline-none focus:border-pea-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-pea-text mb-1.5">Presets</label>
            <div className="grid grid-cols-2 gap-1.5">
              {PRESETS.map((p) => (
                <button
                  key={p.name}
                  onClick={() => {
                    setWidth(p.width);
                    setHeight(p.height);
                  }}
                  className={`text-left p-2 border transition-colors cursor-pointer ${
                    width === p.width && height === p.height
                      ? 'border-pea-accent bg-pea-hover text-pea-bright'
                      : 'border-pea-border/60 bg-pea-darker/60 hover:bg-pea-hover text-pea-text'
                  }`}
                >
                  <div className="font-medium text-xs">{p.name}</div>
                  <div className="text-[10px] text-pea-text/60 font-mono mt-0.5">
                    {p.width} × {p.height}
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-pea-text mb-1.5">Background</label>
            <div className="flex gap-2">
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="bgType"
                  checked={bgType === 'white'}
                  onChange={() => setBgType('white')}
                  className="accent-pea-accent"
                />
                <span>White</span>
              </label>
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <input
                  type="radio"
                  name="bgType"
                  checked={bgType === 'transparent'}
                  onChange={() => setBgType('transparent')}
                  className="accent-pea-accent"
                />
                <span>Transparent</span>
              </label>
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
            onClick={handleCreate}
            className="px-4 py-1 text-xs bg-pea-accent text-white font-medium hover:bg-pea-accentHover cursor-pointer"
          >
            Create
          </button>
        </div>
      </div>
    </div>
  );
};
