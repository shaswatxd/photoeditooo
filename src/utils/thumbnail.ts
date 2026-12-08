import type { Layer } from '../core/Layer';
import { Compositor } from '../core/Compositor';
import { createCanvas } from './canvasHelper';

/**
 * A small preview of the whole document as a data URL (WebP where the browser can write
 * it, PNG otherwise). Used for the recent files list on the Start screen.
 */
export function makeThumbnail(layers: Layer[], width: number, height: number, max = 320): string {
  const scale = Math.min(1, max / Math.max(width, height));
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const full = createCanvas(width, height);
  const fctx = full.getContext('2d');
  if (!fctx) return '';
  Compositor.compositeLayers(layers, fctx, width, height, false);
  const small = createCanvas(w, h);
  const sctx = small.getContext('2d');
  if (!sctx) return '';
  sctx.imageSmoothingEnabled = true;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(full, 0, 0, w, h);
  full.width = 0;
  const webp = small.toDataURL('image/webp', 0.8);
  return webp.startsWith('data:image/webp') ? webp : small.toDataURL('image/png');
}
