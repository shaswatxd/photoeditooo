/**
 * The element the document is drawn in, shared by the store and the view
 * animation so every "fit on screen" measures the same box. Before this, the
 * store guessed the view from the window size (window minus 340 × 120 px),
 * so a fit after Canvas size, Image size, undo or a template landed at a
 * smaller zoom and off-centre whenever the side panels were not exactly that wide.
 */

let viewportElement: HTMLElement | null = null;

export function setViewportElement(el: HTMLElement | null): void {
  viewportElement = el;
}

export function getViewportElement(): HTMLElement | null {
  return viewportElement;
}

/** The view's size in CSS pixels; a guess from the window when it is not on screen yet. */
export function measureViewport(): { w: number; h: number } {
  const rect = viewportElement?.getBoundingClientRect();
  if (rect && rect.width > 0 && rect.height > 0) return { w: rect.width, h: rect.height };
  const hasWindow = typeof window !== 'undefined';
  const narrow = hasWindow && window.innerWidth < 768;
  return {
    w: hasWindow ? window.innerWidth - (narrow ? 36 : 340) : 1000,
    h: hasWindow ? window.innerHeight - (narrow ? 136 : 120) : 700,
  };
}
