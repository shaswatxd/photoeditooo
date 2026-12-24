import { useEffect, useState } from 'react';
import { loadTemplatePreview, renderTemplateThumbnailDataUrl, type ReadyTemplate } from '../../core/templates';

type Idle = (run: () => void) => void;

/** Waits for a moment when the browser has nothing else to draw. Safari has no idle callback. */
const whenIdle: Idle = (run) => {
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(run, { timeout: 400 });
  else window.setTimeout(run, 16);
};

/**
 * Card pictures by id. Drawing one means building the whole layered project, so they
 * are drawn one at a time, and the page can answer a click or a scroll in between.
 */
export function useThumbnails(items: readonly ReadyTemplate[]): Record<string, string> {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});

  useEffect(() => {
    let cancelled = false;
    const ready: ReadyTemplate[] = [];
    let drawing = false;

    const drawNext = () => {
      const item = ready.shift();
      if (cancelled || !item) {
        drawing = false;
        return;
      }
      const url = renderTemplateThumbnailDataUrl(item, 640, 480);
      if (url) setThumbs((prev) => ({ ...prev, [item.id]: url }));
      whenIdle(drawNext);
    };

    for (const item of items) {
      void loadTemplatePreview(item)
        .catch(() => undefined)
        .then(() => {
          if (cancelled) return;
          ready.push(item);
          if (drawing) return;
          drawing = true;
          whenIdle(drawNext);
        });
    }
    return () => {
      cancelled = true;
    };
  }, [items]);

  return thumbs;
}
