import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ImageLoader } from '../../core/io/ImageLoader';
import {
  X,
  Search,
  Download,
  PlusSquare,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  RotateCw,
} from 'lucide-react';

export interface StockPhoto {
  id: string;
  title: string;
  author: string;
  authorUrl?: string;
  category: 'All' | 'Nature' | 'Urban' | 'Portraits' | 'Textures' | 'Tech' | 'Studio';
  thumbUrl: string;
  fullUrl: string;
  width: number;
  height: number;
}

export const CURATED_STOCK_PHOTOS: StockPhoto[] = [
  // Nature & Landscapes
  {
    id: 'nature-1',
    title: 'Alpine Mountain Lake',
    author: 'Luca Bravo',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-2',
    title: 'Misty Redwood Forest',
    author: 'Casey Horner',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1448375240586-882707db888b?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-3',
    title: 'Icelandic Black Sand Sunset',
    author: 'Robert Lukeman',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'nature-4',
    title: 'Northern Lights Aurora',
    author: 'Vincent Guth',
    category: 'Nature',
    thumbUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1531366936337-7c912a4589a7?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Urban & Architecture
  {
    id: 'urban-1',
    title: 'Tokyo Neon Alley Rain',
    author: 'Aleksandar Pasaric',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1503899036084-c55cdd92da26?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'urban-2',
    title: 'Minimalist Modern Concrete',
    author: 'Simone Hutsch',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1513694203232-719a280e022f?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'urban-3',
    title: 'New York Skyline Twilight',
    author: 'Ben O\'Bro',
    category: 'Urban',
    thumbUrl: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1496442226666-8d4d0e62e6e9?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Portraits & People
  {
    id: 'portrait-1',
    title: 'Studio Lighting Portrait',
    author: 'Aiony Haust',
    category: 'Portraits',
    thumbUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'portrait-2',
    title: 'Golden Hour Silhouette',
    author: 'Warren Wong',
    category: 'Portraits',
    thumbUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Textures & Patterns
  {
    id: 'texture-1',
    title: 'Dark Liquid Marble Swirl',
    author: 'Milad Fakurian',
    category: 'Textures',
    thumbUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'texture-2',
    title: 'Abstract Fluid Paint Wave',
    author: 'Lucas Benjamin',
    category: 'Textures',
    thumbUrl: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1541701494587-cb58502866ab?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'texture-3',
    title: 'Rough Concrete Grayscale',
    author: 'Scott Webb',
    category: 'Textures',
    thumbUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Tech & Cyberpunk
  {
    id: 'tech-1',
    title: 'Cyberpunk Neon Grid',
    author: 'Fakurian Design',
    category: 'Tech',
    thumbUrl: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1607604276583-eef5d076aa5f?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'tech-2',
    title: 'Futuristic Server Architecture',
    author: 'Taylor Vick',
    category: 'Tech',
    thumbUrl: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1558494949-ef010cbdcc31?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },

  // Studio & Minimalist
  {
    id: 'studio-1',
    title: 'Minimalist Botanical Shadow',
    author: 'Pawel Czerwinski',
    category: 'Studio',
    thumbUrl: 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1513836279014-a89f7a76ae86?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
  },
  {
    id: 'studio-2',
    title: 'Warm Geometric Sunlight',
    author: 'Content Pixie',
    category: 'Studio',
    thumbUrl: 'https://images.unsplash.com/photo-1508615039623-a25605d2b022?auto=format&fit=crop&w=400&q=75',
    fullUrl: 'https://images.unsplash.com/photo-1508615039623-a25605d2b022?auto=format&fit=crop&w=1920&q=85',
    width: 1920,
    height: 1280,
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
];

const REFRESH_TERMS: Record<StockPhoto['category'], string[]> = {
  All: [
    'nature landscape scenic',
    'modern architecture city',
    'portrait dramatic lighting',
    'marble pattern texture',
    'technology datacenter neon',
    'studio minimalist shadow',
    'alps lake reflection',
    'ocean sunset golden hour',
  ],
  Nature: [
    'alps mountain lake',
    'ocean sunset waves',
    'tropical forest mist',
    'dramatic canyon desert',
    'northern lights aurora sky',
    'autumn trees forest landscape',
    'wildlife nature safari',
  ],
  Urban: [
    'modern architecture glass',
    'city skyline golden hour',
    'cyberpunk night city street',
    'tokyo neon rain',
    'bridge suspension twilight',
    'skyscrapers reflection clouds',
  ],
  Portraits: [
    'studio lighting portrait face',
    'fashion model natural smile',
    'dramatic black and white portrait',
    'golden hour portrait eyes',
  ],
  Textures: [
    'abstract fluid marble texture',
    'wood grain textured background',
    'water surface ripple macro',
    'geometric gradient pattern',
    'concrete wall rough texture',
  ],
  Tech: [
    'technology datacenter server room',
    'futuristic circuits cyber neon',
    'fiber optics data communication',
    'computer microchip motherboard',
  ],
  Studio: [
    'minimalist still life shadow',
    'botanical studio aesthetic ceramic',
    'warm geometric sunlight interior',
    'minimalist product podium studio',
  ],
};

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
  const [loadingPhotoId, setLoadingPhotoId] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [refreshCount, setRefreshCount] = useState(0);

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

  // Online search via Wikimedia Commons public API with CORS origin=*
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (!trimmed || trimmed.length < 2) {
      setLiveResults([]);
      setIsSearchingOnline(false);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearchingOnline(true);
      try {
        const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
          trimmed
        )}&gsrlimit=18&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=500&format=json&origin=*`;

        const res = await fetch(endpoint);
        if (!res.ok) throw new Error('Search failed');
        const data = await res.json();
        const pages = data?.query?.pages;

        if (pages && typeof pages === 'object') {
          const results: StockPhoto[] = [];
          for (const key of Object.keys(pages)) {
            const page = pages[key];
            const info = page?.imageinfo?.[0];
            if (info && info.url && info.mime && info.mime.startsWith('image/')) {
              if (info.mime === 'image/svg+xml' || info.mime === 'image/tiff') continue;
              const w = info.width || 1920;
              const h = info.height || 1080;
              const cleanTitle = (page.title || 'Wikimedia Photo').replace(/^File:/i, '').replace(/\.[^.]+$/, '');
              results.push({
                id: `wiki-${page.pageid}`,
                title: cleanTitle.length > 30 ? cleanTitle.slice(0, 30) + '...' : cleanTitle,
                author: 'Wikimedia Commons',
                category: 'All',
                thumbUrl: info.thumburl || info.url,
                fullUrl: info.url,
                width: w,
                height: h,
              });
            }
          }
          setLiveResults(results);
        }
      } catch {
        // Fallback silently to curated items
      } finally {
        setIsSearchingOnline(false);
      }
    }, 400);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Handle Refresh / Shuffle Photos
  const handleRefreshPhotos = useCallback(async () => {
    setIsRefreshing(true);
    setStatusMessage('Refreshing photos...');
    setRefreshCount((c) => c + 1);

    try {
      const termPool = REFRESH_TERMS[selectedCategory] || REFRESH_TERMS.All;
      const randomTerm = termPool[Math.floor(Math.random() * termPool.length)];
      const randomOffset = Math.floor(Math.random() * 25);

      const endpoint = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrnamespace=6&gsrsearch=${encodeURIComponent(
        randomTerm
      )}&gsroffset=${randomOffset}&gsrlimit=18&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=500&format=json&origin=*`;

      const res = await fetch(endpoint);
      if (!res.ok) throw new Error('Refresh failed');
      const data = await res.json();
      const pages = data?.query?.pages;

      if (pages && typeof pages === 'object') {
        const fresh: StockPhoto[] = [];
        for (const key of Object.keys(pages)) {
          const page = pages[key];
          const info = page?.imageinfo?.[0];
          if (info && info.url && info.mime && info.mime.startsWith('image/')) {
            if (info.mime === 'image/svg+xml' || info.mime === 'image/tiff') continue;
            const w = info.width || 1920;
            const h = info.height || 1080;
            const cleanTitle = (page.title || 'Wikimedia Photo').replace(/^File:/i, '').replace(/\.[^.]+$/, '');
            fresh.push({
              id: `refresh-${page.pageid}-${Date.now()}`,
              title: cleanTitle.length > 30 ? cleanTitle.slice(0, 30) + '...' : cleanTitle,
              author: 'Wikimedia Commons',
              category: selectedCategory,
              thumbUrl: info.thumburl || info.url,
              fullUrl: info.url,
              width: w,
              height: h,
            });
          }
        }
        if (fresh.length > 0) {
          setLiveResults(fresh);
          setStatusMessage('Loaded fresh photos!');
          setTimeout(() => setStatusMessage(null), 2500);
        }
      }
    } catch {
      setStatusMessage('Could not load fresh photos right now');
      setTimeout(() => setStatusMessage(null), 2500);
    } finally {
      setIsRefreshing(false);
    }
  }, [selectedCategory]);

  // Filter curated library & combine with dynamic results
  const displayedPhotos = useMemo(() => {
    // If we have dynamic refreshed or searched results, prioritize them
    if (liveResults.length > 0) {
      return liveResults;
    }

    let pool = [...CURATED_STOCK_PHOTOS];
    // If user clicked refresh without search query, shuffle curated pool as fallback
    if (refreshCount > 0) {
      pool.sort(() => Math.sin(refreshCount * 999));
    }

    if (selectedCategory !== 'All') {
      pool = pool.filter((p) => p.category === selectedCategory);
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
      const layer = await ImageLoader.loadUrlToLayer(photo.fullUrl, photo.title);
      openDocumentSafe({
        name: photo.title,
        width: layer.width,
        height: layer.height,
        layers: [layer],
        activeLayerId: layer.id,
      });
      openModal(null);
    } catch {
      // If fullUrl fails, fallback to thumbUrl
      try {
        const layer = await ImageLoader.loadUrlToLayer(photo.thumbUrl, photo.title);
        openDocumentSafe({
          name: photo.title,
          width: layer.width,
          height: layer.height,
          layers: [layer],
          activeLayerId: layer.id,
        });
        openModal(null);
      } catch (err: any) {
        setStatusMessage(`Could not load image: ${err?.message || 'Network error'}`);
      }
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
      const layer = await ImageLoader.loadUrlToLayer(photo.fullUrl, photo.title);
      addLayer(layer);
      openModal(null);
    } catch {
      try {
        const layer = await ImageLoader.loadUrlToLayer(photo.thumbUrl, photo.title);
        addLayer(layer);
        openModal(null);
      } catch (err: any) {
        setStatusMessage(`Could not insert layer: ${err?.message || 'Network error'}`);
      }
    } finally {
      setLoadingPhotoId(null);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Stock Photos Search"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-xs p-2 sm:p-4 select-none touch-manipulation"
      onClick={() => openModal(null)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-pea-darker border border-pea-border rounded-lg shadow-2xl flex flex-col w-full max-w-4xl max-h-[90vh] sm:max-h-[85vh] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-pea-border bg-pea-darkest/60 shrink-0">
          <div className="flex items-center space-x-2">
            <div className="w-7 h-7 rounded-md bg-emerald-500/20 text-emerald-400 flex items-center justify-center border border-emerald-500/30">
              <ImageIcon size={16} />
            </div>
            <div>
              <h2 className="text-sm font-bold text-pea-bright flex items-center space-x-1.5">
                <span>Free Stock Photos &amp; Textures</span>
                <span className="text-[10px] font-normal px-2 py-0.5 rounded-full bg-emerald-950/70 text-emerald-300 border border-emerald-500/30">
                  Royalty-Free
                </span>
              </h2>
              <p className="text-[11px] text-pea-text/70">
                Search &amp; explore high-resolution photography ready to open as project or insert into layers
              </p>
            </div>
          </div>
          <button
            onClick={() => openModal(null)}
            title="Close (Esc)"
            aria-label="Close"
            className="w-8 h-8 rounded-md flex items-center justify-center text-pea-text hover:text-white hover:bg-pea-hover cursor-pointer transition-colors"
          >
            <X size={18} />
          </button>
        </div>

        {/* Search & Category Filter Toolbar */}
        <div className="p-3 border-b border-pea-border bg-pea-darkest/30 space-y-2.5 shrink-0">
          <div className="relative">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-pea-text/60" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search nature, neon, studio, architecture, textures, sun..."
              className="w-full pl-9 pr-14 py-2 bg-pea-dark border border-pea-border rounded-md text-xs sm:text-sm text-pea-bright placeholder:text-pea-text/50 focus:outline-hidden focus:border-sky-500 transition-colors"
            />
            {isSearchingOnline && (
              <Loader2 size={14} className="animate-spin text-sky-400 absolute right-8 top-1/2 -translate-y-1/2" />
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
                    setSelectedCategory(cat);
                    setLiveResults([]);
                  }}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors shrink-0 cursor-pointer min-h-[30px] touch-manipulation ${
                    selectedCategory === cat
                      ? 'bg-sky-600 text-white shadow-xs'
                      : 'bg-pea-dark text-pea-text/80 hover:text-pea-bright hover:bg-pea-hover border border-pea-border/60'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {/* Refresh / Shuffle Photos Button */}
            <button
              type="button"
              onClick={handleRefreshPhotos}
              disabled={isRefreshing}
              className="flex items-center space-x-1.5 px-3 py-1 bg-gradient-to-r from-emerald-900/60 to-teal-900/60 hover:from-emerald-800/80 hover:to-teal-800/80 border border-emerald-500/40 text-emerald-200 hover:text-white rounded-full text-xs font-medium transition-all shrink-0 cursor-pointer shadow-xs active:scale-95 disabled:opacity-50"
              title="Get a fresh batch of photos"
            >
              <RotateCw size={13} className={isRefreshing ? 'animate-spin text-emerald-300' : 'text-emerald-400'} />
              <span>{isRefreshing ? 'Refreshing...' : 'Refresh Photos'}</span>
            </button>
          </div>
        </div>

        {/* Status banner if loading or updating */}
        {statusMessage && (
          <div className="px-4 py-1.5 bg-sky-950/60 border-b border-sky-500/30 text-[11px] text-sky-300 flex items-center space-x-2">
            <Sparkles size={12} className="text-sky-400" />
            <span>{statusMessage}</span>
          </div>
        )}

        {/* Photo Grid View */}
        <div className="p-3 sm:p-4 overflow-y-auto flex-1 custom-scrollbar min-h-[300px]">
          {displayedPhotos.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-48 text-center text-pea-text/70 space-y-2">
              <ImageIcon size={32} className="text-pea-text/40" />
              <p className="text-xs">No photos found matching &quot;{searchQuery}&quot;</p>
              <button
                onClick={() => {
                  setSearchQuery('');
                  setSelectedCategory('All');
                }}
                className="text-xs text-sky-400 hover:underline cursor-pointer"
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
                    className="group relative bg-pea-dark border border-pea-border/70 rounded-md overflow-hidden flex flex-col shadow-xs hover:border-sky-500/60 transition-all"
                  >
                    {/* Thumbnail Image Container */}
                    <div className="relative aspect-4/3 w-full bg-gradient-to-br from-slate-900 to-pea-darkest overflow-hidden">
                      <img
                        src={photo.thumbUrl}
                        alt={photo.title}
                        loading="lazy"
                        onError={(e) => {
                          const target = e.currentTarget;
                          // If thumbnail fails, try fullUrl once, otherwise show stylish gradient container
                          if (target.src !== photo.fullUrl && !photo.fullUrl.includes('photo-1579783902614')) {
                            target.src = photo.fullUrl;
                          } else {
                            target.style.opacity = '0';
                          }
                        }}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />

                      {/* Loading Spinner Overlay */}
                      {isLoading && (
                        <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center text-white space-y-1.5 z-10">
                          <Loader2 size={24} className="animate-spin text-sky-400" />
                          <span className="text-[10px] font-medium">Downloading...</span>
                        </div>
                      )}

                      {/* Desktop Hover Quick Action Bar */}
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent opacity-0 group-hover:opacity-100 transition-opacity flex flex-col justify-end p-2 gap-1.5 z-5">
                        <button
                          disabled={isLoading}
                          onClick={() => handleOpenAsProject(photo)}
                          className="w-full py-1.5 px-2 bg-blue-600 hover:bg-blue-500 text-white rounded text-[11px] font-medium flex items-center justify-center space-x-1 shadow-sm cursor-pointer disabled:opacity-50 touch-manipulation min-h-[32px]"
                        >
                          <Download size={12} />
                          <span>Open as Project</span>
                        </button>
                        <button
                          disabled={isLoading}
                          onClick={() => handleInsertAsLayer(photo)}
                          className="w-full py-1.5 px-2 bg-pea-darker/90 hover:bg-pea-hover text-pea-bright border border-pea-border rounded text-[11px] font-medium flex items-center justify-center space-x-1 cursor-pointer disabled:opacity-50 touch-manipulation min-h-[32px]"
                        >
                          <PlusSquare size={12} />
                          <span>Insert as Layer</span>
                        </button>
                      </div>
                    </div>

                    {/* Meta info & mobile buttons */}
                    <div className="p-2 flex flex-col justify-between flex-1 bg-pea-dark">
                      <div>
                        <h3 className="text-[11px] font-medium text-pea-bright truncate" title={photo.title}>
                          {photo.title}
                        </h3>
                        <div className="flex items-center justify-between text-[10px] text-pea-text/60 mt-0.5">
                          <span className="truncate max-w-[100px]">{photo.author}</span>
                          <span className="font-mono text-[9px] opacity-75">
                            {photo.width}×{photo.height}
                          </span>
                        </div>
                      </div>

                      {/* Always-visible compact mobile buttons */}
                      <div className="flex sm:hidden items-center space-x-1 pt-2 mt-1 border-t border-pea-border/40">
                        <button
                          disabled={isLoading}
                          onClick={() => handleOpenAsProject(photo)}
                          className="flex-1 py-1 px-1.5 bg-blue-600 text-white rounded text-[10px] font-medium flex items-center justify-center space-x-1 touch-manipulation min-h-[30px]"
                        >
                          <Download size={10} />
                          <span>Open</span>
                        </button>
                        <button
                          disabled={isLoading}
                          onClick={() => handleInsertAsLayer(photo)}
                          className="flex-1 py-1 px-1.5 bg-pea-hover text-pea-text border border-pea-border rounded text-[10px] font-medium flex items-center justify-center space-x-1 touch-manipulation min-h-[30px]"
                        >
                          <PlusSquare size={10} />
                          <span>Layer</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-2.5 bg-pea-darkest border-t border-pea-border flex items-center justify-between text-xs text-pea-text/60 shrink-0">
          <div className="flex items-center space-x-2">
            <span>High-resolution royalty-free photos curated for PhotoEditooo</span>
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
