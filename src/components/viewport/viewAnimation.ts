/**
 * Animated zoom and pan for the document view. Every zoom control (wheel,
 * +/− buttons, menus, keys, Fit, Actual size) goes through here, so they all
 * ease the same way and zoom around a sensible point: the pointer for the
 * wheel, the middle of the view otherwise. Pinch zoom stays direct.
 */
import { useEditorStore } from '../../store/useEditorStore';
import type { Point } from '../../types/editor';

export const MIN_VIEW_ZOOM = 0.05;
export const MAX_VIEW_ZOOM = 15;
const DURATION_MS = 170;

let viewport: HTMLElement | null = null;
let frame: number | null = null;
/** Where the running animation is heading, so quick wheel turns add up. */
let heading: { zoom: number; pan: Point } | null = null;

/** The element the document is drawn in; used for its size and middle. */
export function registerViewport(el: HTMLElement | null): void {
  viewport = el;
}

function viewSize(): { w: number; h: number } {
  const rect = viewport?.getBoundingClientRect();
  if (rect && rect.width > 0 && rect.height > 0) return { w: rect.width, h: rect.height };
  const narrow = typeof window !== 'undefined' && window.innerWidth < 768;
  return {
    w: typeof window !== 'undefined' ? window.innerWidth - (narrow ? 36 : 340) : 1000,
    h: typeof window !== 'undefined' ? window.innerHeight - (narrow ? 136 : 120) : 700,
  };
}

const clampZoom = (z: number) => Math.max(MIN_VIEW_ZOOM, Math.min(MAX_VIEW_ZOOM, z));

function reducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : true;
}

function apply(zoom: number, pan: Point): void {
  useEditorStore.setState((state) => ({
    zoom,
    pan,
    document: { ...state.document, zoom, pan },
  }));
}

/** Stops a running animation where it is (e.g. when the user starts to pan). */
export function stopViewAnimation(): void {
  if (frame !== null) cancelAnimationFrame(frame);
  frame = null;
  heading = null;
}

/**
 * Eases the view to `zoom`. With `anchor` (a point in the view, in CSS px) the
 * document point under it stays put the whole way; otherwise `pan` is eased too.
 */
function animate(zoom: number, pan: Point, anchor?: Point): void {
  const start = useEditorStore.getState();
  const z0 = start.zoom;
  const p0 = start.pan;
  const docAnchor = anchor ? { x: (anchor.x - p0.x) / z0, y: (anchor.y - p0.y) / z0 } : null;
  stopViewAnimation();
  if (reducedMotion() || typeof requestAnimationFrame !== 'function') {
    apply(zoom, pan);
    return;
  }
  heading = { zoom, pan };
  const t0 = performance.now();
  const step = () => {
    // Read the same clock as t0. A frame's own timestamp can be earlier than
    // t0, and on some browsers far earlier, which sent the zoom to 0% or
    // Infinity% for a moment.
    const t = Math.min(1, Math.max(0, (performance.now() - t0) / DURATION_MS));
    const e = 1 - (1 - t) ** 3;
    // Zoom moves evenly in ratio terms, so zooming in and out feel the same.
    const z = z0 * (zoom / z0) ** e;
    const p = docAnchor && anchor
      ? { x: anchor.x - docAnchor.x * z, y: anchor.y - docAnchor.y * z }
      : { x: p0.x + (pan.x - p0.x) * e, y: p0.y + (pan.y - p0.y) * e };
    apply(z, t < 1 ? p : pan);
    if (t < 1) frame = requestAnimationFrame(step);
    else {
      frame = null;
      heading = null;
    }
  };
  frame = requestAnimationFrame(step);
}

/** Zooms to `zoom` keeping the document point at `anchor` (view CSS px) in place. */
export function zoomViewAt(zoom: number, anchor: Point): void {
  const st = useEditorStore.getState();
  const z = clampZoom(zoom);
  const doc = { x: (anchor.x - st.pan.x) / st.zoom, y: (anchor.y - st.pan.y) / st.zoom };
  animate(z, { x: anchor.x - doc.x * z, y: anchor.y - doc.y * z }, anchor);
}

/** The zoom the view is heading to: the current one when nothing is animating. */
export function targetViewZoom(): number {
  return heading?.zoom ?? useEditorStore.getState().zoom;
}

/** Zooms by `factor` around the middle of the view. */
export function zoomViewBy(factor: number): void {
  const { w, h } = viewSize();
  zoomViewAt(targetViewZoom() * factor, { x: w / 2, y: h / 2 });
}

/** Zooms to an exact level (e.g. 100%) around the middle of the view. */
export function zoomViewTo(zoom: number): void {
  const { w, h } = viewSize();
  zoomViewAt(zoom, { x: w / 2, y: h / 2 });
}

/** Fits the whole document in the view, animated. */
export function fitView(): void {
  const st = useEditorStore.getState();
  if (!st.document.width || !st.document.height) return;
  const before = { zoom: st.zoom, pan: st.pan };
  const { w, h } = viewSize();
  st.fitToScreen(w, h);
  const after = useEditorStore.getState();
  const target = { zoom: after.zoom, pan: after.pan };
  apply(before.zoom, before.pan);
  animate(target.zoom, target.pan);
}

/** Wheel / trackpad step: proportional to how far it scrolled, so trackpads glide. */
export function wheelZoomFactor(deltaY: number, deltaMode = 0): number {
  const px = deltaMode === 1 ? deltaY * 16 : deltaMode === 2 ? deltaY * 400 : deltaY;
  return Math.exp(-Math.max(-300, Math.min(300, px)) * 0.0013);
}

/** Windows that preview on the photo (they open as a bottom sheet on phones). */
const PREVIEW_SHEETS = new Set(['adjustments', 'looks', 'color-grading', 'levels', 'curves']);
let beforeSheet: { zoom: number; pan: Point } | null = null;

/**
 * On phones a preview sheet covers the lower half of the screen, where the
 * photo sits. While one is open, the photo is fitted into the space above it;
 * when it closes, the view goes back to where it was.
 */
export function followPreviewSheet(modal: string | null): void {
  if (typeof window === 'undefined') return;
  const narrow = window.innerWidth < 768;
  const open = !!modal && PREVIEW_SHEETS.has(modal) && narrow;
  const st = useEditorStore.getState();
  if (open && !beforeSheet && st.document.width && st.document.height) {
    const rect = viewport?.getBoundingClientRect();
    if (!rect) return;
    // The sheet's top edge (it is at most half the screen tall), in view coordinates.
    const free = window.innerHeight * 0.5 - rect.top;
    const pad = 8;
    if (free < 80) return;
    beforeSheet = { zoom: st.zoom, pan: st.pan };
    const zoom = clampZoom(
      Math.min((rect.width - pad * 2) / st.document.width, (free - pad * 2) / st.document.height)
    );
    animate(zoom, {
      x: (rect.width - st.document.width * zoom) / 2,
      y: (free - st.document.height * zoom) / 2,
    });
  } else if (!open && beforeSheet) {
    const back = beforeSheet;
    beforeSheet = null;
    animate(back.zoom, back.pan);
  }
}
