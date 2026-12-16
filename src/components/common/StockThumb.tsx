import React, { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Image as ImageIcon, RotateCw } from 'lucide-react';
import { previewCandidates } from '../../utils/imageRetry';

/** A preview still loading this long after it came into view counts as stuck. */
const STALL_MS = 12000;
/** Short pause before an automatic retry, so a busy server isn't asked again at once. */
const RETRY_PAUSE_MS = 1200;

interface StockThumbProps {
  photo: { id: string; title: string; thumbUrl: string; fullUrl: string };
  /** How many times the person has asked to retry this photo. */
  round: number;
  onLoaded: (id: string) => void;
  onFailed: (id: string) => void;
  onRetry: (id: string) => void;
  /** Overlays drawn over the preview, such as the card's actions. */
  children?: React.ReactNode;
}

/**
 * A stock photo preview that recovers by itself: a preview that errors or stalls is asked
 * for again with a fresh request, then from its full-size copy, before the card offers Retry.
 */
export const StockThumb: React.FC<StockThumbProps> = ({ photo, round, onLoaded, onFailed, onRetry, children }) => {
  const sources = useMemo(() => previewCandidates(photo, round), [photo, round]);
  const [index, setIndex] = useState(0);
  const [status, setStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const [visible, setVisible] = useState(typeof IntersectionObserver === 'undefined');
  const boxRef = useRef<HTMLDivElement>(null);
  const pauseRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Stall timing starts once the card is on screen, since lazy previews wait until then.
  useEffect(() => {
    const box = boxRef.current;
    if (visible || !box || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [visible]);

  useEffect(() => () => {
    if (pauseRef.current) clearTimeout(pauseRef.current);
  }, []);

  const advance = () => {
    if (index + 1 < sources.length) {
      if (pauseRef.current) clearTimeout(pauseRef.current);
      pauseRef.current = setTimeout(() => setIndex((i) => i + 1), RETRY_PAUSE_MS);
    } else {
      setStatus('failed');
      onFailed(photo.id);
    }
  };
  const onStall = useEffectEvent(() => advance());

  useEffect(() => {
    if (!visible || status !== 'loading') return;
    const timer = setTimeout(() => onStall(), STALL_MS);
    return () => clearTimeout(timer);
  }, [visible, status, index]);

  const loaded = status === 'loaded';

  return (
    <div
      ref={boxRef}
      className={`relative aspect-3/2 w-full rounded-md bg-pea-dark overflow-hidden flex items-center justify-center ${
        status === 'loading' ? 'animate-pulse' : ''
      }`}
    >
      {status === 'failed' ? (
        <div className="w-full h-full flex flex-col items-center justify-center p-2 text-center bg-pea-darkest text-pea-text/80 select-none gap-1">
          <div className="w-8 h-8 rounded-full bg-pea-darker border border-pea-border flex items-center justify-center text-pea-accent">
            <ImageIcon size={15} aria-hidden="true" />
          </div>
          <span className="text-ui-xs text-pea-bright font-medium line-clamp-1 px-1">{photo.title}</span>
          <span className="text-ui-xs text-pea-muted">Preview didn't load</span>
          <button
            type="button"
            onClick={() => onRetry(photo.id)}
            className="mt-0.5 inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-xs bg-pea-hover hover:bg-pea-active text-ui-xs text-pea-bright cursor-pointer touch-manipulation"
          >
            <RotateCw size={11} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : (
        <img
          key={sources[index]}
          src={sources[index]}
          alt={photo.title}
          decoding="async"
          loading="lazy"
          onLoad={() => {
            setStatus('loaded');
            onLoaded(photo.id);
          }}
          onError={() => advance()}
          ref={(el) => {
            // A cached preview can finish before React attaches onLoad.
            if (el?.complete && el.naturalWidth > 0 && status !== 'loaded') {
              setStatus('loaded');
              onLoaded(photo.id);
            }
          }}
          className={`w-full h-full object-cover transition-opacity duration-300 ${loaded ? 'opacity-100' : 'opacity-0'}`}
        />
      )}
      {children}
    </div>
  );
};
