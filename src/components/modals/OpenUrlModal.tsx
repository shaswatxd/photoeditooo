import React, { useState, useEffect, useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { detectUrlPlatform, normalizeUrlInput, extractKeywordsFromUrl } from '../../core/io/urlInput';
import {
  Globe,
  X,
  Clipboard,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Image as ImageIcon,
  FolderOpen,
  Sparkles,
  ArrowRight,
} from 'lucide-react';

interface OpenUrlModalProps {
  onOpenUrl: (url: string) => Promise<void>;
  onOpenFile?: () => void;
}

export const OpenUrlModal: React.FC<OpenUrlModalProps> = ({ onOpenUrl, onOpenFile }) => {
  const modalOpen = useEditorStore((state) => state.modalOpen);
  const openModal = useEditorStore((state) => state.openModal);
  const setStockPhotosInitialQuery = useEditorStore((state) => state.setStockPhotosInitialQuery);

  const [inputUrl, setInputUrl] = useState('');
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
      setTimeout(() => inputRef.current?.focus(), 50);
    }
  }, [isOpen]);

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

    // Check if user entered an Unsplash webpage link (which blocks datacenter downloads)
    if (detected?.platform === 'unsplash' && !detected.isDirectImage) {
      setErrorMessage(
        'Unsplash webpage links cannot be downloaded directly by external apps due to Unsplash security. Right-click the photo on Unsplash, select "Copy image", then press Ctrl+V directly on PhotoEditooo — or search for it below!'
      );
      return;
    }

    const normalized = normalizeUrlInput(raw);
    if (!normalized) {
      setErrorMessage('Please enter a valid URL (starting with https:// or http://)');
      return;
    }

    setLoading(true);
    setErrorMessage(null);

    try {
      await onOpenUrl(normalized);
      openModal(null);
    } catch (err: any) {
      const msg = String(err?.message || '');
      if (/bot protection|only answers a real browser|requires browser/i.test(msg)) {
        setErrorMessage(
          'This host uses bot protection and blocks automated server downloads.'
        );
      } else if (/404|not a reachable image/i.test(msg)) {
        setErrorMessage(
          'Image not found at that URL (404). If you copied a webpage address, copy the direct image link or press Ctrl+V.'
        );
      } else if (/CORS|access control|cross-origin/i.test(msg)) {
        setErrorMessage(
          'The host blocked external cross-origin access (CORS).'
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
            <Globe size={16} />
            <span id="open-url-title" className="text-pea-bright font-semibold">
              Open Image from URL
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
        <form onSubmit={handleSubmit} className="p-4 space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label htmlFor="url-input" className="text-xs text-pea-text font-medium">
                Paste Image Address or Webpage Link:
              </label>
              <button
                type="button"
                onClick={handlePasteClipboard}
                className="text-[11px] text-sky-400 hover:text-sky-300 flex items-center space-x-1 cursor-pointer transition-colors"
                title="Paste from clipboard"
              >
                <Clipboard size={12} />
                <span>{copiedNotification ? 'Pasted!' : 'Paste from clipboard'}</span>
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
                placeholder="https://images.unsplash.com/... or pexels, imgur, wikimedia, etc."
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

            {/* Smart Platform Detection Badge */}
            {detected && (
              <div className="flex flex-col space-y-1.5 pt-1 text-[11px] animate-in fade-in duration-100">
                <div className="flex items-center space-x-2">
                  <span
                    className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded-full border text-[11px] font-medium ${
                      detected.isDirectImage
                        ? 'bg-emerald-950/60 border-emerald-500/40 text-emerald-300'
                        : 'bg-amber-950/60 border-amber-500/40 text-amber-300'
                    }`}
                  >
                    {detected.isDirectImage ? (
                      <CheckCircle2 size={12} className="text-emerald-400" />
                    ) : (
                      <AlertTriangle size={12} className="text-amber-400" />
                    )}
                    <span>{detected.label} detected</span>
                  </span>
                  {detected.tip && (
                    <span className="text-pea-text/70 truncate text-[10px]">{detected.tip}</span>
                  )}
                </div>

                {/* Unsplash Webpage Special Guidance Banner */}
                {detected.platform === 'unsplash' && !detected.isDirectImage && (
                  <div className="bg-amber-950/40 border border-amber-500/40 rounded-xs p-2.5 space-y-2 text-xs text-amber-200 mt-1">
                    <div className="flex items-center space-x-1.5 font-semibold text-amber-300">
                      <AlertTriangle size={14} className="text-amber-400 shrink-0" />
                      <span>Unsplash Webpage Link Detected</span>
                    </div>
                    <p className="text-[11px] text-amber-200/90 leading-relaxed">
                      Unsplash webpage links cannot be downloaded directly by external apps due to Unsplash security.
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-0.5">
                      {suggestedKeyword && (
                        <button
                          type="button"
                          onClick={() => handleSearchKeywordInStock(suggestedKeyword)}
                          className="inline-flex items-center space-x-1 px-2.5 py-1 bg-emerald-700/90 hover:bg-emerald-600 text-white rounded-xs text-[11px] font-medium transition-colors cursor-pointer shadow-xs"
                        >
                          <Sparkles size={11} />
                          <span>Search &quot;{suggestedKeyword}&quot; in Free Stock Photos</span>
                        </button>
                      )}
                      <span className="text-[11px] text-amber-300/80">
                        Or in Unsplash: right-click photo &gt; <strong>Copy image</strong> &gt; press <strong>Ctrl+V</strong> here!
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Inline Error & Smart Recovery Card */}
          {errorMessage && (
            <div className="bg-red-950/40 border border-red-500/40 rounded-xs p-3 space-y-2.5 text-xs animate-in fade-in duration-150">
              <div className="flex items-start space-x-2 text-red-300">
                <AlertTriangle size={15} className="shrink-0 mt-0.5 text-red-400" />
                <div className="space-y-1">
                  <div className="font-semibold text-red-200">Could not fetch image directly</div>
                  <div className="text-[11px] text-red-300/90 leading-relaxed">{errorMessage}</div>
                </div>
              </div>

              {/* 3 Fast Solutions */}
              <div className="pt-1 border-t border-red-500/20 text-[11px] space-y-1.5 text-pea-text/90">
                <div className="font-medium text-pea-bright text-[11px]">3 Easy Ways to Open This Photo:</div>
                <div className="flex items-start space-x-1.5">
                  <span className="font-bold text-sky-400">1.</span>
                  <span>
                    <strong className="text-pea-bright">Copy &amp; Paste (Fastest):</strong> In your browser, right-click the photo, select{' '}
                    <code className="text-sky-300 bg-pea-darkest px-1 py-0.5 rounded-2xs">Copy image</code>, then press{' '}
                    <code className="text-sky-300 bg-pea-darkest px-1 py-0.5 rounded-2xs">Ctrl+V</code> here!
                  </span>
                </div>
                <div className="flex items-start space-x-1.5">
                  <span className="font-bold text-sky-400">2.</span>
                  <span>
                    <strong className="text-pea-bright">Free Stock:</strong> Search millions of copyright-free photos with 1-click insert below.
                  </span>
                </div>
                <div className="flex items-start space-x-1.5">
                  <span className="font-bold text-sky-400">3.</span>
                  <span>
                    <strong className="text-pea-bright">Download File:</strong> Save image to computer and click &quot;Open from Computer&quot;.
                  </span>
                </div>
              </div>

              {/* Quick Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {suggestedKeyword ? (
                  <button
                    type="button"
                    onClick={() => handleSearchKeywordInStock(suggestedKeyword)}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-emerald-700/80 hover:bg-emerald-600 text-white font-medium rounded-xs text-[11px] transition-colors cursor-pointer"
                  >
                    <Sparkles size={12} />
                    <span>Search &quot;{suggestedKeyword}&quot; in Stock Photos</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleSwitchToStock}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-emerald-700/80 hover:bg-emerald-600 text-white font-medium rounded-xs text-[11px] transition-colors cursor-pointer"
                  >
                    <Sparkles size={12} />
                    <span>Search Free Stock Photos</span>
                  </button>
                )}
                {onOpenFile && (
                  <button
                    type="button"
                    onClick={handleSwitchToLocalFile}
                    className="inline-flex items-center space-x-1 px-2.5 py-1 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-[11px] transition-colors cursor-pointer"
                  >
                    <FolderOpen size={12} />
                    <span>Open from Computer</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Stock Photos Shortcut Banner */}
          {!errorMessage && (!detected || detected.platform !== 'unsplash' || detected.isDirectImage) && (
            <div className="bg-gradient-to-r from-emerald-950/40 to-teal-950/40 border border-emerald-500/30 rounded-xs p-3 flex items-center justify-between space-x-3">
              <div className="flex items-center space-x-2.5 min-w-0">
                <div className="p-1.5 rounded-xs bg-emerald-500/20 text-emerald-300 shrink-0">
                  <ImageIcon size={16} />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-emerald-200 truncate">
                    Looking for free high-res photos?
                  </div>
                  <div className="text-[10px] text-emerald-300/70 truncate">
                    Search Nature, Urban, Portraits &amp; Tech with 1-click loading.
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleSwitchToStock}
                className="shrink-0 flex items-center space-x-1 px-2.5 py-1.5 bg-emerald-600/80 hover:bg-emerald-500 text-white font-medium rounded-xs text-xs transition-colors cursor-pointer shadow-xs"
              >
                <span>Stock Photos</span>
                <ArrowRight size={12} />
              </button>
            </div>
          )}

          {/* Quick Tip Footer */}
          <div className="text-[11px] text-pea-text/60 leading-normal bg-pea-darkest/50 p-2.5 rounded-xs border border-pea-border/40">
            💡 <strong className="text-pea-text/80">Pro tip:</strong> You don&apos;t even need a URL! You can copy any picture from any website or app (<code className="text-sky-300">Ctrl+C</code>) and paste it straight onto PhotoEditooo with <code className="text-sky-300">Ctrl+V</code>.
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
              className="px-4 py-1.5 rounded-xs bg-sky-600 hover:bg-sky-500 disabled:bg-sky-600/50 text-white text-xs transition-all cursor-pointer font-semibold shadow-xs flex items-center space-x-1.5 disabled:cursor-not-allowed"
            >
              {loading && <Loader2 size={13} className="animate-spin text-white" />}
              <span>{loading ? 'Fetching Image...' : 'Load Image'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
