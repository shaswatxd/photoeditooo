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
  { name: 'Instagram Square (1080×1080)', width: 1080, height: 1080 },
  { name: 'Standard HD (1280×720)', width: 1280, height: 720 },
  { name: '4K UHD (3840×2160)', width: 3840, height: 2160 },
  { name: 'A4 Paper (2480×3508)', width: 2480, height: 3508 },
  { name: 'Twitter Banner (1500×500)', width: 1500, height: 500 },
];

export const NewDocumentModal: React.FC = () => {
  const { modalOpen, openModal, initDocument } = useEditorStore();
  const [docName, setDocName] = useState('New Project');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs">
      <div className="bg-pea-panel border border-pea-border w-[520px] shadow-2xl text-pea-text text-sm">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-pea-darker border-b border-pea-border">
          <span className="font-semibold text-pea-bright text-xs">New Project</span>
          <button
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-1"
          >
            <X size={16} />
          </button>
        </div>

        {/* Content */}
        <div className="p-4 space-y-4">
          <div>
            <label className="block text-xs text-pea-text mb-1">Project Name</label>
            <input
              type="text"
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              className="w-full bg-pea-darkest border border-pea-border px-3 py-1.5 text-pea-bright text-xs focus:outline-none focus:border-pea-accent"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-pea-text mb-1">Width (px)</label>
              <input
                type="number"
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border px-3 py-1.5 text-pea-bright text-xs focus:outline-none focus:border-pea-accent"
              />
            </div>
            <div>
              <label className="block text-xs text-pea-text mb-1">Height (px)</label>
              <input
                type="number"
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border px-3 py-1.5 text-pea-bright text-xs focus:outline-none focus:border-pea-accent"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs text-pea-text mb-1">Background</label>
            <select
              value={bgType}
              onChange={(e) => setBgType(e.target.value as 'white' | 'transparent')}
              className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1.5 text-pea-bright text-xs focus:outline-none focus:border-pea-accent"
            >
              <option value="white">White</option>
              <option value="transparent">Transparent</option>
            </select>
          </div>

          {/* Quick Presets */}
          <div>
            <span className="block text-xs font-semibold text-pea-bright mb-2">Templates & Presets</span>
            <div className="grid grid-cols-2 gap-2 max-h-36 overflow-y-auto">
              {PRESETS.map((p, idx) => (
                <button
                  key={idx}
                  onClick={() => {
                    setWidth(p.width);
                    setHeight(p.height);
                  }}
                  className={`text-left p-2 border border-pea-border rounded-xs hover:border-pea-accent hover:bg-pea-hover text-xs transition-colors ${
                    width === p.width && height === p.height ? 'border-pea-accent bg-pea-active/50' : 'bg-pea-darker'
                  }`}
                >
                  <div className="font-medium text-pea-bright truncate">{p.name}</div>
                  <div className="text-[11px] text-pea-text/70">{p.width} × {p.height} px</div>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-3 bg-pea-darker border-t border-pea-border">
          <button
            onClick={() => openModal(null)}
            className="px-4 py-1.5 text-xs text-pea-text hover:bg-pea-hover rounded-xs transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            className="px-5 py-1.5 text-xs bg-pea-accent text-white font-medium hover:bg-pea-accentHover rounded-xs transition-colors"
          >
            Create
          </button>
        </div>
      </div>
    </div>
  );
};
