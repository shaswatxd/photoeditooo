import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';
import { clampDimensions, sanitizeFilename } from '../../utils/canvasHelper';
import { X, ArrowLeftRight } from 'lucide-react';

interface Preset {
  name: string;
  width: number;
  height: number;
  category: 'Social' | 'Screen' | 'Print' | 'Mobile';
  desc?: string;
}

const PRESET_CATEGORIES: Array<'Social' | 'Screen' | 'Print' | 'Mobile'> = [
  'Social',
  'Screen',
  'Print',
  'Mobile',
];

const PRESETS: Preset[] = [
  // Social
  { name: 'Instagram Square', width: 1080, height: 1080, category: 'Social', desc: '1:1 Post' },
  { name: 'Instagram Story', width: 1080, height: 1920, category: 'Social', desc: '9:16 Reel' },
  { name: 'Instagram Portrait', width: 1080, height: 1350, category: 'Social', desc: '4:5 Feed' },
  { name: 'YouTube Thumbnail', width: 1280, height: 720, category: 'Social', desc: '16:9 Cover' },
  { name: 'YouTube Banner', width: 2560, height: 1440, category: 'Social', desc: 'Channel Art' },
  { name: 'Twitter Header', width: 1500, height: 500, category: 'Social', desc: 'Profile Banner' },
  { name: 'FB Page Cover', width: 1640, height: 664, category: 'Social', desc: 'Header' },
  { name: 'FB Event Image', width: 1920, height: 1080, category: 'Social', desc: '16:9 Event' },

  // Screen
  { name: 'Full HD 1080p', width: 1920, height: 1080, category: 'Screen', desc: '16:9 Display' },
  { name: 'Standard HD 720p', width: 1280, height: 720, category: 'Screen', desc: 'Default HD' },
  { name: '2K Quad HD', width: 2560, height: 1440, category: 'Screen', desc: 'QHD Monitor' },
  { name: '4K Ultra HD', width: 3840, height: 2160, category: 'Screen', desc: 'UHD Display' },
  { name: 'Web Common', width: 1366, height: 768, category: 'Screen', desc: 'Laptop Screen' },

  // Print
  { name: 'A4 Document', width: 2480, height: 3508, category: 'Print', desc: '300 DPI Sheet' },
  { name: 'A5 Flyer', width: 1748, height: 2480, category: 'Print', desc: '300 DPI Print' },
  { name: 'US Letter', width: 2550, height: 3300, category: 'Print', desc: '8.5 × 11 in' },

  // Mobile
  { name: 'iPhone 15 / 16 Pro', width: 1179, height: 2556, category: 'Mobile', desc: 'Retina Display' },
  { name: 'Android FHD+', width: 1080, height: 2400, category: 'Mobile', desc: '20:9 Display' },
];

export const NewDocumentModal: React.FC = () => {
  const { modalOpen, openModal, initDocument } = useEditorStore();
  const [docName, setDocName] = useState('New Project');
  const [activeCategory, setActiveCategory] = useState<'Social' | 'Screen' | 'Print' | 'Mobile'>('Social');
  const [width, setWidth] = useState(1280);
  const [height, setHeight] = useState(720);
  const [dpi, setDpi] = useState(72);
  const [bgType, setBgType] = useState<'white' | 'black' | 'transparent'>('white');

  useEffect(() => {
    if (modalOpen !== 'new-doc') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, openModal]);

  if (modalOpen !== 'new-doc') return null;

  const handleSwapDimensions = () => {
    setWidth(height);
    setHeight(width);
  };

  const handleCreate = () => {
    const clamped = clampDimensions(Number(width), Number(height));
    const createAction = () => {
      initDocument({
        name: sanitizeFilename(docName, 'New Project'),
        width: clamped.width,
        height: clamped.height,
        fillWhite: bgType === 'white',
      });

      // If black background chosen, fill background layer with black
      if (bgType === 'black') {
        const state = useEditorStore.getState();
        const bgLayer = state.layers[0];
        if (bgLayer) {
          bgLayer.ctx.fillStyle = '#000000';
          bgLayer.ctx.fillRect(0, 0, clamped.width, clamped.height);
          useEditorStore.setState({ layers: [...state.layers] });
        }
      }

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

  const filteredPresets = PRESETS.filter((p) => p.category === activeCategory);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) openModal(null);
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3 select-none"
    >
      <div className="bg-pea-panel border border-pea-border w-[94vw] max-w-[620px] max-h-[92vh] overflow-hidden shadow-2xl text-pea-text text-xs rounded-xs flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2.5 bg-pea-darker border-b border-pea-border shrink-0">
          <div className="flex items-center space-x-2">
            <PhotoeditoooIcon size={15} />
            <span className="font-semibold text-pea-bright text-xs tracking-wide">New Project</span>
          </div>
          <button
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-0.5 cursor-pointer rounded hover:bg-pea-hover transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-4 overflow-y-auto space-y-4">
          {/* Category Tabs (Photopea Style) */}
          <div className="flex items-center space-x-1 border-b border-pea-border pb-1">
            {PRESET_CATEGORIES.map((cat) => (
              <button
                key={cat}
                onClick={() => setActiveCategory(cat)}
                className={`px-3 py-1 rounded text-xs font-medium transition-colors cursor-pointer ${
                  activeCategory === cat
                    ? 'bg-pea-accent text-white shadow-xs'
                    : 'text-pea-text hover:text-pea-bright hover:bg-pea-hover'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Presets Grid */}
          <div>
            <div className="text-[11px] text-pea-text/70 mb-2 font-medium uppercase tracking-wider">
              {activeCategory} Templates & Presets
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {filteredPresets.map((p) => {
                const isSelected = width === p.width && height === p.height;
                return (
                  <button
                    key={p.name}
                    onClick={() => {
                      setWidth(p.width);
                      setHeight(p.height);
                    }}
                    className={`text-left p-2 rounded-xs border transition-all cursor-pointer flex flex-col justify-between h-18 ${
                      isSelected
                        ? 'border-pea-accent bg-pea-accent/15 text-pea-bright shadow-xs ring-1 ring-pea-accent'
                        : 'border-pea-border/70 bg-pea-darker/60 hover:bg-pea-hover hover:border-pea-border text-pea-text'
                    }`}
                  >
                    <div className="font-medium text-[11px] leading-tight line-clamp-2">{p.name}</div>
                    <div className="text-[10px] text-pea-text/70 font-mono mt-1 flex items-center justify-between">
                      <span>{p.width}×{p.height}</span>
                      {p.desc && <span className="text-[9px] text-pea-text/50">{p.desc}</span>}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Dimension & Settings Grid */}
          <div className="bg-pea-darker/70 border border-pea-border/80 p-3.5 rounded-xs space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Document Name */}
              <div className="sm:col-span-3">
                <label className="block text-[11px] text-pea-text mb-1">Project Name</label>
                <input
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  className="w-full bg-pea-darkest border border-pea-border px-2.5 py-1 text-pea-bright text-xs focus:outline-none focus:border-pea-accent"
                />
              </div>

              {/* Width */}
              <div>
                <label className="block text-[11px] text-pea-text mb-1">Width (px)</label>
                <input
                  type="number"
                  min="1"
                  max="8192"
                  value={width}
                  onChange={(e) => setWidth(Number(e.target.value))}
                  className="w-full bg-pea-darkest border border-pea-border px-2 py-1 text-pea-bright font-mono text-xs focus:outline-none focus:border-pea-accent text-right"
                />
              </div>

              {/* Swap Button & Height */}
              <div className="flex items-end space-x-1.5">
                <button
                  type="button"
                  onClick={handleSwapDimensions}
                  title="Swap Width and Height (Orientation)"
                  className="p-1.5 bg-pea-panel border border-pea-border hover:bg-pea-hover text-pea-bright rounded-xs cursor-pointer transition-colors mb-0.5"
                >
                  <ArrowLeftRight size={13} />
                </button>
                <div className="flex-1">
                  <label className="block text-[11px] text-pea-text mb-1">Height (px)</label>
                  <input
                    type="number"
                    min="1"
                    max="8192"
                    value={height}
                    onChange={(e) => setHeight(Number(e.target.value))}
                    className="w-full bg-pea-darkest border border-pea-border px-2 py-1 text-pea-bright font-mono text-xs focus:outline-none focus:border-pea-accent text-right"
                  />
                </div>
              </div>

              {/* DPI */}
              <div>
                <label className="block text-[11px] text-pea-text mb-1">Resolution (DPI)</label>
                <input
                  type="number"
                  min="30"
                  max="600"
                  value={dpi}
                  onChange={(e) => setDpi(Number(e.target.value))}
                  className="w-full bg-pea-darkest border border-pea-border px-2 py-1 text-pea-bright font-mono text-xs focus:outline-none focus:border-pea-accent text-right"
                />
              </div>
            </div>

            {/* Background Selector */}
            <div className="pt-2 border-t border-pea-border/60 flex items-center justify-between">
              <span className="text-[11px] text-pea-text font-medium">Background:</span>
              <div className="flex items-center space-x-3">
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="bgType"
                    checked={bgType === 'white'}
                    onChange={() => setBgType('white')}
                    className="accent-pea-accent cursor-pointer"
                  />
                  <span>White</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="bgType"
                    checked={bgType === 'black'}
                    onChange={() => setBgType('black')}
                    className="accent-pea-accent cursor-pointer"
                  />
                  <span>Black</span>
                </label>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="radio"
                    name="bgType"
                    checked={bgType === 'transparent'}
                    onChange={() => setBgType('transparent')}
                    className="accent-pea-accent cursor-pointer"
                  />
                  <span>Transparent</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-2.5 bg-pea-darker border-t border-pea-border shrink-0">
          <button
            onClick={() => openModal(null)}
            className="px-3.5 py-1 text-xs text-pea-text hover:bg-pea-hover rounded cursor-pointer transition-colors"
          >
            Cancel
          </button>
          <button
            onClick={handleCreate}
            className="px-5 py-1 text-xs bg-pea-accent text-white font-medium hover:bg-pea-accentHover rounded cursor-pointer shadow-sm transition-colors"
          >
            Create
          </button>
        </div>
      </div>
    </div>
  );
};
