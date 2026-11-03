import React, { useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { X, Sparkles } from 'lucide-react';

interface Preset {
  name: string;
  category: string;
  width: number;
  height: number;
}

const PRESETS: Preset[] = [
  { name: 'Instagram Square', category: 'Social', width: 1080, height: 1080 },
  { name: 'Story / Reel / TikTok', category: 'Social', width: 1080, height: 1920 },
  { name: 'YouTube Thumbnail', category: 'Video', width: 1280, height: 720 },
  { name: 'Full HD Wallpaper', category: 'Display', width: 1920, height: 1080 },
  { name: '4K Ultra HD', category: 'Display', width: 3840, height: 2160 },
  { name: 'Twitter / X Banner', category: 'Social', width: 1500, height: 500 },
  { name: 'A4 Print Document', category: 'Print', width: 2480, height: 3508 },
];

export const NewDocumentModal: React.FC = () => {
  const { modalOpen, openModal, initDocument } = useEditorStore();
  const [docName, setDocName] = useState('photoeditooo-canvas');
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs">
      <div className="bg-pea-panel border border-pea-border w-[540px] shadow-2xl rounded-lg text-pea-text text-sm overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2">
            <div className="w-5 h-5 rounded-md bg-gradient-to-tr from-indigo-500 to-pink-500 flex items-center justify-center text-white">
              <Sparkles size={11} />
            </div>
            <span className="font-semibold text-pea-bright text-xs">Create New Document</span>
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
            <label className="block text-xs font-medium text-pea-bright mb-1">Project Name</label>
            <input
              type="text"
              value={docName}
              onChange={(e) => setDocName(e.target.value)}
              className="w-full bg-pea-darkest border border-pea-border rounded-md px-3 py-1.5 text-pea-bright text-xs focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-pea-bright mb-1">Width (px)</label>
              <input
                type="number"
                value={width}
                onChange={(e) => setWidth(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border rounded-md px-3 py-1.5 text-pea-bright text-xs font-mono focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-pea-bright mb-1">Height (px)</label>
              <input
                type="number"
                value={height}
                onChange={(e) => setHeight(Number(e.target.value))}
                className="w-full bg-pea-darkest border border-pea-border rounded-md px-3 py-1.5 text-pea-bright text-xs font-mono focus:outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-pea-bright mb-1">Background Color</label>
            <select
              value={bgType}
              onChange={(e) => setBgType(e.target.value as 'white' | 'transparent')}
              className="w-full bg-pea-darkest border border-pea-border rounded-md px-3 py-1.5 text-pea-bright text-xs focus:outline-none focus:border-indigo-500"
            >
              <option value="white">Solid White (#ffffff)</option>
              <option value="transparent">Transparent Canvas</option>
            </select>
          </div>

          {/* Quick Presets */}
          <div>
            <span className="block text-xs font-semibold text-pea-bright mb-2">Popular Studio Presets</span>
            <div className="grid grid-cols-2 gap-2 max-h-40 overflow-y-auto pr-1">
              {PRESETS.map((p, idx) => {
                const isSelected = width === p.width && height === p.height;
                return (
                  <button
                    key={idx}
                    onClick={() => {
                      setWidth(p.width);
                      setHeight(p.height);
                    }}
                    className={`text-left p-2.5 border rounded-md text-xs transition-all cursor-pointer ${
                      isSelected
                        ? 'border-indigo-500/70 bg-indigo-500/10 text-pea-bright shadow-brand'
                        : 'border-pea-border bg-pea-darker/70 hover:border-pea-hover hover:bg-pea-hover text-pea-text'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-medium text-pea-bright truncate">{p.name}</span>
                      <span className="text-[10px] text-indigo-400 font-mono">{p.category}</span>
                    </div>
                    <div className="text-[11px] opacity-60 font-mono mt-0.5">{p.width} × {p.height} px</div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-5 py-3 bg-pea-darker border-t border-pea-border">
          <button
            onClick={() => openModal(null)}
            className="px-4 py-1.5 text-xs text-pea-text hover:bg-pea-hover rounded-md transition-colors cursor-pointer"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            className="px-5 py-1.5 text-xs bg-indigo-600 text-white font-medium hover:bg-indigo-500 rounded-md shadow-brand transition-colors cursor-pointer"
          >
            Create Canvas
          </button>
        </div>
      </div>
    </div>
  );
};
