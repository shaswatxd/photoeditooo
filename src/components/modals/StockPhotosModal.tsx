import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ImageLoader } from '../../core/io/ImageLoader';
import { placeLayerOnCanvas } from '../../core/io/placeLayer';
import { searchWikimedia } from '../../core/io/stockSearch';
import { runWithProgress } from '../../store/useProgressStore';
import {
  X,
  Search,
  Download,
  PlusSquare,
  Image as ImageIcon,
  Loader2,
  CheckCircle2,
  RotateCw,
} from 'lucide-react';

import { EscapeToCancel } from '../common/EscapeToCancel';
export interface StockPhoto {
  id: string;
  title: string;
  author: string;
  authorUrl?: string;
  source?: string;
  license?: string;
  category:
    | 'All'
    | 'Nature'
    | 'Urban'
    | 'Portraits'
    | 'Textures'
    | 'Tech'
    | 'Studio'
    | 'Food'
    | 'Cars'
    | 'Space'
    | 'Abstract';
  thumbUrl: string;
  fullUrl: string;
  width: number;
  height: number;
}

export function getPhotoAttribution(photo: Pick<StockPhoto, 'thumbUrl' | 'fullUrl' | 'source' | 'license'>): {
  source: string;
  license: string;
} {
  if (photo.source && photo.license) {
    return { source: photo.source, license: photo.license };
  }
  const url = `${photo.fullUrl} ${photo.thumbUrl}`.toLowerCase();
  if (url.includes('/stock/')) {
    return { source: photo.source ?? 'Local / PhotoEditooo Starter Pack', license: photo.license ?? 'CC0 / Public Domain' };
  }
  if (url.includes('unsplash.com')) {
    return { source: photo.source ?? 'Unsplash', license: photo.license ?? 'Unsplash License' };
  }
  if (url.includes('wikimedia.org')) {
    return { source: photo.source ?? 'Wikimedia Commons', license: photo.license ?? 'CC / Public Domain' };
  }
  if (url.includes('pexels.com')) {
    return { source: photo.source ?? 'Pexels', license: photo.license ?? 'Pexels License' };
  }
  return { source: photo.source ?? 'Openverse', license: photo.license ?? 'Creative Commons' };
}

/** Built-in photos use site paths, which the image loader only accepts as full URLs. */
export function toAbsoluteUrl(url: string, base: string = window.location.href): string {
  return new URL(url, base).href;
}

export const CURATED_STOCK_PHOTOS: StockPhoto[] = [
  // Nature & Landscapes
  {
    id: 'nature-1',
    title: 'Alpine mountain horizon',
    author: 'PhotoEditooo',
    category: 'Nature',
    thumbUrl: '/stock/alpine-horizon.jpg',
    fullUrl: '/stock/alpine-horizon.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },
  {
    id: 'nature-2',
    title: 'Misty pine ridge',
    author: 'PhotoEditooo',
    category: 'Nature',
    thumbUrl: '/stock/misty-pine-ridge.jpg',
    fullUrl: '/stock/misty-pine-ridge.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },
  {
    id: 'nature-3',
    title: 'Coastal sunset seascape',
    author: 'PhotoEditooo',
    category: 'Nature',
    thumbUrl: '/stock/coastal-sunset.jpg',
    fullUrl: '/stock/coastal-sunset.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },

  // Urban & Architecture
  {
    id: 'urban-1',
    title: 'Neon skyline twilight',
    author: 'PhotoEditooo',
    category: 'Urban',
    thumbUrl: '/stock/neon-skyline.jpg',
    fullUrl: '/stock/neon-skyline.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },
  {
    id: 'urban-2',
    title: 'Brutalist concrete arch',
    author: 'PhotoEditooo',
    category: 'Urban',
    thumbUrl: '/stock/brutalist-arch.jpg',
    fullUrl: '/stock/brutalist-arch.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },

  // Portraits & People
  {
    id: 'portrait-1',
    title: 'Studio portrait silhouette backdrop',
    author: 'PhotoEditooo',
    category: 'Portraits',
    thumbUrl: '/stock/studio-portrait-backdrop.jpg',
    fullUrl: '/stock/studio-portrait-backdrop.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },
  {
    id: 'portrait-2',
    title: 'Editorial warm studio lighting',
    author: 'PhotoEditooo',
    category: 'Portraits',
    thumbUrl: '/stock/editorial-warm-studio.jpg',
    fullUrl: '/stock/editorial-warm-studio.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },

  // Textures & Patterns
  {
    id: 'texture-1',
    title: 'Matte granite stone texture',
    author: 'PhotoEditooo',
    category: 'Textures',
    thumbUrl: '/stock/matte-stone-texture.jpg',
    fullUrl: '/stock/matte-stone-texture.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },

  // Tech & Cyberpunk
  {
    id: 'tech-1',
    title: 'Circuit grid microchip tech',
    author: 'PhotoEditooo',
    category: 'Tech',
    thumbUrl: '/stock/circuit-grid-tech.jpg',
    fullUrl: '/stock/circuit-grid-tech.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },

  // Studio & Minimalist
  {
    id: 'studio-1',
    title: 'Minimal product plinth',
    author: 'PhotoEditooo',
    category: 'Studio',
    thumbUrl: '/stock/minimal-product-plinth.jpg',
    fullUrl: '/stock/minimal-product-plinth.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },

  // Space & Cosmos
  {
    id: 'space-1',
    title: 'Deep Space cosmic nebula',
    author: 'PhotoEditooo',
    category: 'Space',
    thumbUrl: '/stock/deep-space-nebula.jpg',
    fullUrl: '/stock/deep-space-nebula.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },

  // Abstract & 3D Art
  {
    id: 'abstract-1',
    title: 'Fluid gradient holographic mesh',
    author: 'PhotoEditooo',
    category: 'Abstract',
    thumbUrl: '/stock/fluid-gradient-mesh.jpg',
    fullUrl: '/stock/fluid-gradient-mesh.jpg',
    width: 1920,
    height: 1280,
    source: 'Local / PhotoEditooo Starter Pack',
    license: 'CC0 / Public Domain',
  },
];

const CATEGORIES: Array<StockPhoto['category']> = [
  'All',
  'Nature',
  'Urban',
  'Portraits',
  'Textures',
  'Tech',
  'Studio',
  'Food',
  'Cars',
  'Space',
  'Abstract',
];

const CATEGORY_PHOTO_SEEDS: Record<StockPhoto['category'], string[]> = {
  All: ['landscape', 'cityscape', 'architecture', 'sunset', 'ocean', 'forest'],
  Nature: ['mountain landscape', 'waterfall forest', 'ocean sunset', 'aurora night sky', 'desert dunes', 'autumn forest'],
  Urban: ['city skyline night', 'tokyo street neon', 'modern architecture', 'bridge city fog', 'street photography'],
  Portraits: ['portrait photography', 'fashion portrait', 'street portrait', 'silhouette sunset'],
  Textures: ['marble texture', 'concrete texture', 'wood grain macro', 'water ripples', 'stone texture'],
  Tech: ['neon cyberpunk', 'computer setup', 'circuit board', 'server room', 'futuristic lights'],
  Studio: ['minimalist still life', 'botanical shadow', 'pastel interior', 'ceramic minimalist'],
  Food: ['coffee latte art', 'gourmet burger', 'sushi platter', 'artisan bakery', 'italian pizza'],
  Cars: ['sports car', 'classic vintage car', 'motorcycle road', 'supercar racing'],
  Space: ['milky way galaxy', 'nebula space', 'full moon crater', 'planet earth orbit'],
  Abstract: ['abstract fluid art', 'colorful smoke', 'neon light trails', 'prism rainbow'],
};

async function fetchPicsumBatch(page: number, limit = 20): Promise<StockPhoto[]> {
  const res = await fetch(`https://picsum.photos/v2/list?page=${page}&limit=${limit}`);
  if (!res.ok) throw new Error('Picsum fetch failed');
  const rows = (await res.json()) as Array<{
    id: string;
    author: string;
    width: number;
    height: number;
  }>;
  if (!Array.isArray(rows)) return [];
  return rows.map((row) => ({
    id: `picsum-${row.id}`,
    title: `Editorial Photo #${row.id}`,
    author: row.author || 'Picsum Photographer',
    category: 'All',
    thumbUrl: `https://picsum.photos/id/${row.id}/480/340`,
    fullUrl: `https://picsum.photos/id/${row.id}/1920/1280`,
    width: Math.min(1920, row.width || 1920),
    height: Math.min(1280, row.height || 1280),
  }));
}

async function fetchWikimediaBatch(
  query: string,
  offset: number,
  category: StockPhoto['category'],
  limit = 20,
  signal?: AbortSignal
): Promise<StockPhoto[]> {
  const photos = await searchWikimedia(query, { offset, limit, signal });
  return photos.map((photo) => ({ ...photo, category }));
}

export const StockPhotosModal: React.FC = () => {
  const modalOpen = useEditorStore((state) => state.modalOpen);
  const openModal = useEditorStore((state) => state.openModal);
  const hasDocument = useEditorStore((state) => state.hasDocument);
  const openDocumentSafe = useEditorStore((state) => state.openDocumentSafe);
  const addLayer = useEditorStore((state) => state.addLayer);
  const stockPhotosInitialQuery = useEditorStore((state) => state.stockPhotosInitialQuery);
  const setStockPhotosInitialQuery = useEditorStore((state) => state.setStockPhotosInitialQuery);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<StockPhoto['category']>('All');
  const [liveResults, setLiveResults] = useState<StockPhoto[]>([]);
  const [isSearchingOnline, setIsSearchingOnline] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [livePage, setLivePage] = useState(1);
  const [loadingPhotoId, setLoadingPhotoId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const searchInputRef = useRef<HTMLInputElement>(null);

  const isOpen = modalOpen === 'stock-photos';

  useEffect(() => {
    if (isOpen) {
      if (stockPhotosInitialQuery) {
        setSearchQuery(stockPhotosInitialQuery);
        setStockPhotosInitialQuery(null);
      }
      setTimeout(() => {
        searchInputRef.current?.focus();
      }, 50);
    } else {
      setSearchQuery('');
      setLiveResults([]);
      setStatusMessage(null);
      setLoadingPhotoId(null);
    }
  }, [isOpen, stockPhotosInitialQuery, setStockPhotosInitialQuery]);

  // Online results for a typed search, or for a category with no built-in photos.
  useEffect(() => {
    if (!isOpen) return;
    const typed = searchQuery.trim();
    const hasBuiltIn =
      selectedCategory === 'All' || CURATED_STOCK_PHOTOS.some((p) => p.category === selectedCategory);
    const query = typed.length >= 2 ? typed : hasBuiltIn ? '' : CATEGORY_PHOTO_SEEDS[selectedCategory][0];

    setLiveResults([]);
    if (!query) {
      setIsSearchingOnline(false);
      return;
    }

    const controller = new AbortController();
    setIsSearchingOnline(true);
    const timer = setTimeout(async () => {
      try {
        const results = await fetchWikimediaBatch(query, 0, selectedCategory, 20, controller.signal);
        if (!controller.signal.aborted) setLiveResults(results);
      } catch {
        // Offline: the built-in photos stay usable
      } finally {
        if (!controller.signal.aborted) setIsSearchingOnline(false);
      }
    }, typed ? 400 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, searchQuery, selectedCategory]);

  // Handle Refresh / Fetch Brand-New Batch (works for All, every Category, and Search)
  const handleRefreshPhotos = useCallback(async () => {
    setIsRefreshing(true);
    setFailedImages({});
    const nextRefresh = refreshCount + 1;
    setRefreshCount(nextRefresh);

    const query = searchQuery.trim();
    const statusLabel = query || (selectedCategory === 'All' ? 'curated feed' : selectedCategory);
    setStatusMessage(`Fetching fresh HD photos for "${statusLabel}"...`);

    try {
      let fresh: StockPhoto[] = [];
      if (!query && selectedCategory === 'All') {
        // Picsum has 40+ pages of crisp real photography
        const randomPage = 1 + Math.floor(Math.random() * 35);
        fresh = await fetchPicsumBatch(randomPage, 20);
        setLivePage(randomPage);
      } else {
        const seeds = CATEGORY_PHOTO_SEEDS[selectedCategory] || CATEGORY_PHOTO_SEEDS.All;
        const effectiveQuery = query || seeds[nextRefresh % seeds.length];
        const randomOffset = Math.floor(Math.random() * 40);
        fresh = await fetchWikimediaBatch(effectiveQuery, randomOffset, selectedCategory, 20);
        setLivePage(1);
      }

      if (fresh.length > 0) {
        setLiveResults(fresh);
        setStatusMessage(`Loaded ${fresh.length} fresh HD photos`);
        setTimeout(() => setStatusMessage(null), 2800);
        return;
      }
      throw new Error('No photos returned');
    } catch {
      // Offline fallback: rotate curated photo pool
      setLiveResults([]);
      setStatusMessage('Rotated curated high-resolution photo catalog');
      setTimeout(() => setStatusMessage(null), 2500);
    } finally {
      setIsRefreshing(false);
    }
  }, [selectedCategory, searchQuery, refreshCount]);

  // Handle Load More Unlimited Photos (appends fresh unique HD photos)
  const handleLoadMorePhotos = useCallback(async () => {
    if (isLoadingMore) return;
    setIsLoadingMore(true);
    const nextPage = livePage + 1;

    try {
      const query = searchQuery.trim();
      let more: StockPhoto[] = [];

      if (!query && selectedCategory === 'All') {
        more = await fetchPicsumBatch(nextPage, 20);
      } else {
        const seeds = CATEGORY_PHOTO_SEEDS[selectedCategory] || CATEGORY_PHOTO_SEEDS.All;
        const effectiveQuery = query || seeds[(nextPage + refreshCount) % seeds.length];
        const offset = ((nextPage - 1) % 5) * 20;
        more = await fetchWikimediaBatch(effectiveQuery, offset, selectedCategory, 20);
      }

      if (more.length > 0) {
        setLiveResults((prev) => {
          const base =
            prev.length > 0
              ? prev
              : selectedCategory === 'All'
              ? CURATED_STOCK_PHOTOS
              : CURATED_STOCK_PHOTOS.filter((p) => p.category === selectedCategory);
          const seen = new Set(base.map((p) => p.id));
          const unique = more.filter((p) => !seen.has(p.id));
          return [...base, ...unique];
        });
        setLivePage(nextPage);
        setStatusMessage(`Loaded ${more.length} more HD photos`);
        setTimeout(() => setStatusMessage(null), 2200);
      } else {
        setStatusMessage('No more photos for this search. Click Refresh to start over.');
        setTimeout(() => setStatusMessage(null), 2500);
      }
    } catch {
      setStatusMessage('Could not fetch more photos (check internet connection)');
      setTimeout(() => setStatusMessage(null), 2500);
    } finally {
      setIsLoadingMore(false);
    }
  }, [isLoadingMore, livePage, searchQuery, selectedCategory, refreshCount]);

  // Filter curated library & combine with dynamic results
  const displayedPhotos = useMemo(() => {
    // If we have dynamic refreshed or searched results, prioritize them
    if (liveResults.length > 0) {
      return liveResults;
    }

    let pool = [...CURATED_STOCK_PHOTOS];
    if (selectedCategory !== 'All') {
      pool = pool.filter((p) => p.category === selectedCategory);
    }

    // Deterministic Fisher-Yates shuffle with refreshCount seed so offline refresh always works
    if (refreshCount > 0) {
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(Math.abs(Math.sin(refreshCount * 997 + i * 19)) * (i + 1));
        [pool[i], pool[j]] = [pool[j], pool[i]];
      }
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      return pool.filter(
        (p) =>
          p.title.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.author.toLowerCase().includes(q)
      );
    }
    return pool;
  }, [selectedCategory, searchQuery, liveResults, refreshCount]);

  if (!isOpen) return null;

  const handleOpenAsProject = async (photo: StockPhoto) => {
    try {
      setLoadingPhotoId(photo.id);
      setStatusMessage(`Loading ${photo.title}...`);
      await runWithProgress(
        {
          label: 'Downloading stock photo',
          detail: `Fetching ${photo.title} (HD)…`,
          percent: 30,
          completeDetail: 'Photo ready',
        },
        async ({ report }) => {
          let layer;
          try {
            layer = await ImageLoader.loadUrlToLayer(toAbsoluteUrl(photo.fullUrl), photo.title);
          } catch {
            report(55, 'Retrying with standard resolution…');
            layer = await ImageLoader.loadUrlToLayer(toAbsoluteUrl(photo.thumbUrl), photo.title);
          }
          report(92, 'Opening project…');
          openDocumentSafe({
            name: photo.title,
            width: layer.width,
            height: layer.height,
            layers: [layer],
            activeLayerId: layer.id,
          });
          openModal(null);
        }
      );
    } catch (err: unknown) {
      setStatusMessage(`Could not load image: ${err instanceof Error ? err.message : 'Network error'}`);
    } finally {
      setLoadingPhotoId(null);
    }
  };

  const handleInsertAsLayer = async (photo: StockPhoto) => {
    if (!hasDocument) {
      await handleOpenAsProject(photo);
      return;
    }
    try {
      setLoadingPhotoId(photo.id);
      setStatusMessage(`Inserting ${photo.title} as layer...`);
      await runWithProgress(
        {
          label: 'Inserting stock photo',
          detail: `Downloading ${photo.title}…`,
          percent: 30,
          completeDetail: 'Layer inserted',
        },
        async ({ report }) => {
          let layer;
          try {
            layer = await ImageLoader.loadUrlToLayer(toAbsoluteUrl(photo.fullUrl), photo.title);
          } catch {
            report(55, 'Retrying with standard resolution…');
            layer = await ImageLoader.loadUrlToLayer(toAbsoluteUrl(photo.thumbUrl), photo.title);
          }
          report(92, 'Adding layer to canvas…');
          const { document: target } = useEditorStore.getState();
          addLayer(placeLayerOnCanvas(layer, target.width, target.height));
          openModal(null);
        }
      );
    } catch (err: unknown) {
      setStatusMessage(`Could not insert layer: ${err instanceof Error ? err.message : 'Network error'}`);
    } finally {
      setLoadingPhotoId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Stock photos search"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-2 sm:p-4 select-none touch-manipulation"
      onClick={() => openModal(null)}
    >
      <EscapeToCancel onEscape={() => openModal(null)} />
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-pea-darker border border-pea-border rounded-[14px] shadow-modal flex flex-col w-full max-w-4xl max-h-[90vh] sm:max-h-[85vh] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-pea-border bg-pea-darker shrink-0">
          <div className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-[10px] bg-[#243455] text-[#7aa7ff] flex items-center justify-center">
              <ImageIcon size={15} />
            </div>
            <div>
              <h2 className="text-ui-lg font-semibold text-pea-bright">
                Stock photos
              </h2>
              <p className="text-ui-xs text-pea-text/70">
                Search royalty-free photos. Open one as a project or add it as a layer.
              </p>
            </div>
          </div>
          <button
            onClick={() => openModal(null)}
            title="Close (Esc)"
            aria-label="Close"
            className="w-9 h-9 rounded-md flex items-center justify-center text-pea-muted hover:text-pea-bright hover:bg-pea-hover cursor-pointer transition-colors"
          >
            <X size={16} />
          </button>
        </div>

        {/* Search & Category Filter Toolbar */}
        <div className="p-3 border-b border-pea-border bg-pea-darkest/50 space-y-2.5 shrink-0">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-pea-text/60" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search photos..."
              className="w-full pl-9 pr-14 py-2 bg-pea-darkest border border-pea-border rounded-lg text-xs sm:text-sm text-pea-bright placeholder:text-pea-text/50 focus:outline-hidden focus:border-pea-accent transition-colors"
            />
            {isSearchingOnline && (
              <Loader2 size={14} className="animate-spin text-pea-accent absolute right-8 top-1/2 -translate-y-1/2" />
            )}
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-pea-text hover:text-white p-1 cursor-pointer"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Category Pills & Refresh Button */}
          <div className="flex items-center justify-between gap-2 overflow-x-auto scrollbar-none pb-0.5">
            <div className="flex items-center space-x-1.5 shrink-0">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  onClick={() => {
                    if (cat !== selectedCategory) setLiveResults([]);
                    setSelectedCategory(cat);
                    setFailedImages({});
                  }}
                  className={`px-2.5 py-1 rounded-xs text-xs font-medium transition-colors shrink-0 cursor-pointer touch-manipulation ${
                    selectedCategory === cat
                      ? 'bg-pea-accent text-white font-semibold'
                      : 'bg-pea-darker text-pea-text/80 hover:text-pea-bright hover:bg-pea-hover border border-pea-border'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Refresh Button */}
            <button
              type="button"
              onClick={handleRefreshPhotos}
              disabled={isRefreshing}
              className="flex items-center space-x-1.5 px-2.5 py-1 bg-pea-darker hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs font-medium transition-colors shrink-0 cursor-pointer disabled:opacity-50"
              title="Refresh photos"
            >
              <RotateCw size={12} className={isRefreshing ? 'animate-spin text-pea-text' : 'text-pea-text'} />
              <span>{isRefreshing ? 'Loading…' : 'Refresh'}</span>
            </button>
          </div>
        </div>

        {/* Status banner if loading or updating */}
        {statusMessage && (
          <div className="px-4 py-1.5 bg-pea-darkest border-b border-pea-border text-ui-xs text-pea-text flex items-center space-x-2">
            <CheckCircle2 size={12} className="text-pea-accent" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Photo Grid View */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 custom-scrollbar min-h-[300px]">
          {displayedPhotos.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-center text-pea-text/70 space-y-2">
              <ImageIcon size={32} className="text-pea-text/40" />
              <p className="text-xs">
                {isSearchingOnline
                  ? 'Searching online…'
                  : searchQuery
                  ? `No photos found matching "${searchQuery}"`
                  : 'No photos available. Check your connection, then select Refresh.'}
              </p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="text-xs text-pea-accent hover:underline cursor-pointer"
              >
                Reset search filters
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {displayedPhotos.map((photo) => {
                const isLoading = loadingPhotoId === photo.id;
                return (
                  <div
                    key={photo.id}
                    className="group relative bg-pea-dark border border-pea-border/70 rounded-xl overflow-hidden flex flex-col hover:border-pea-accent/60 hover:-translate-y-0.5 hover:shadow-popover transition-all duration-200"
                  >
                    {/* Thumbnail Image Container */}
                    <div className="relative aspect-4/3 w-full bg-pea-darkest overflow-hidden flex items-center justify-center animate-pulse">
                      {failedImages[photo.id] ? (
                        <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-pea-darkest text-pea-text/80 select-none gap-1">
                          <div className="w-8 h-8 rounded-full bg-pea-darker border border-pea-border flex items-center justify-center text-pea-accent">
                            <ImageIcon size={15} />
                          </div>
                          <span className="text-ui-xs text-pea-bright font-medium line-clamp-1 px-1">{photo.title}</span>
                          <span className="text-ui-xs text-pea-muted">Preview unavailable</span>
                          <button
                            type="button"
                            onClick={() =>
                              setFailedImages((prev) => {
                                const next = { ...prev };
                                delete next[photo.id];
                                return next;
                              })
                            }
                            className="mt-0.5 px-2 py-0.5 rounded-xs bg-pea-hover hover:bg-pea-active text-ui-xs text-pea-bright cursor-pointer"
                          >
                            Retry
                          </button>
                        </div>
                      ) : (
                        <img
                          src={photo.thumbUrl}
                          alt={photo.title}
                          decoding="async"
                          onError={(e) => {
                            const target = e.currentTarget;
                            if (target.src !== photo.fullUrl && !photo.fullUrl.includes('wikimedia.org')) {
                              target.src = photo.fullUrl;
                            } else {
                              setFailedImages((prev) => ({ ...prev, [photo.id]: true }));
                            }
                          }}
                          ref={(el) => {
                            if (el?.complete && el.naturalWidth > 0) {
                              el.classList.remove('opacity-0');
                              el.parentElement?.classList.remove('animate-pulse');
                            }
                          }}
                          onLoad={(e) => {
                            e.currentTarget.classList.remove('opacity-0');
                            e.currentTarget.parentElement?.classList.remove('animate-pulse');
                          }}
                          className="w-full h-full object-cover opacity-0 transition-[opacity,transform] duration-300 group-hover:scale-105"
                        />
                      )}

                      {/* Loading Spinner Overlay */}
                      {isLoading && (
                        <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center text-white space-y-1.5 z-10">
                          <Loader2 size={24} className="animate-spin text-pea-accent" />
                          <span className="text-ui-xs font-medium">Downloading...</span>
                        </div>
                      )}

                      {/* Desktop Hover Quick Action Bar */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent opacity-0 group-hover:opacity-100 [@media(hover:none)]:hidden transition-opacity flex flex-col justify-end p-2 gap-1.5 z-5">
                        <button
                          disabled={isLoading}
                          onClick={() => handleOpenAsProject(photo)}
                          className="w-full py-1.5 px-2 bg-pea-accent text-white rounded text-ui-xs font-medium flex items-center justify-center space-x-1 shadow-sm cursor-pointer disabled:opacity-50 touch-manipulation min-h-[32px]"
                        >
                          <Download size={12} />
                          <span>Open as project</span>
                        </button>
                        <button
                          disabled={isLoading}
                          onClick={() => handleInsertAsLayer(photo)}
                          className="w-full py-1.5 px-2 bg-pea-darker/90 hover:bg-pea-hover text-pea-bright border border-pea-border rounded text-ui-xs font-medium flex items-center justify-center space-x-1 cursor-pointer disabled:opacity-50 touch-manipulation min-h-[32px]"
                        >
                          <PlusSquare size={12} />
                          <span>Insert as layer</span>
                        </button>
                      </div>
                    </div>

                    {/* Meta info & attribution */}
                    {(() => {
                      const attr = getPhotoAttribution(photo);
                      return (
                        <div className="p-2 flex flex-col justify-between flex-1 bg-pea-dark">
                          <div>
                            <h3 className="text-ui-xs font-medium text-pea-bright truncate" title={photo.title}>
                              {photo.title}
                            </h3>
                            <div className="flex items-center justify-between text-ui-xs text-pea-text/75 mt-0.5 gap-1">
                              {photo.authorUrl ? (
                                <a
                                  href={photo.authorUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="truncate max-w-[110px] hover:text-pea-bright hover:underline"
                                  title={`Photo by ${photo.author} (${attr.source})`}
                                >
                                  {photo.author}
                                </a>
                              ) : (
                                <span className="truncate max-w-[110px]" title={`Photo by ${photo.author}`}>
                                  {photo.author}
                                </span>
                              )}
                              <span className="font-mono text-ui-xs opacity-75 shrink-0">
                                {photo.width}×{photo.height}
                              </span>
                            </div>
                            <p className="text-ui-xs text-pea-muted truncate mt-0.5" title={`${attr.source} · ${attr.license}`}>
                              {attr.source} · {attr.license}
                            </p>
                          </div>

                          {/* Always-visible compact mobile buttons */}
                          <div className="flex sm:hidden [@media(hover:none)]:!flex items-center space-x-1 pt-2 mt-1 border-t border-pea-border/40">
                            <button
                              disabled={isLoading}
                              onClick={() => handleOpenAsProject(photo)}
                              className="flex-1 py-1 px-1.5 bg-blue-600 text-white rounded text-ui-xs font-medium flex items-center justify-center space-x-1 touch-manipulation min-h-[30px]"
                            >
                              <Download size={10} />
                              <span>Open</span>
                            </button>
                            <button
                              disabled={isLoading}
                              onClick={() => handleInsertAsLayer(photo)}
                              className="flex-1 py-1 px-1.5 bg-pea-hover text-pea-text border border-pea-border rounded text-ui-xs font-medium flex items-center justify-center space-x-1 touch-manipulation min-h-[30px]"
                            >
                              <PlusSquare size={10} />
                              <span>Layer</span>
                            </button>
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                );
              })}
            </div>
          )}

          {/* Load More */}
          <div className="mt-5 mb-2 flex justify-center">
            <button
              type="button"
              disabled={isLoadingMore}
              onClick={() => void handleLoadMorePhotos()}
              className="px-4 py-1.5 rounded-xs bg-pea-darker hover:bg-pea-hover border border-pea-border text-pea-bright text-xs font-medium flex items-center space-x-1.5 transition-colors cursor-pointer disabled:opacity-50"
            >
              {isLoadingMore ? (
                <Loader2 size={13} className="animate-spin text-pea-text" />
              ) : (
                <PlusSquare size={13} className="text-pea-text" />
              )}
              <span>{isLoadingMore ? 'Loading…' : 'Load More'}</span>
            </button>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-pea-darkest border-t border-pea-border flex items-center justify-between text-xs text-pea-text/60 shrink-0">
          <div className="flex items-center space-x-2">
            <span>{displayedPhotos.length} photos</span>
            {isRefreshing && (
              <span className="text-emerald-400 flex items-center space-x-1">
                <Loader2 size={11} className="animate-spin" />
                <span>Fetching fresh batch...</span>
              </span>
            )}
          </div>
          <button
            onClick={() => openModal(null)}
            className="px-3 py-1 bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white rounded text-xs transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
