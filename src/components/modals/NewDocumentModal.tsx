import React, { useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { X } from 'lucide-react';

interface Preset {
  name: string;
  width: number;
  height: number;
}

const PRESETS: Preset[] = [
  { name: 'Full HD (1920×1080)', width: 1920, height: 1080 },
  { name: 'Square (1080×1080)', width: 1080, height: 1080 },
  { name: 'Vertical 9:16 (1080×1920)', width: 1080, height: 1920 },
  { name: 'Standard HD (1280×720)', width: 1280, height: 720 },
  { name: '4K UHD (3840×2160)', width: 3840, height: 2160 },
  { name: 'A4 Document (2480×3508)', width: 2480, height: 3508 },
];

export const NewDocumentModal: React.FC = () => {
  const { modalOpen, openModal, initDocument } = useEditorStore();
  const [docName, setDocName] = useState('Untitled-1');
  const [width, setWidth] = useState(1280);
  const [height, setHeight] = useState(720);
  const [bgType, setBgType] = useState<'white' | 'transparent'>('white');

  if (modalOpen !== 'new-doc') return null;

  const handleCreate = () => {
    initDocument({
      name: docName || 'Untitled',
      width: Number(width),
      height: Number(height),
      fillWhite: bgType === 'white',
    });
    openModal(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-2xs">
      <div className="bg-pea-panel border border-pea-border w-[460px] shadow-xl text-pea-text text-xs">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <span className="font-medium text-pea-bright text-xs">New Document</span>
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
            <label className="block text-[11px] text-pea-text mb-1">Background</label>
            <select
              value={bgType}
              onChange={(e) => setBgType(e.target.value as 'white' | 'transparent')}
              className="w-full bg-pea-darkest border border-pea-border px-2 py-1 text-pea-bright text-xs focus:outline-none focus:border-pea-accent"
            >
              <option value="white">White</option>
              <option value="transparent">Transparent</option>
            </select>
          </div>

          {/* Quick Presets */}
          <div>
            <span className="block text-[11px] font-medium text-pea-bright mb-1.5">Presets</span>
            <div className="grid grid-cols-2 gap-1.5 max-h-36 overflow-y-auto">
              {PRESETS.map((p, idx) => {
                const isSelected = width === p.width && height === p.height;
                return (
                  <button
                    key={idx}
                    onClick={() => {
                      setWidth(p.width);
                      setHeight(p.height);
                    }}
                    className={`text-left p-2 border text-xs cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-pea-accent bg-pea-accent/10 text-pea-bright'
                        : 'border-pea-border bg-pea-darker hover:border-pea-hover hover:bg-pea-hover text-pea-text'
                    }`}
                  >
                    <div className="font-medium text-pea-bright truncate">{p.name}</div>
                    <div className="text-[10px] opacity-60 font-mono">{p.width} × {p.height} px</div>
                  </button>
                );
              })}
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
