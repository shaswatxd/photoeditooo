import React, { useState, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { PhotoeditoooIcon } from '../brand/PhotoeditoooLogo';
import { clampDimensions, getCanvasLimits, sanitizeFilename } from '../../utils/canvasHelper';
import { X, ArrowLeftRight } from 'lucide-react';

type Category = 'Social' | 'Screen' | 'Print' | 'Phone';
type Background = 'white' | 'black' | 'transparent';

interface Preset {
  name: string;
  width: number;
  height: number;
  category: Category;
  desc?: string;
}

const PRESET_CATEGORIES: Category[] = ['Social', 'Screen', 'Print', 'Phone'];

const PRESETS: Preset[] = [
  { name: 'Instagram square', width: 1080, height: 1080, category: 'Social', desc: '1:1 post' },
  { name: 'Instagram story', width: 1080, height: 1920, category: 'Social', desc: '9:16 story or reel' },
  { name: 'Instagram portrait', width: 1080, height: 1350, category: 'Social', desc: '4:5 feed post' },
  { name: 'YouTube thumbnail', width: 1280, height: 720, category: 'Social', desc: '16:9' },
  { name: 'YouTube banner', width: 2560, height: 1440, category: 'Social', desc: 'Channel art' },
  { name: 'X (Twitter) header', width: 1500, height: 500, category: 'Social', desc: 'Profile banner' },
  { name: 'Facebook page cover', width: 1640, height: 664, category: 'Social', desc: 'Header' },
  { name: 'Facebook event', width: 1920, height: 1080, category: 'Social', desc: '16:9' },
  { name: 'WhatsApp DP', width: 640, height: 640, category: 'Social', desc: '1:1, shown round' },
  { name: 'WhatsApp status', width: 1080, height: 1920, category: 'Social', desc: '9:16' },
  { name: 'Instagram profile photo', width: 320, height: 320, category: 'Social', desc: '1:1, shown round' },
  { name: 'Pinterest pin', width: 1000, height: 1500, category: 'Social', desc: '2:3' },

  { name: 'Full HD', width: 1920, height: 1080, category: 'Screen', desc: '1080p' },
  { name: 'HD', width: 1280, height: 720, category: 'Screen', desc: '720p' },
  { name: '2K QHD', width: 2560, height: 1440, category: 'Screen', desc: '1440p' },
  { name: '4K UHD', width: 3840, height: 2160, category: 'Screen', desc: '2160p' },
  { name: 'Laptop', width: 1366, height: 768, category: 'Screen', desc: 'Common laptop screen' },

  { name: 'A4', width: 2480, height: 3508, category: 'Print', desc: '300 DPI' },
  { name: 'A5 flyer', width: 1748, height: 2480, category: 'Print', desc: '300 DPI' },
  { name: 'US Letter', width: 2550, height: 3300, category: 'Print', desc: '8.5 × 11 in, 300 DPI' },

  { name: 'iPhone 15 or 16 Pro', width: 1179, height: 2556, category: 'Phone', desc: 'Full screen' },
  { name: 'Android FHD+', width: 1080, height: 2400, category: 'Phone', desc: '20:9 screen' },
];

const BACKGROUNDS: [Background, string][] = [
  ['white', 'White'],
  ['black', 'Black'],
  ['transparent', 'Transparent'],
];

const CHECKER =
  'linear-gradient(45deg, #c9ccd3 25%, transparent 25%, transparent 75%, #c9ccd3 75%), linear-gradient(45deg, #c9ccd3 25%, transparent 25%, transparent 75%, #c9ccd3 75%)';

/** Width and height of a box at the given aspect ratio, fitted inside max × max. */
function fitBox(w: number, h: number, max: number) {
  const sw = Math.max(1, w || 1);
  const sh = Math.max(1, h || 1);
  return sw >= sh
    ? { width: max, height: Math.max(4, Math.round((max * sh) / sw)) }
    : { width: Math.max(4, Math.round((max * sw) / sh)), height: max };
}

const fieldClass =
  'w-full h-9 bg-pea-darkest border border-pea-border rounded-xs px-2.5 text-pea-bright text-sm tabular-nums transition-colors hover:border-pea-active focus:outline-hidden focus:border-pea-accent';

export const NewDocumentModal: React.FC = () => {
  const { modalOpen, openModal, initDocument } = useEditorStore();
  const [docName, setDocName] = useState('Untitled');
  const [activeCategory, setActiveCategory] = useState<Category>('Social');
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [bgType, setBgType] = useState<Background>('white');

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
        name: sanitizeFilename(docName, 'Untitled'),
        width: clamped.width,
        height: clamped.height,
        fillWhite: bgType === 'white',
      });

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

    // A new project opens in its own tab and the open ones stay as they are,
    // so there is nothing to confirm.
    createAction();
  };

  const filteredPresets = PRESETS.filter((p) => p.category === activeCategory);
  const preview = fitBox(width, height, 120);
  // Same limits clampDimensions applies on Create, checked here without its warning side effect.
  const limits = getCanvasLimits();
  const tooBig =
    width > limits.maxDimension || height > limits.maxDimension || width * height > limits.maxArea;
  const orientation = width === height ? 'Square' : width > height ? 'Landscape' : 'Portrait';

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) openModal(null);
      }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3 select-none animate-backdrop-enter"
    >
      <form
        role="dialog"
        aria-modal="true"
        aria-labelledby="new-doc-title"
        onSubmit={(e) => {
          e.preventDefault();
          handleCreate();
        }}
        className="animate-modal-enter bg-pea-panel border border-pea-border w-[94vw] max-w-[680px] max-h-[92vh] overflow-hidden shadow-modal text-pea-text text-sm rounded-sm flex flex-col"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-pea-border shrink-0">
          <div className="flex items-center gap-2">
            <PhotoeditoooIcon size={16} />
            <h2 id="new-doc-title" className="m-0 font-semibold text-pea-bright text-base">
              New project
            </h2>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={() => openModal(null)}
            className="w-8 h-8 flex items-center justify-center text-pea-text hover:text-pea-bright rounded-xs hover:bg-pea-hover cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 overflow-y-auto flex flex-col gap-4">
          {/* Presets */}
          <div className="flex flex-col gap-2.5">
            <div role="tablist" aria-label="Preset groups" className="flex flex-wrap gap-1 border-b border-pea-border">
              {PRESET_CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={activeCategory === cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`min-h-9 px-3 -mb-px border-b-2 text-sm font-medium transition-colors duration-150 cursor-pointer ${
                    activeCategory === cat
                      ? 'border-pea-accent text-pea-bright'
                      : 'border-transparent text-pea-muted hover:text-pea-bright'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
            <div key={activeCategory} className="grid grid-cols-2 sm:grid-cols-4 gap-2 animate-panel-in">
              {filteredPresets.map((p) => {
                const isSelected = width === p.width && height === p.height;
                const t = fitBox(p.width, p.height, 26);
                return (
                  <button
                    key={p.name}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => {
                      setWidth(p.width);
                      setHeight(p.height);
                    }}
                    className={`group/p text-left p-2.5 rounded-sm border transition-[background-color,border-color] duration-150 cursor-pointer flex items-center gap-2.5 min-h-[64px] ${
                      isSelected
                        ? 'border-pea-accent bg-pea-accent/20 text-pea-bright'
                        : 'border-pea-border bg-pea-dark hover:bg-pea-hover hover:border-pea-active text-pea-text'
                    }`}
                  >
                    <span aria-hidden="true" className="w-8 h-8 flex-none flex items-center justify-center">
                      <span
                        className={`block box-border rounded-[2px] border-[1.5px] transition-colors ${
                          isSelected ? 'border-pea-accent' : 'border-[#6b7080] group-hover/p:border-pea-accent'
                        }`}
                        style={t}
                      />
                    </span>
                    <span className="flex flex-col min-w-0">
                      <span className="font-medium text-ui-base text-pea-bright leading-snug">{p.name}</span>
                      <span className="text-ui-xs text-pea-muted tabular-nums">
                        {p.width} × {p.height}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Settings and live preview */}
          <div className="flex flex-wrap gap-4 rounded-sm border border-pea-border bg-pea-dark p-4">
            <div className="flex-[1_1_260px] flex flex-col gap-3">
              <label className="flex flex-col gap-1.5 text-pea-text">
                Name
                <input
                  type="text"
                  value={docName}
                  onChange={(e) => setDocName(e.target.value)}
                  onFocus={(e) => e.currentTarget.select()}
                  className={fieldClass}
                />
              </label>

              <div className="flex items-end gap-2">
                <label className="flex-1 flex flex-col gap-1.5 text-pea-text">
                  Width (px)
                  <input
                    type="number"
                    min="1"
                    max="8192"
                    value={width}
                    onChange={(e) => setWidth(Number(e.target.value))}
                    className={fieldClass}
                  />
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setWidth(height);
                    setHeight(width);
                  }}
                  title="Swap width and height"
                  aria-label="Swap width and height"
                  className="w-9 h-9 flex-none flex items-center justify-center bg-pea-panel border border-pea-border hover:bg-pea-hover text-pea-bright rounded-xs cursor-pointer transition-[background-color,transform] active:scale-95"
                >
                  <ArrowLeftRight size={15} />
                </button>
                <label className="flex-1 flex flex-col gap-1.5 text-pea-text">
                  Height (px)
                  <input
                    type="number"
                    min="1"
                    max="8192"
                    value={height}
                    onChange={(e) => setHeight(Number(e.target.value))}
                    className={fieldClass}
                  />
                </label>
              </div>

              <fieldset className="m-0 p-0 border-0 flex flex-col gap-1.5">
                <legend className="mb-1.5 p-0 text-pea-text">Background</legend>
                <div className="flex gap-1.5">
                  {BACKGROUNDS.map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={bgType === id}
                      onClick={() => setBgType(id)}
                      className={`flex-1 h-9 rounded-xs border text-sm font-medium cursor-pointer transition-colors duration-150 ${
                        bgType === id
                          ? 'border-pea-accent bg-pea-accent/35 text-white'
                          : 'border-pea-border bg-pea-panel text-pea-text hover:text-pea-bright hover:bg-pea-hover'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>

            {/* Live preview at the real shape and background */}
            <div
              aria-hidden="true"
              className="order-first sm:order-0 basis-full sm:basis-[160px] sm:flex-none flex flex-row sm:flex-col items-center justify-center gap-4 sm:gap-2.5 rounded-xs border border-pea-border bg-pea-darkest py-3 sm:py-4"
            >
              <span
                className="block box-border border border-[#5b5f6d] transition-[width,height,background-color] duration-300 ease-[cubic-bezier(.16,1,.3,1)]"
                style={{
                  ...preview,
                  backgroundColor: bgType === 'white' ? '#ffffff' : bgType === 'black' ? '#000000' : '#e5e7eb',
                  backgroundImage: bgType === 'transparent' ? CHECKER : undefined,
                  backgroundSize: '10px 10px',
                  backgroundPosition: '0 0, 5px 5px',
                }}
              />
              <span className="text-ui-sm text-pea-muted tabular-nums text-center">
                {width || '?'} × {height || '?'} px
                <br />
                {orientation}
              </span>
            </div>
          </div>

          {tooBig && (
            <p className="m-0 text-ui-sm text-amber-300" role="status">
              That size is too large for this browser. It will be made smaller to fit when you click Create.
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-4 py-3 border-t border-pea-border shrink-0">
          <button
            type="button"
            onClick={() => openModal(null)}
            className="h-9 px-4 text-sm text-pea-bright border border-pea-border bg-pea-dark hover:bg-pea-hover rounded-xs cursor-pointer transition-colors"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="h-9 px-5 text-sm bg-pea-accent text-white font-medium hover:bg-pea-accentHover rounded-xs cursor-pointer transition-colors"
          >
            Create
          </button>
        </div>
      </form>
    </div>
  );
};
