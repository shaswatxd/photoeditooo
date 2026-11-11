import React, { useState, useMemo } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  X,
  Search,
  Shapes,
  Plus,
  FolderOpen,
  RotateCw,
  Code2,
  Sliders,
} from 'lucide-react';
import {
  CREATOR_ELEMENTS,
  ELEMENT_CATEGORIES,
  ElementCategory,
  CreatorElement,
  shuffleElements,
} from '../../data/creatorElements';
import { Layer } from '../../core/Layer';
import { notify } from '../common/ToastContainer';

interface PlacementOptions {
  scalePercent: number;
  opacityPercent: number;
  tintEnabled: boolean;
  tintColor: string;
  addDropShadow: boolean;
}

/**
 * Optionally applies a color tint override to an SVG string.
 */
function applySvgTint(svg: string, tintEnabled: boolean, tintColor: string): string {
  if (!tintEnabled) return svg;
  // Inject a root color override filter or replace primary non-none fills/strokes
  return svg
    .replace(/stroke="#[0-9a-fA-F]{3,6}"/g, `stroke="${tintColor}"`)
    .replace(/stop-color="#[0-9a-fA-F]{3,6}"/g, `stop-color="${tintColor}"`);
}

/**
 * Converts an SVG string into a Layer sized for the canvas.
 */
async function svgElementToLayer(
  element: CreatorElement,
  targetWidth: number,
  targetHeight: number,
  options: PlacementOptions
): Promise<Layer> {
  return new Promise((resolve, reject) => {
    const ratioFactor = Math.max(0.15, Math.min(0.95, options.scalePercent / 100));
    const maxDimension = Math.min(targetWidth, targetHeight) * ratioFactor;
    const aspectRatio = (element.width || 200) / (element.height || 200);
    let renderW = Math.round(maxDimension);
    let renderH = Math.round(maxDimension / aspectRatio);

    if (renderH > maxDimension) {
      renderH = Math.round(maxDimension);
      renderW = Math.round(maxDimension * aspectRatio);
    }

    renderW = Math.max(64, renderW);
    renderH = Math.max(64, renderH);

    const processedSvg = applySvgTint(element.svg, options.tintEnabled, options.tintColor);
    const blob = new Blob([processedSvg], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const img = new Image();

    img.onload = () => {
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = renderW;
      canvas.height = renderH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas context not available'));
        return;
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, renderW, renderH);

      const layer = new Layer({
        name: element.title,
        width: renderW,
        height: renderH,
        x: Math.round((targetWidth - renderW) / 2),
        y: Math.round((targetHeight - renderH) / 2),
        opacity: Math.max(0.1, Math.min(1, options.opacityPercent / 100)),
        type: 'raster',
      });

      if (options.addDropShadow) {
        layer.styles.dropShadow = {
          enabled: true,
          color: '#000000',
          opacity: 0.55,
          blur: 14,
          offsetX: 0,
          offsetY: 6,
        };
      }

      layer.ctx.drawImage(canvas, 0, 0);
      resolve(layer);
    };

    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to parse vector SVG'));
    };

    img.src = url;
  });
}

export const ElementsModal: React.FC = () => {
  const { modalOpen, openModal, hasDocument, document: doc, addLayer, openDocumentSafe, setActiveTool } =
    useEditorStore();

  const [activeTab, setActiveTab] = useState<'library' | 'custom-svg'>('library');
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ElementCategory>('All');
  const [isInserting, setIsInserting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);

  // Placement customization controls
  const [scalePercent, setScalePercent] = useState(45);
  const [opacityPercent, setOpacityPercent] = useState(100);
  const [tintEnabled, setTintEnabled] = useState(false);
  const [tintColor, setTintColor] = useState('#38bdf8');
  const [addDropShadow, setAddDropShadow] = useState(false);

  // Custom SVG paste tab
  const [customSvgTitle, setCustomSvgTitle] = useState('Custom Vector Graphic');
  const [customSvgCode, setCustomSvgCode] = useState(
    `<svg viewBox="0 0 160 160" xmlns="http://www.w3.org/2000/svg">\n  <circle cx="80" cy="80" r="64" fill="#0f172a" stroke="#38bdf8" stroke-width="5"/>\n  <polygon points="80,28 96,62 134,66 105,92 113,128 80,110 47,128 55,92 26,66 64,62" fill="#38bdf8"/>\n</svg>`
  );

  const isOpen = modalOpen === 'elements';

  const placementOptions: PlacementOptions = {
    scalePercent,
    opacityPercent,
    tintEnabled,
    tintColor,
    addDropShadow,
  };

  const filteredElements = useMemo(() => {
    const base = CREATOR_ELEMENTS.filter((el) => {
      const matchCat = selectedCategory === 'All' || el.category === selectedCategory;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        el.title.toLowerCase().includes(q) ||
        el.category.toLowerCase().includes(q) ||
        el.tags.some((t) => t.toLowerCase().includes(q));
      return matchCat && matchSearch;
    });

    return shuffleElements(base, refreshCount);
  }, [search, selectedCategory, refreshCount]);

  if (!isOpen) return null;

  const handleRefreshStickers = () => {
    setIsRefreshing(true);
    setRefreshCount((c) => c + 1);
    setTimeout(() => {
      setIsRefreshing(false);
      notify('Shuffled vector stickers & badges', 'info', 2000);
    }, 250);
  };

  const handleInsertAsLayer = async (element: CreatorElement) => {
    setIsInserting(true);
    try {
      if (!hasDocument || !doc) {
        await handleOpenAsProject(element);
        return;
      }

      const layer = await svgElementToLayer(element, doc.width, doc.height, placementOptions);
      addLayer(layer);
      setActiveTool('move');
      notify(`Added "${element.title}" as layer`, 'success', 2500);
      openModal(null);
    } catch (err: any) {
      notify(`Could not add element: ${err?.message || 'Error'}`, 'error', 3000);
    } finally {
      setIsInserting(false);
    }
  };

  const handleOpenAsProject = async (element: CreatorElement) => {
    setIsInserting(true);
    try {
      const canvasW = 1280;
      const canvasH = Math.round(canvasW / ((element.width || 200) / (element.height || 200)));
      const layer = await svgElementToLayer(element, canvasW, canvasH, placementOptions);

      openDocumentSafe({
        name: element.title,
        width: canvasW,
        height: canvasH,
        layers: [layer],
        activeLayerId: layer.id,
      });

      setActiveTool('move');
      notify(`Opened "${element.title}" as new project`, 'success', 2500);
      openModal(null);
    } catch (err: any) {
      notify(`Could not create project: ${err?.message || 'Error'}`, 'error', 3000);
    } finally {
      setIsInserting(false);
    }
  };

  const handleInsertCustomSvg = async () => {
    const trimmed = customSvgCode.trim();
    if (!trimmed.includes('<svg') || !trimmed.includes('</svg>')) {
      notify('Please enter valid <svg>...</svg> markup', 'warn', 3000);
      return;
    }
    const customEl: CreatorElement = {
      id: `custom-svg-${Date.now()}`,
      title: customSvgTitle.trim() || 'Custom SVG',
      category: 'Geometric & Shapes',
      tags: ['custom', 'svg'],
      width: 240,
      height: 240,
      svg: trimmed,
    };
    await handleInsertAsLayer(customEl);
  };

  return (
    <div
      className="fixed inset-0 bg-black/70 backdrop-blur-[2px] z-50 flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150 select-none"
      onClick={() => openModal(null)}
    >
      <div
        className="bg-pea-panel border border-pea-border rounded-xs shadow-2xl w-full max-w-5xl max-h-[92dvh] text-pea-text overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 py-3 bg-pea-darker border-b border-pea-border flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 rounded-xs bg-pea-darkest border border-pea-border text-sky-400">
              <Shapes size={16} />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-sm font-bold text-pea-bright">
                  Vector Stickers, Studio Badges &amp; UI Assets
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded-xs bg-pea-darkest text-sky-400 border border-pea-border font-mono">
                  {CREATOR_ELEMENTS.length} Vector Assets
                </span>
              </div>
              <p className="text-[11px] text-pea-muted">
                Resolution-independent SVG badges, seals, UI components, callouts &amp; frames
              </p>
            </div>
          </div>

          <div className="flex items-center space-x-2">
            {/* Library vs Custom SVG Tabs */}
            <div className="flex items-center bg-pea-darkest border border-pea-border rounded-xs p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setActiveTab('library')}
                className={`flex items-center space-x-1 px-2.5 py-1 rounded-2xs transition-colors cursor-pointer ${
                  activeTab === 'library'
                    ? 'bg-pea-accent text-white font-medium'
                    : 'text-pea-text hover:text-pea-bright'
                }`}
              >
                <Shapes size={12} />
                <span>Asset Library</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('custom-svg')}
                className={`flex items-center space-x-1 px-2.5 py-1 rounded-2xs transition-colors cursor-pointer ${
                  activeTab === 'custom-svg'
                    ? 'bg-pea-accent text-white font-medium'
                    : 'text-pea-text hover:text-pea-bright'
                }`}
              >
                <Code2 size={12} />
                <span>Paste Custom SVG</span>
              </button>
            </div>

            <button
              onClick={() => openModal(null)}
              className="p-1.5 hover:bg-pea-hover text-pea-text hover:text-pea-bright rounded-xs transition-colors cursor-pointer"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Placement Customization Toolbar */}
        <div className="px-4 py-2 bg-pea-darkest/90 border-b border-pea-border flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center space-x-1.5 text-pea-bright font-medium">
            <Sliders size={12} className="text-sky-400" />
            <span className="text-[11px]">Placement Options:</span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center space-x-1.5 text-[11px]">
              <span className="text-pea-text/70">Scale:</span>
              <input
                type="range"
                min={15}
                max={90}
                value={scalePercent}
                onChange={(e) => setScalePercent(Number(e.target.value))}
                className="w-20 h-1 bg-pea-darker accent-pea-accent cursor-pointer"
              />
              <span className="w-8 font-mono text-pea-bright text-[10px]">{scalePercent}%</span>
            </label>

            <label className="flex items-center space-x-1.5 text-[11px]">
              <span className="text-pea-text/70">Opacity:</span>
              <input
                type="range"
                min={20}
                max={100}
                value={opacityPercent}
                onChange={(e) => setOpacityPercent(Number(e.target.value))}
                className="w-20 h-1 bg-pea-darker accent-pea-accent cursor-pointer"
              />
              <span className="w-8 font-mono text-pea-bright text-[10px]">{opacityPercent}%</span>
            </label>

            <div className="flex items-center space-x-1.5 text-[11px]">
              <label className="flex items-center space-x-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={tintEnabled}
                  onChange={(e) => setTintEnabled(e.target.checked)}
                  className="accent-pea-accent cursor-pointer"
                />
                <span className="text-pea-text/80">Stroke/Accent Tint:</span>
              </label>
              <input
                type="color"
                value={tintColor}
                disabled={!tintEnabled}
                onChange={(e) => {
                  setTintColor(e.target.value);
                  setTintEnabled(true);
                }}
                className="w-5 h-5 bg-transparent border border-pea-border rounded-2xs cursor-pointer disabled:opacity-40"
              />
            </div>

            <label className="flex items-center space-x-1 text-[11px] cursor-pointer">
              <input
                type="checkbox"
                checked={addDropShadow}
                onChange={(e) => setAddDropShadow(e.target.checked)}
                className="accent-pea-accent cursor-pointer"
              />
              <span className="text-pea-text/80">Auto Drop Shadow</span>
            </label>
          </div>
        </div>

        {activeTab === 'custom-svg' ? (
          <div className="flex-1 p-4 sm:p-6 overflow-y-auto bg-[#12141a] grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="flex flex-col space-y-3">
              <div>
                <label className="block text-xs text-pea-bright font-medium mb-1">Layer Name:</label>
                <input
                  type="text"
                  value={customSvgTitle}
                  onChange={(e) => setCustomSvgTitle(e.target.value)}
                  className="w-full px-3 py-1.5 bg-pea-darkest border border-pea-border rounded-xs text-xs text-pea-bright focus:outline-none focus:border-pea-accent"
                />
              </div>
              <div className="flex-1 flex flex-col">
                <label className="block text-xs text-pea-bright font-medium mb-1">
                  Paste Raw SVG Markup (<code className="text-sky-400">&lt;svg&gt;...&lt;/svg&gt;</code>):
                </label>
                <textarea
                  value={customSvgCode}
                  onChange={(e) => setCustomSvgCode(e.target.value)}
                  rows={10}
                  className="w-full flex-1 p-3 bg-pea-darkest border border-pea-border rounded-xs text-xs text-pea-bright font-mono focus:outline-none focus:border-pea-accent resize-none"
                  placeholder="<svg viewBox='0 0 100 100' xmlns='http://www.w3.org/2000/svg'>...</svg>"
                />
              </div>
              <button
                type="button"
                disabled={isInserting}
                onClick={handleInsertCustomSvg}
                className="py-2 px-4 bg-pea-accent hover:bg-blue-500 text-white text-xs font-semibold rounded-xs cursor-pointer transition-colors flex items-center justify-center space-x-1.5"
              >
                <Plus size={14} />
                <span>{hasDocument ? 'Insert Custom SVG as Layer' : 'Open Custom SVG as New Project'}</span>
              </button>
            </div>

            <div className="flex flex-col bg-pea-darker border border-pea-border rounded-xs p-4">
              <span className="text-xs font-medium text-pea-bright mb-2">Live Vector Preview</span>
              <div className="flex-1 min-h-[220px] rounded-xs bg-[#0b0c10] border border-pea-border/50 flex items-center justify-center p-6 overflow-hidden">
                {customSvgCode.includes('<svg') && customSvgCode.includes('</svg>') ? (
                  <div
                    className="w-full h-full flex items-center justify-center [&_svg]:w-full [&_svg]:h-full [&_svg]:max-w-[200px] [&_svg]:max-h-[200px]"
                    dangerouslySetInnerHTML={{
                      __html: applySvgTint(customSvgCode, tintEnabled, tintColor),
                    }}
                  />
                ) : (
                  <span className="text-xs text-pea-muted">Waiting for valid &lt;svg&gt; code...</span>
                )}
              </div>
            </div>
          </div>
        ) : (
          <>
            {/* Search & Category Filter */}
            <div className="p-3 bg-pea-darkest/60 border-b border-pea-border space-y-2.5">
              {/* Search bar */}
              <div className="relative flex items-center">
                <Search size={14} className="absolute left-3 text-pea-muted pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search youtube, 4k, approved, seal, audio, price, brutalist, wireframe, sale, arrow, hud..."
                  className="w-full bg-pea-darkest border border-pea-border rounded-xs pl-9 pr-8 py-1.5 text-pea-bright text-xs sm:text-sm focus:outline-none focus:border-pea-accent transition-colors"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 text-pea-muted hover:text-pea-bright cursor-pointer"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>

              {/* Category Tabs & Refresh Button Row */}
              <div className="flex items-center justify-between gap-2 overflow-x-auto pb-1 custom-scrollbar text-xs">
                <div className="flex items-center gap-1.5 shrink-0">
                  {ELEMENT_CATEGORIES.map((cat) => {
                    const isActive = selectedCategory === cat;
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setSelectedCategory(cat)}
                        className={`px-2.5 py-1 rounded-xs whitespace-nowrap transition-colors cursor-pointer font-medium ${
                          isActive
                            ? 'bg-pea-accent text-white font-semibold'
                            : 'bg-pea-darker hover:bg-pea-hover text-pea-text hover:text-white border border-pea-border'
                        }`}
                      >
                        {cat}
                      </button>
                    );
                  })}
                </div>

                {/* Shuffle Stickers Button */}
                <button
                  type="button"
                  onClick={handleRefreshStickers}
                  disabled={isRefreshing}
                  className="flex items-center space-x-1.5 px-2.5 py-1 bg-pea-darker hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs font-medium transition-colors shrink-0 cursor-pointer disabled:opacity-50"
                  title="Shuffle stickers order"
                >
                  <RotateCw size={12} className={isRefreshing ? 'animate-spin text-sky-400' : 'text-sky-400'} />
                  <span>{isRefreshing ? 'Shuffling...' : 'Shuffle'}</span>
                </button>
              </div>
            </div>

            {/* Elements Grid */}
            <div className="flex-1 overflow-y-auto p-3 sm:p-4 custom-scrollbar min-h-0 bg-[#12141a]">
              {filteredElements.length === 0 ? (
                <div className="py-16 text-center text-pea-muted space-y-2">
                  <Shapes size={28} className="mx-auto text-pea-muted opacity-50" />
                  <p className="text-xs sm:text-sm">No vector graphics found matching &ldquo;{search}&rdquo;</p>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setSelectedCategory('All');
                    }}
                    className="text-xs text-sky-400 hover:underline cursor-pointer"
                  >
                    Reset filters
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3">
                  {filteredElements.map((element) => (
                    <div
                      key={element.id}
                      className="group relative bg-pea-darker border border-pea-border hover:border-pea-accent/70 rounded-xs p-2.5 flex flex-col justify-between transition-all hover:shadow-lg select-none"
                    >
                      {/* SVG Thumbnail Container */}
                      <div
                        onClick={() => handleInsertAsLayer(element)}
                        title={`Click to insert "${element.title}"`}
                        className="w-full h-28 flex items-center justify-center p-2.5 rounded-xs bg-[#0b0c10] border border-pea-border/40 cursor-pointer overflow-hidden relative group-hover:bg-[#151720] transition-colors"
                      >
                        <div
                          className="w-full h-full flex items-center justify-center pointer-events-none transition-transform group-hover:scale-105 [&_svg]:w-full [&_svg]:h-full [&_svg]:max-w-full [&_svg]:max-h-[84px] [&_svg]:object-contain"
                          style={{ opacity: opacityPercent / 100 }}
                          dangerouslySetInnerHTML={{
                            __html: applySvgTint(element.svg, tintEnabled, tintColor),
                          }}
                        />

                        {/* Quick Insert Overlay on Hover */}
                        <div className="absolute inset-0 bg-black/65 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 p-2">
                          <button
                            type="button"
                            disabled={isInserting}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleInsertAsLayer(element);
                            }}
                            className="w-full py-1.5 px-2 bg-pea-accent hover:bg-blue-500 text-white text-xs font-semibold rounded-xs shadow flex items-center justify-center space-x-1 cursor-pointer transition-colors"
                          >
                            <Plus size={12} strokeWidth={2.5} />
                            <span>{hasDocument ? 'Insert Layer' : 'Add to Canvas'}</span>
                          </button>

                          <button
                            type="button"
                            disabled={isInserting}
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleOpenAsProject(element);
                            }}
                            className="w-full py-1 px-2 bg-pea-panel hover:bg-pea-hover text-pea-bright text-[11px] font-medium rounded-xs border border-pea-border flex items-center justify-center space-x-1 cursor-pointer transition-colors"
                          >
                            <FolderOpen size={11} />
                            <span>New Project</span>
                          </button>
                        </div>
                      </div>

                      {/* Title & Category Label */}
                      <div className="mt-2 text-left">
                        <h3 className="text-xs font-medium text-pea-bright truncate" title={element.title}>
                          {element.title}
                        </h3>
                        <div className="flex items-center justify-between mt-0.5">
                          <span className="text-[10px] text-pea-muted truncate">{element.category}</span>
                          <span className="text-[9px] text-pea-muted/60 font-mono shrink-0 ml-1">
                            {element.width}×{element.height}
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* Footer */}
        <div className="px-4 py-2.5 bg-pea-darker border-t border-pea-border flex items-center justify-between text-xs">
          <span className="text-pea-muted hidden sm:inline">
            Showing {filteredElements.length} of {CREATOR_ELEMENTS.length} crisp SVG elements
          </span>
          <div className="flex items-center space-x-2 ml-auto">
            <button
              type="button"
              onClick={() => openModal(null)}
              className="px-4 py-1 bg-pea-hover hover:bg-pea-active text-pea-text hover:text-pea-bright rounded-xs transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
