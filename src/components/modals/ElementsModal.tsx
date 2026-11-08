import React, { useState, useMemo } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  X,
  Search,
  Sparkles,
  Plus,
  FolderOpen,
  RotateCw,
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

/**
 * Converts an SVG string into a Layer sized for the canvas.
 */
async function svgElementToLayer(
  element: CreatorElement,
  targetWidth: number,
  targetHeight: number
): Promise<Layer> {
  return new Promise((resolve, reject) => {
    // Sizing: choose proportional dimensions
    const maxDimension = Math.min(targetWidth, targetHeight) * 0.45;
    const aspectRatio = element.width / element.height;
    let renderW = Math.round(maxDimension);
    let renderH = Math.round(maxDimension / aspectRatio);

    if (renderH > maxDimension) {
      renderH = Math.round(maxDimension);
      renderW = Math.round(maxDimension * aspectRatio);
    }

    renderW = Math.max(80, renderW);
    renderH = Math.max(80, renderH);

    const blob = new Blob([element.svg], { type: 'image/svg+xml;charset=utf-8' });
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
        type: 'raster',
      });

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

  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ElementCategory>('All');
  const [isInserting, setIsInserting] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshCount, setRefreshCount] = useState(0);

  const isOpen = modalOpen === 'elements';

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
      notify('Surfaced fresh creator stickers & graphics!', 'info', 2000);
    }, 350);
  };

  const handleInsertAsLayer = async (element: CreatorElement) => {
    setIsInserting(true);
    try {
      if (!hasDocument || !doc) {
        // Open as new project if no document is open
        await handleOpenAsProject(element);
        return;
      }

      const layer = await svgElementToLayer(element, doc.width, doc.height);
      addLayer(layer);
      setActiveTool('move');
      notify(`Added "${element.title}" as a new layer`, 'success', 2500);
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
      // Standard canvas size based on element ratio
      const canvasW = 1280;
      const canvasH = Math.round(canvasW / (element.width / element.height));
      const layer = await svgElementToLayer(element, canvasW, canvasH);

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

  return (
    <div
      className="fixed inset-0 bg-black/65 backdrop-blur-[2px] z-50 flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-150"
      onClick={() => openModal(null)}
    >
      <div
        className="bg-pea-panel border border-pea-border rounded-lg shadow-2xl w-full max-w-4xl max-h-[92dvh] text-pea-text overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-3.5 bg-pea-darker border-b border-pea-border flex items-center justify-between">
          <div className="flex items-center space-x-2.5">
            <div className="p-1.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-400">
              <Sparkles size={18} />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h2 className="text-sm sm:text-base font-bold text-pea-bright">
                  Stickers, Creator Badges &amp; Graphics
                </h2>
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-medium">
                  100% Vector Crisp
                </span>
              </div>
              <p className="text-[11px] text-pea-muted">
                1-click insert badges, social media icons, YouTube arrows &amp; VFX into your canvas
              </p>
            </div>
          </div>
          <button
            onClick={() => openModal(null)}
            className="p-1.5 hover:bg-pea-hover text-pea-text hover:text-pea-bright rounded transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Search & Category Filter */}
        <div className="p-3 sm:p-4 bg-pea-darkest/60 border-b border-pea-border space-y-3">
          {/* Search bar */}
          <div className="relative flex items-center">
            <Search size={15} className="absolute left-3 text-pea-muted pointer-events-none" />
            <input
              type="text"
              autoFocus
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search youtube, twitch, sale, 50% off, rec, arrow, verified, crown, lightning, emojis..."
              className="w-full bg-pea-darkest border border-pea-border rounded-md pl-9 pr-8 py-2 text-pea-bright text-xs sm:text-sm focus:outline-none focus:border-amber-400 transition-colors"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-2.5 text-pea-muted hover:text-pea-bright"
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
                    className={`px-3 py-1 rounded-full whitespace-nowrap transition-all cursor-pointer font-medium ${
                      isActive
                        ? 'bg-amber-500 text-black font-semibold shadow-sm'
                        : 'bg-pea-darker hover:bg-pea-hover text-pea-text hover:text-white border border-pea-border/60'
                    }`}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>

            {/* Refresh / Shuffle Stickers Button */}
            <button
              type="button"
              onClick={handleRefreshStickers}
              disabled={isRefreshing}
              className="flex items-center space-x-1.5 px-3 py-1 bg-gradient-to-r from-amber-500/20 to-orange-500/20 hover:from-amber-500/30 hover:to-orange-500/30 border border-amber-500/40 text-amber-300 hover:text-amber-100 rounded-full text-xs font-semibold transition-all shrink-0 cursor-pointer shadow-xs active:scale-95 disabled:opacity-50"
              title="Shuffle & get fresh stickers"
            >
              <RotateCw size={13} className={isRefreshing ? 'animate-spin text-amber-300' : 'text-amber-400'} />
              <span>{isRefreshing ? 'Shuffling...' : 'Refresh Stickers'}</span>
            </button>
          </div>
        </div>

        {/* Elements Grid */}
        <div className="flex-1 overflow-y-auto p-3 sm:p-5 custom-scrollbar min-h-0 bg-[#12141a]">
          {filteredElements.length === 0 ? (
            <div className="py-16 text-center text-pea-muted space-y-2">
              <Sparkles size={28} className="mx-auto text-pea-muted opacity-50" />
              <p className="text-xs sm:text-sm">No stickers or creator graphics found matching &ldquo;{search}&rdquo;</p>
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setSelectedCategory('All');
                }}
                className="text-xs text-amber-400 hover:underline"
              >
                Reset filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 sm:gap-4">
              {filteredElements.map((element) => (
                <div
                  key={element.id}
                  className="group relative bg-pea-darker border border-pea-border/80 hover:border-amber-400/60 rounded-lg p-3 flex flex-col justify-between transition-all hover:shadow-xl hover:shadow-black/50 hover:-translate-y-0.5 select-none"
                >
                  {/* SVG Thumbnail Container */}
                  <div
                    onClick={() => handleInsertAsLayer(element)}
                    title={`Click to insert "${element.title}"`}
                    className="w-full h-28 sm:h-32 flex items-center justify-center p-3 rounded bg-[#0b0c10] border border-pea-border/40 cursor-pointer overflow-hidden relative group-hover:bg-[#151720] transition-colors"
                  >
                    <div
                      className="w-full h-full flex items-center justify-center pointer-events-none transition-transform group-hover:scale-105 [&_svg]:w-full [&_svg]:h-full [&_svg]:max-w-full [&_svg]:max-h-[90px] [&_svg]:object-contain"
                      dangerouslySetInnerHTML={{ __html: element.svg }}
                    />

                    {/* Quick Insert Overlay on Hover */}
                    <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 p-2">
                      <button
                        type="button"
                        disabled={isInserting}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleInsertAsLayer(element);
                        }}
                        className="w-full py-1.5 px-2 bg-amber-500 hover:bg-amber-400 text-black text-xs font-bold rounded shadow flex items-center justify-center space-x-1 cursor-pointer transition-colors"
                      >
                        <Plus size={13} strokeWidth={3} />
                        <span>{hasDocument ? 'Insert as Layer' : 'Add to Canvas'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={isInserting}
                        onClick={(e) => {
                          e.stopPropagation();
                          void handleOpenAsProject(element);
                        }}
                        className="w-full py-1 px-2 bg-pea-panel hover:bg-pea-hover text-pea-bright text-[11px] font-medium rounded border border-pea-border/80 flex items-center justify-center space-x-1 cursor-pointer transition-colors"
                      >
                        <FolderOpen size={11} />
                        <span>New Project</span>
                      </button>
                    </div>
                  </div>

                  {/* Title & Category Label */}
                  <div className="mt-2 text-left">
                    <h3 className="text-xs font-semibold text-pea-bright truncate" title={element.title}>
                      {element.title}
                    </h3>
                    <div className="flex items-center justify-between mt-0.5">
                      <span className="text-[10px] text-pea-muted capitalize">{element.category}</span>
                      <span className="text-[9px] text-pea-muted/60 font-mono">
                        {element.width}×{element.height}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 bg-pea-darker border-t border-pea-border flex items-center justify-between text-xs">
          <span className="text-pea-muted hidden sm:inline">
            Showing {filteredElements.length} of {CREATOR_ELEMENTS.length} creator elements
          </span>
          <div className="flex items-center space-x-2 ml-auto">
            <button
              type="button"
              onClick={() => openModal(null)}
              className="px-4 py-1.5 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
