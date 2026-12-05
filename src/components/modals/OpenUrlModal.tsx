import React, { useState, useEffect, useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { detectUrlPlatform, normalizeUrlInput, extractKeywordsFromUrl, layerNameFromUrl } from '../../core/io/urlInput';
import { ImageLoader } from '../../core/io/ImageLoader';
import { placeLayerOnCanvas } from '../../core/io/placeLayer';
import { notify } from '../common/ToastContainer';
import {
  Globe,
  X,
  Clipboard,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Image as ImageIcon,
  FolderOpen,
  Search,
  ArrowRight,
  Layers,
  FilePlus,
  ShieldCheck,
  Info,
} from 'lucide-react';

interface OpenUrlModalProps {
  onOpenUrl: (url: string) => Promise<void>;
  onOpenFile?: () => void;
}

const SAMPLE_URLS = [
  {
    label: 'Unsplash 4K Direct',
    url: 'https://images.unsplash.com/photo-1506744038136-46273834b3fb?auto=format&fit=crop&w=1920&q=85',
  },
  {
    label: 'Wikimedia Commons',
    url: 'https://commons.wikimedia.org/wiki/File:Mount_Hood_reflected_in_Mirror_Lake,_Oregon.jpg',
  },
  {
    label: 'Pexels Page Link',
    url: 'https://www.pexels.com/photo/scenic-view-of-mountain-lake-414612/',
  },
];

export const OpenUrlModal: React.FC<OpenUrlModalProps> = ({ onOpenUrl, onOpenFile }) => {
  const modalOpen = useEditorStore((state) => state.modalOpen);
  const openModal = useEditorStore((state) => state.openModal);
  const hasDocument = useEditorStore((state) => state.hasDocument);
  const addLayer = useEditorStore((state) => state.addLayer);
  const setActiveTool = useEditorStore((state) => state.setActiveTool);
  const setStockPhotosInitialQuery = useEditorStore((state) => state.setStockPhotosInitialQuery);

  const [inputUrl, setInputUrl] = useState('');
  const [importMode, setImportMode] = useState<'new-project' | 'insert-layer'>('new-project');
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [copiedNotification, setCopiedNotification] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const isOpen = modalOpen === 'open-url';

  useEffect(() => {
    if (isOpen) {
      setInputUrl('');
      setErrorMessage(null);
      setLoading(false);
      setImportMode(hasDocument ? 'insert-layer' : 'new-project');
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen, hasDocument]);

  if (!isOpen) return null;

  const handleClose = () => {
    if (loading) return;
    openModal(null);
  };

  const detected = inputUrl.trim() ? detectUrlPlatform(inputUrl.trim()) : null;
  const suggestedKeyword = inputUrl.trim() ? extractKeywordsFromUrl(inputUrl.trim()) : '';

  const handlePasteClipboard = async () => {
    try {
      if (navigator.clipboard?.readText) {
        const text = await navigator.clipboard.readText();
        if (text?.trim()) {
          setInputUrl(text.trim());
          setErrorMessage(null);
          setCopiedNotification(true);
          setTimeout(() => setCopiedNotification(false), 2000);
        }
      }
    } catch {
      // Browser permissions or clipboard read unavailable
    }
  };

  const handleSearchKeywordInStock = (keyword: string) => {
    if (!keyword) {
      openModal('stock-photos');
      return;
    }
    setStockPhotosInitialQuery(keyword);
    openModal('stock-photos');
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const raw = inputUrl.trim();
    if (!raw || loading) return;

    const normalized = normalizeUrlInput(raw);
    if (!normalized) {
      setErrorMessage('Please enter a valid URL (starting with https:// or http://)');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      if (hasDocument && importMode === 'insert-layer') {
        const loaded = await ImageLoader.loadUrlToLayer(normalized, layerNameFromUrl(normalized));
        const { document: target } = useEditorStore.getState();
        const layer = placeLayerOnCanvas(loaded, target.width, target.height);
        addLayer(layer);
        setActiveTool('move');
        notify(`Inserted "${layer.name}" from URL as layer`, 'success');
      } else {
        await onOpenUrl(normalized);
      }
      openModal(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (/bot protection|only answers a real browser|requires a real browser/i.test(msg)) {
        setErrorMessage(
          'This host requires an interactive browser session (Cloudflare / Turnstile challenge).'
        );
      } else if (/404|not a reachable image/i.test(msg)) {
        setErrorMessage(
          'Image not found at that URL (404). Verify the link or paste the image directly with Ctrl+V.'
        );
      } else if (/CORS|access control|cross-origin/i.test(msg)) {
        setErrorMessage(
          'The host blocked external cross-origin access.'
        );
      } else {
        setErrorMessage(msg || 'Could not load image from this URL.');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape' && !loading) {
      e.preventDefault();
      handleClose();
    }
  };

  const handleSwitchToStock = () => {
    openModal('stock-photos');
  };

  const handleSwitchToLocalFile = () => {
    handleClose();
    onOpenFile?.();
  };

  return (
    <div
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 backdrop-blur-xs p-4 select-none animate-in fade-in duration-150"
      onKeyDown={handleKeyDown}
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="open-url-title"
        className="w-full max-w-lg bg-pea-panel border border-pea-border rounded-xs shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95 duration-150"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2 text-sky-400 font-medium text-xs sm:text-sm">
            <Globe size={15} />
            <span id="open-url-title" className="text-pea-bright font-semibold">
              Open Image from URL
            </span>
            <span className="inline-flex items-center space-x-1 text-ui-xs px-2 py-0.5 rounded-xs bg-pea-darkest text-pea-text/80 border border-pea-border font-normal">
              <ShieldCheck size={11} className="text-sky-400" />
              <span>Same-Origin Smart Proxy</span>
            </span>
          </div>
          <button
            onClick={handleClose}
            disabled={loading}
            aria-label="Close dialog"
            className="text-pea-text hover:text-white p-1 rounded-xs transition-colors cursor-pointer disabled:opacity-40"
          >
            <X size={15} />
          </button>
        </div>

        {/* Content Body */}
        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="url-input" className="text-xs text-pea-text font-medium">
                Direct Image URL, CDN Link, or Webpage Address:
              </label>
              <button
                type="button"
                onClick={handlePasteClipboard}
                className="text-ui-xs text-sky-400 hover:text-sky-300 flex items-center space-x-1 cursor-pointer transition-colors"
                title="Paste from clipboard"
              >
                <Clipboard size={12} />
                <span>{copiedNotification ? 'Pasted' : 'Paste from clipboard'}</span>
              </button>
            </div>

            <div className="relative">
              <input
                id="url-input"
                ref={inputRef}
                type="text"
                value={inputUrl}
                onChange={(e) => {
                  setInputUrl(e.target.value);
                  setErrorMessage(null);
                }}
                disabled={loading}
                placeholder="Paste an image or page link (https://...)"
                className="w-full pl-3 pr-8 py-2 bg-pea-darkest border border-pea-border focus:border-sky-500 rounded-xs text-xs text-pea-bright placeholder:text-pea-text/40 outline-hidden font-mono transition-colors"
              />
              {inputUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setInputUrl('');
                    setErrorMessage(null);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-pea-text/50 hover:text-pea-text cursor-pointer p-0.5"
                  title="Clear input"
                >
                  <X size={13} />
                </button>
              )}
            </div>

            {/* Quick Sample URLs */}
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              <span className="text-ui-xs text-pea-text/50">Try sample:</span>
              {SAMPLE_URLS.map((sample) => (
                <button
                  key={sample.label}
                  type="button"
                  onClick={() => {
                    setInputUrl(sample.url);
                    setErrorMessage(null);
                  }}
                  className="px-2 py-0.5 rounded-2xs bg-pea-darkest hover:bg-pea-hover border border-pea-border/70 text-ui-xs text-pea-text hover:text-pea-bright transition-colors cursor-pointer"
                >
                  {sample.label}
                </button>
              ))}
            </div>

            {/* Smart Platform Detection Badge */}
            {detected && (
              <div className="flex flex-col space-y-1.5 pt-1 text-ui-xs animate-in fade-in duration-100">
                <div className="flex items-center space-x-2">
                  <span
                    className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-xs border text-ui-xs font-medium ${
                      detected.isDirectImage
                        ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-300'
                        : 'bg-sky-950/50 border-sky-500/40 text-sky-300'
                    }`}
                  >
                    <CheckCircle2 size={11} className={detected.isDirectImage ? 'text-emerald-400' : 'text-sky-400'} />
                    <span>{detected.label}</span>
                  </span>
                  {detected.tip && (
                    <span className="text-pea-text/70 truncate text-ui-xs">{detected.tip}</span>
                  )}
                </div>
                {detected.unwrappedUrl !== inputUrl.trim() && (
                  <div className="text-ui-xs font-mono text-pea-text/60 truncate bg-pea-darkest/70 px-2 py-1 rounded-2xs border border-pea-border/50">
                    Resolved: {detected.unwrappedUrl}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Target Import Mode (when a document is already open) */}
          {hasDocument && (
            <div className="flex items-center justify-between bg-pea-darkest/80 border border-pea-border rounded-xs p-2 text-xs">
              <span className="text-pea-text/80 text-ui-xs font-medium">Import destination:</span>
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => setImportMode('insert-layer')}
                  className={`flex items-center space-x-1 px-2.5 py-1 rounded-2xs text-ui-xs font-medium transition-colors cursor-pointer ${
                    importMode === 'insert-layer'
                      ? 'bg-pea-accent text-white'
                      : 'bg-pea-panel text-pea-text hover:text-pea-bright border border-pea-border'
                  }`}
                >
                  <Layers size={11} />
                  <span>Insert as Layer</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImportMode('new-project')}
                  className={`flex items-center space-x-1 px-2.5 py-1 rounded-2xs text-ui-xs font-medium transition-colors cursor-pointer ${
                    importMode === 'new-project'
                      ? 'bg-pea-accent text-white'
                      : 'bg-pea-panel text-pea-text hover:text-pea-bright border border-pea-border'
                  }`}
                >
                  <FilePlus size={11} />
                  <span>New Project Tab</span>
                </button>
              </div>
            </div>
          )}

          {/* Inline Error & Smart Recovery Card */}
          {errorMessage && (
            <div className="bg-red-950/40 border border-red-500/40 rounded-xs p-3 space-y-2.5 text-xs animate-in fade-in duration-150">
              <div className="flex items-start space-x-2 text-red-300">
                <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-400" />
                <div className="space-y-1">
                  <div className="font-semibold text-red-200">Could not fetch image directly</div>
                  <div className="text-ui-xs text-red-300/90 leading-relaxed">{errorMessage}</div>
                </div>
              </div>

              {/* 3 Fast Solutions */}
              <div className="pt-1 border-t border-red-500/20 text-ui-xs space-y-1.5 text-pea-text/90">
                <div className="font-medium text-pea-bright text-ui-xs">Alternative Ways to Open This Image:</div>
                <div className="flex items-start space-x-1.5">
                  <span className="font-bold text-sky-400">1.</span>
                  <span>
                    <strong className="text-pea-bright">Copy &amp; Paste:</strong> Right-click the image in your browser, choose{' '}
                    <code className="text-sky-300 bg-pea-darkest px-1 py-0.5 rounded-2xs">Copy image</code>, and press{' '}
                    <code className="text-sky-300 bg-pea-darkest px-1 py-0.5 rounded-2xs">Ctrl+V</code> on the canvas.
                  </span>
                </div>
                <div className="flex items-start space-x-1.5">
                  <span className="font-bold text-sky-400">2.</span>
                  <span>
                    <strong className="text-pea-bright">Direct Image Address:</strong> Right-click the photo and choose{' '}
                    <code className="text-sky-300 bg-pea-darkest px-1 py-0.5 rounded-2xs">Copy image address</code> instead of the page URL.
                  </span>
                </div>
              </div>

              {/* Quick Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {suggestedKeyword ? (
                  <button
                    type="button"
                    onClick={() => handleSearchKeywordInStock(suggestedKeyword)}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-pea-accent hover:bg-blue-500 text-white font-medium rounded-xs text-ui-xs transition-colors cursor-pointer"
                  >
                    <Search size={11} />
                    <span>Search &ldquo;{suggestedKeyword}&rdquo; in Stock Photos</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSwitchToStock}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-pea-accent hover:bg-blue-500 text-white font-medium rounded-xs text-ui-xs transition-colors cursor-pointer"
                  >
                    <Search size={11} />
                    <span>Browse Stock Photos</span>
                  </button>
                )}
                {onOpenFile && (
                  <button
                    type="button"
                    onClick={handleSwitchToLocalFile}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-ui-xs transition-colors cursor-pointer"
                  >
                    <FolderOpen size={11} />
                    <span>Open from Computer</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Stock Photos Shortcut Banner */}
          {!errorMessage && (
            <div className="bg-pea-darker border border-pea-border rounded-xs p-2.5 flex items-center justify-between space-x-3">
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="p-1.5 rounded-xs bg-pea-darkest border border-pea-border text-sky-400 shrink-0">
                  <ImageIcon size={14} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-medium text-pea-bright">
                    Built-in Royalty-Free Stock Library
                  </div>
                  <div className="text-ui-xs text-pea-text/60">
                    Search high-resolution photography &amp; studio textures with 1-click import
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSwitchToStock}
                className="shrink-0 flex items-center space-x-1 px-2.5 py-1.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright font-medium rounded-xs text-xs transition-colors cursor-pointer"
              >
                <span>Stock Photos</span>
                <ArrowRight size={11} />
              </button>
            </div>
          )}

          {/* Technical Note Footer */}
          <div className="flex items-start space-x-2 text-ui-xs text-pea-text/60 leading-normal bg-pea-darkest/50 p-2.5 rounded-xs border border-pea-border/40">
            <Info size={13} className="text-sky-400 shrink-0 mt-0.5" />
            <span>
              Supports direct image links, hotlink-protected CDNs (Pinterest, Pexels, Pixabay, Imgur, Wikimedia, GitHub, Drive, Dropbox), and automatic OpenGraph image extraction from web pages. You can also paste any copied image directly with <code className="text-sky-300">Ctrl+V</code>.
            </span>
          </div>

          {/* Dialog Action Buttons */}
          <div className="flex items-center justify-end space-x-2 pt-2 border-t border-pea-border">
            <button
              type="button"
              onClick={handleClose}
              disabled={loading}
              className="px-3.5 py-1.5 rounded-xs bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white text-xs transition-colors cursor-pointer font-medium disabled:opacity-40"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading || !inputUrl.trim()}
              className="px-4 py-1.5 rounded-xs bg-pea-accent hover:bg-blue-500 disabled:opacity-50 text-white text-xs transition-all cursor-pointer font-semibold shadow-xs flex items-center space-x-1.5 disabled:cursor-not-allowed"
            >
              {loading && <Loader2 size={13} className="animate-spin text-white" />}
              <span>
                {loading
                  ? 'Fetching Image...'
                  : hasDocument && importMode === 'insert-layer'
                  ? 'Insert as Layer'
                  : 'Open Image'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
