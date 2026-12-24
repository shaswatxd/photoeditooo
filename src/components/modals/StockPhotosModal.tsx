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
  WifiOff,
} from 'lucide-react';

import { EscapeToCancel } from '../common/EscapeToCancel';
import { StockThumb } from '../common/StockThumb';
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
  if (url.includes('picsum.photos')) {
    // Lorem Picsum serves photos from Unsplash, under the Unsplash License.
    return { source: photo.source ?? 'Unsplash via Lorem Picsum', license: photo.license ?? 'Unsplash License' };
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

/** A photo shipped with the app, in public/stock with a small copy in public/stock/thumbs. */
function builtIn(
  id: string,
  category: StockPhoto['category'],
  file: string,
  title: string,
  author: string,
  width: number,
  height: number,
  license = 'CC0'
): StockPhoto {
  return {
    id,
    title,
    author,
    category,
    thumbUrl: `/stock/thumbs/${file}.jpg`,
    fullUrl: `/stock/${file}.jpg`,
    width,
    height,
    source: 'Wikimedia Commons',
    license,
  };
}

/** Sources are listed in public/stock/CREDITS.md. */
export const CURATED_STOCK_PHOTOS: StockPhoto[] = [
  builtIn('nature-1', 'Nature', 'moraine-lake', 'Mountains mirrored in a lake', 'Braxton Stuntz', 1920, 1277),
  builtIn('urban-1', 'Urban', 'bridge-night', 'Lit bridge at night', 'Will Langenberg', 1920, 1272),
  builtIn('portraits-1', 'Portraits', 'flower-crown', 'Flower crown portrait', 'Autumn Goodman', 1920, 1280),
  builtIn('textures-1', 'Textures', 'pale-stone', 'Pale stone surface', 'Jebulon', 1920, 1280),
  builtIn('tech-1', 'Tech', 'circuit-board', 'Circuit board close-up', 'Profpcde', 1920, 1440),
  builtIn('studio-1', 'Studio', 'rubber-plant', 'Rubber plant on white', 'Scott Webb', 1920, 1280),
  builtIn('food-1', 'Food', 'pouring-coffee', 'Pouring coffee', 'Nina Strehl', 1920, 1280),
  builtIn('cars-1', 'Cars', 'yellow-classic', 'Yellow classic sedan', 'Wolf Schram', 1920, 903),
  builtIn('space-1', 'Space', 'orion-nebula', 'Orion Nebula', 'NASA, ESA, M. Robberto', 1920, 1920, 'Public domain'),
  builtIn('abstract-1', 'Abstract', 'steel-wave', 'Rippled metal facade', 'Samuel Zeller', 1920, 1280),
  builtIn('nature-2', 'Nature', 'fern-waterfall', 'Waterfall through ferns', 'Steve Bittinger', 1920, 1280),
  builtIn('urban-2', 'Urban', 'harbour-skyline', 'Harbour skyline in cloud', 'Alex Wong', 1920, 1280),
  builtIn('portraits-2', 'Portraits', 'natural-light-face', 'Close portrait in daylight', 'William Stitt', 1920, 1281),
  builtIn('textures-2', 'Textures', 'cut-logs', 'Stacked cut logs', 'Sven Scheuermeier', 1920, 1280),
  builtIn('tech-2', 'Tech', 'white-desk', 'Laptop and lamp on a desk', 'Freddie Marriage', 1920, 1280),
  builtIn('studio-2', 'Studio', 'framed-print', 'Framed print on a shelf', 'Sylwia Pietruszka', 1920, 1282),
  builtIn('food-2', 'Food', 'rocket-pizza', 'Pizza with rocket leaves', 'Brenan Greene', 1920, 1280),
  builtIn('cars-2', 'Cars', 'pink-coupe', 'Pink coupe on grass', 'Demi Kwant', 1920, 1440),
  builtIn('space-2', 'Space', 'milky-way', 'Milky Way', 'Thom Schneider', 1920, 1280),
  builtIn('abstract-2', 'Abstract', 'paint-shapes', 'Painted shapes', 'Chris Barbalis', 1920, 1277),
  builtIn('nature-3', 'Nature', 'sea-sunset', 'Swimmer at sunset', 'Asaf R', 1920, 1394),
  builtIn('urban-3', 'Urban', 'curved-tower', 'Curved tower facade', 'Katherine McCormack', 1920, 1280),
  builtIn('portraits-3', 'Portraits', 'studio-man', 'Man on a grey backdrop', 'Foto Sushi', 1920, 1280),
  builtIn('textures-3', 'Textures', 'concrete-shadow', 'Concrete wall and shadow', 'Lindie Botes', 1920, 1280),
  builtIn('tech-3', 'Tech', 'laptop-plants', 'Laptop among plants', 'Farrel Nobel', 1920, 1200),
  builtIn('studio-3', 'Studio', 'flower-wall', 'Flowering vines on a wall', 'Judson Moore', 1920, 1280),
  builtIn('food-3', 'Food', 'cherry-bowl', 'Bowl of cherries', 'Iwona Łach', 1920, 1280),
  builtIn('cars-3', 'Cars', 'white-supercar', 'White sports car', 'Hans M', 1920, 1145),
  builtIn('space-3', 'Space', 'carina-nebula', 'Carina Nebula', 'NASA, ESA, N. Smith', 1920, 930, 'Public domain'),
  builtIn('abstract-3', 'Abstract', 'light-trails', 'Traffic light trails', 'Rula Sibai', 1920, 1134),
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

/** An online photo list that hasn't answered by then counts as failed. */
const ONLINE_TIMEOUT_MS = 15000;

/** Aborts with the caller's signal, or by itself once the time is up. */
function timeoutSignal(signal?: AbortSignal): { signal: AbortSignal; done: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ONLINE_TIMEOUT_MS);
  const forward = () => controller.abort();
  signal?.addEventListener('abort', forward, { once: true });
  if (signal?.aborted) controller.abort();
  return {
    signal: controller.signal,
    done: () => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', forward);
    },
  };
}

async function fetchPicsumBatch(page: number, limit = 20): Promise<StockPhoto[]> {
  const guard = timeoutSignal();
  let res: Response;
  try {
    res = await fetch(`https://picsum.photos/v2/list?page=${page}&limit=${limit}`, { signal: guard.signal });
  } finally {
    guard.done();
  }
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
    title: `Unsplash photo #${row.id}`,
    author: row.author || 'Unsplash photographer',
    source: 'Unsplash via Lorem Picsum',
    license: 'Unsplash License',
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
  const guard = timeoutSignal(signal);
  try {
    const photos = await searchWikimedia(query, { offset, limit, signal: guard.signal });
    return photos.map((photo) => ({ ...photo, category }));
  } finally {
    guard.done();
  }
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
  /** Photos whose preview didn't load after its automatic retries. */
  const [failedImages, setFailedImages] = useState<Record<string, true>>({});
  /** How many times each photo's preview was retried by hand. */
  const [retryRounds, setRetryRounds] = useState<Record<string, number>>({});
  /** Set when the online library couldn't be reached for the current list. */
  const [onlineError, setOnlineError] = useState<string | null>(null);
  const [searchNonce, setSearchNonce] = useState(0);
  /** Whether that error came from Refresh, which Retry then runs again. */
  const [refreshFailed, setRefreshFailed] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  /** Changes with the search or category, so a late response for the old list is dropped. */
  const feedRef = useRef(0);
  const emptyLoadsRef = useRef(0);
  const [autoStopped, setAutoStopped] = useState(false);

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

  // A new search or category starts its own endless list from the top.
  useEffect(() => {
    feedRef.current += 1;
    emptyLoadsRef.current = 0;
    setAutoStopped(false);
    setIsLoadingMore(false);
    setLivePage(1);
    scrollRef.current?.scrollTo?.(0, 0);
  }, [isOpen, searchQuery, selectedCategory]);

  // Online results for a typed search, or for a category with no built-in photos.
  useEffect(() => {
    if (!isOpen) return;
    const typed = searchQuery.trim();
    const hasBuiltIn =
      selectedCategory === 'All' || CURATED_STOCK_PHOTOS.some((p) => p.category === selectedCategory);
    const query = typed.length >= 2 ? typed : hasBuiltIn ? '' : CATEGORY_PHOTO_SEEDS[selectedCategory][0];

    setLiveResults([]);
    setOnlineError(null);
    setRefreshFailed(false);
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
        // The built-in photos stay usable; say why online results are missing.
        if (!controller.signal.aborted) {
          setOnlineError(
            typed
              ? `Online results for "${typed}" didn't load.`
              : `Online ${selectedCategory.toLowerCase()} photos didn't load.`
          );
        }
      } finally {
        if (!controller.signal.aborted) setIsSearchingOnline(false);
      }
    }, typed ? 400 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [isOpen, searchQuery, selectedCategory, searchNonce]);

  const markLoaded = useCallback((id: string) => {
    setFailedImages((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });
  }, []);

  const markFailed = useCallback((id: string) => {
    setFailedImages((prev) => (prev[id] ? prev : { ...prev, [id]: true }));
  }, []);

  /** Asks again for the given previews, each with a fresh request. */
  const retryPreviews = useCallback((ids: string[]) => {
    if (ids.length === 0) return;
    setRetryRounds((prev) => {
      const next = { ...prev };
      for (const id of ids) next[id] = (next[id] ?? 0) + 1;
      return next;
    });
    setFailedImages((prev) => {
      const next = { ...prev };
      for (const id of ids) delete next[id];
      return next;
    });
  }, []);

  const failedIds = useMemo(() => Object.keys(failedImages), [failedImages]);

  /** Retries everything that failed: previews, and the online list if it didn't load. */
  const retryEverything = useCallback(() => {
    retryPreviews(failedIds);
    if (onlineError) {
      setOnlineError(null);
      setSearchNonce((n) => n + 1);
    }
  }, [failedIds, onlineError, retryPreviews]);

  // When the connection comes back, try again without being asked.
  useEffect(() => {
    if (!isOpen) return;
    const handleOnline = () => retryEverything();
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [isOpen, retryEverything]);

  // Handle Refresh / Fetch Brand-New Batch (works for All, every Category, and Search)
  const handleRefreshPhotos = useCallback(async () => {
    setIsRefreshing(true);
    setFailedImages({});
    setRetryRounds({});
    setOnlineError(null);
    setRefreshFailed(false);
    feedRef.current += 1;
    emptyLoadsRef.current = 0;
    setAutoStopped(false);
    setIsLoadingMore(false);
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
      // Offline: shuffle the built-in photos so Refresh still shows something new.
      setLiveResults([]);
      setStatusMessage(null);
      setOnlineError("Fresh online photos didn't load, so these are the built-in ones.");
      setRefreshFailed(true);
    } finally {
      setIsRefreshing(false);
    }
  }, [selectedCategory, searchQuery, refreshCount]);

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

  // Appends the next page. Runs as the list is scrolled, and from the button below it.
  const handleLoadMorePhotos = useCallback(async () => {
    if (isLoadingMore) return;
    setIsLoadingMore(true);
    const feed = feedRef.current;
    const nextPage = livePage + 1;
    const showStatus = (message: string) => {
      setStatusMessage(message);
      setTimeout(() => setStatusMessage(null), 2500);
    };

    try {
      const query = searchQuery.trim();
      let more: StockPhoto[] = [];

      if (!query && selectedCategory === 'All') {
        more = await fetchPicsumBatch(nextPage, 20);
      } else if (query) {
        more = await fetchWikimediaBatch(query, (nextPage - 1) * 20, selectedCategory, 20);
      } else {
        // Walk through the category's topics, then go a page deeper into each.
        const seeds = CATEGORY_PHOTO_SEEDS[selectedCategory] || CATEGORY_PHOTO_SEEDS.All;
        const step = nextPage - 2 + refreshCount;
        const offset = Math.floor(step / seeds.length) * 20;
        more = await fetchWikimediaBatch(seeds[step % seeds.length], offset, selectedCategory, 20);
      }
      if (feed !== feedRef.current) return;

      const seen = new Set(displayedPhotos.map((p) => p.id));
      const unique = more.filter((p) => !seen.has(p.id));
      if (unique.length > 0) setLiveResults([...displayedPhotos, ...unique]);
      setLivePage(nextPage);

      // Stop asking by itself once the source keeps coming back empty.
      emptyLoadsRef.current = unique.length > 0 ? 0 : emptyLoadsRef.current + 1;
      if (emptyLoadsRef.current >= 3) {
        setAutoStopped(true);
        showStatus('No more photos for this search. Click Refresh to start over.');
      }
    } catch {
      if (feed !== feedRef.current) return;
      setAutoStopped(true);
      showStatus("More photos didn't load. Check your connection, then select Load more.");
    } finally {
      if (feed === feedRef.current) setIsLoadingMore(false);
    }
  }, [isLoadingMore, livePage, searchQuery, selectedCategory, refreshCount, displayedPhotos]);

  useEffect(() => {
    if (!isOpen || autoStopped || isLoadingMore || isSearchingOnline || isRefreshing) return;
    const sentinel = sentinelRef.current;
    if (!sentinel || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void handleLoadMorePhotos();
      },
      { root: scrollRef.current, rootMargin: '600px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [isOpen, autoStopped, isLoadingMore, isSearchingOnline, isRefreshing, handleLoadMorePhotos]);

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
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/75 backdrop-blur-xs p-2 sm:p-4 select-none touch-manipulation animate-backdrop-enter"
      onClick={() => openModal(null)}
    >
      <EscapeToCancel onEscape={() => openModal(null)} />
      <div
        onClick={(e) => e.stopPropagation()}
        className="bg-pea-darker border border-pea-border rounded-sm shadow-modal flex flex-col w-full max-w-5xl h-[90vh] sm:h-[85vh] overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 border-b border-pea-border bg-pea-darker shrink-0">
          <div className="flex items-center space-x-2">
            <ImageIcon size={15} className="text-pea-accent shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-xs font-semibold text-pea-bright">
                Stock photos
              </h2>
              <p className="text-ui-xs text-pea-muted">
                Search royalty-free photos. Open one as a project or add it as a layer.
              </p>
            </div>
          </div>
          <button
            onClick={() => openModal(null)}
            title="Close (Esc)"
            aria-label="Close"
            className="text-pea-text hover:text-pea-bright p-1 rounded-xs hover:bg-pea-panel cursor-pointer transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        {/* Search & Category Filter Toolbar */}
        <div className="p-3 border-b border-pea-border bg-pea-darkest/50 space-y-2.5 shrink-0">
          <div className="relative">
            <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-pea-text/60" />
            <input aria-label="Search photos"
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
                    setRetryRounds({});
                  }}
                  className={`px-2.5 py-1 rounded-xs text-xs font-medium transition-colors shrink-0 cursor-pointer touch-manipulation ${
                    selectedCategory === cat
                      ? 'bg-pea-accent text-pea-onAccent font-semibold'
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

        {/* Something didn't load: say what, and offer one tap to try again */}
        {(failedIds.length > 0 || onlineError) && (
          <div
            role="status"
            className="px-4 py-1.5 bg-pea-darkest border-b border-pea-border text-ui-xs text-pea-text flex items-center gap-2"
          >
            <WifiOff size={12} className="text-amber-400 shrink-0" aria-hidden="true" />
            <span className="flex-1 min-w-0 truncate">
              {[
                onlineError,
                failedIds.length > 0
                  ? `${failedIds.length} ${failedIds.length === 1 ? 'preview' : 'previews'} didn't load.`
                  : null,
              ]
                .filter(Boolean)
                .join(' ')}
            </span>
            <button
              type="button"
              onClick={() => {
                if (refreshFailed) {
                  retryPreviews(failedIds);
                  void handleRefreshPhotos();
                } else {
                  retryEverything();
                }
              }}
              className="shrink-0 inline-flex items-center gap-1 px-2 py-0.5 min-h-[26px] rounded-xs bg-pea-hover hover:bg-pea-active text-pea-bright font-medium cursor-pointer touch-manipulation"
            >
              <RotateCw size={11} aria-hidden="true" />
              <span>Retry</span>
            </button>
          </div>
        )}

        {/* Photo Grid View */}
        <div ref={scrollRef} className="p-3 sm:p-4 overflow-y-auto flex-1 custom-scrollbar min-h-[300px]">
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
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-3 gap-y-4">
              {displayedPhotos.map((photo) => {
                const isLoading = loadingPhotoId === photo.id;
                return (
                  <div
                    key={photo.id}
                    className="group relative flex flex-col min-w-0"
                  >
                    {/* Preview, which retries by itself before offering Retry */}
                    <StockThumb
                      key={`${photo.id}:${retryRounds[photo.id] ?? 0}`}
                      photo={photo}
                      round={retryRounds[photo.id] ?? 0}
                      onLoaded={markLoaded}
                      onFailed={markFailed}
                      onRetry={(id) => retryPreviews([id])}
                    >
                      {/* Loading Spinner Overlay */}
                      {isLoading && (
                        <div className="absolute inset-0 bg-black/70 flex flex-col items-center justify-center text-white space-y-1.5 z-10">
                          <Loader2 size={24} className="animate-spin text-pea-accent" />
                          <span className="text-ui-xs font-medium">Downloading...</span>
                        </div>
                      )}

                      {/* Desktop Hover Quick Action Bar */}
                      <div className="absolute inset-0 bg-linear-to-t from-black/85 via-black/30 to-transparent opacity-0 group-hover:opacity-100 [@media(hover:none)]:hidden transition-opacity flex flex-col justify-end p-2 gap-1.5 z-5">
                        <button
                          disabled={isLoading}
                          onClick={() => handleOpenAsProject(photo)}
                          className="w-full py-1.5 px-2 bg-pea-accent text-pea-onAccent rounded text-ui-xs font-medium flex items-center justify-center space-x-1 shadow-xs cursor-pointer disabled:opacity-50 touch-manipulation min-h-[32px]"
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
                    </StockThumb>

                    {/* Meta info & attribution */}
                    {(() => {
                      const attr = getPhotoAttribution(photo);
                      return (
                        <div className="pt-1.5 flex flex-col min-w-0">
                          <h3
                            className="text-xs font-medium text-pea-bright truncate"
                            title={`${photo.title}, ${photo.width} × ${photo.height} px`}
                          >
                            {photo.title}
                          </h3>
                          <p className="text-ui-xs text-pea-muted truncate" title={`${attr.source}, ${attr.license}`}>
                            {photo.authorUrl ? (
                              <a
                                href={photo.authorUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="hover:text-pea-bright hover:underline"
                              >
                                {photo.author}
                              </a>
                            ) : (
                              photo.author
                            )}
                            , {attr.license}
                          </p>

                          {/* Always-visible compact mobile buttons */}
                          <div className="flex sm:hidden [@media(hover:none)]:flex! items-center space-x-1 pt-2 mt-1 border-t border-pea-border/40">
                            <button
                              disabled={isLoading}
                              onClick={() => handleOpenAsProject(photo)}
                              className="flex-1 py-1 px-1.5 bg-pea-accent text-pea-onAccent rounded text-ui-xs font-medium flex items-center justify-center space-x-1 touch-manipulation min-h-[30px]"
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
          <div ref={sentinelRef} className="mt-5 mb-2 flex justify-center">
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
            className="dlg-btn"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
