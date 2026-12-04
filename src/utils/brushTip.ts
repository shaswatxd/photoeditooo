/**
 * The user's own brush tip, made from an image and kept in localStorage.
 * A tip is an alpha shape: the paint takes the foreground colour.
 */
import { createCanvas } from './canvasHelper';

const STORAGE_KEY = 'photoeditooo-brush-tip';
export const MAX_TIP_SIZE = 256;
const MAX_TIP_FILE_BYTES = 10 * 1024 * 1024;

let tip: HTMLCanvasElement | null = null;
let restoring: Promise<void> | null = null;

/**
 * Turns RGBA pixels into a tip shape. An image with transparency keeps its own
 * alpha; an opaque one paints where it is dark (black on white scan style).
 * Returns false when nothing would be painted.
 */
export function toTipAlpha(data: Uint8ClampedArray): boolean {
  let hasTransparency = false;
  for (let i = 3; i < data.length; i += 4) {
    if (data[i] < 250) {
      hasTransparency = true;
      break;
    }
  }
  let painted = false;
  for (let i = 0; i < data.length; i += 4) {
    if (!hasTransparency) {
      data[i + 3] = 255 - Math.round(data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114);
    }
    data[i] = data[i + 1] = data[i + 2] = 0;
    if (data[i + 3] > 8) painted = true;
  }
  return painted;
}

function drawToCanvas(image: HTMLImageElement): HTMLCanvasElement {
  const scale = Math.min(1, MAX_TIP_SIZE / Math.max(image.width, image.height));
  const canvas = createCanvas(
    Math.max(1, Math.round(image.width * scale)),
    Math.max(1, Math.round(image.height * scale))
  );
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas;
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('That file is not a readable image.'));
    image.src = src;
  });
}

/** Loads the tip saved earlier, if any. Safe to call repeatedly. */
export function restoreBrushTip(): Promise<void> {
  restoring ??= (async () => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved && !tip) tip = drawToCanvas(await loadImage(saved));
    } catch {
      // Storage unavailable or entry damaged: the user can load the image again.
    }
  })();
  return restoring;
}

export function getBrushTip(): HTMLCanvasElement | null {
  return tip;
}

/** Makes an image file the custom tip. Throws with a message for the user. */
export async function loadBrushTipFile(file: File): Promise<void> {
  if (file.size > MAX_TIP_FILE_BYTES) throw new Error('Brush tip images must be 10 MB or smaller.');
  const url = URL.createObjectURL(file);
  try {
    const canvas = drawToCanvas(await loadImage(url));
    const ctx = canvas.getContext('2d')!;
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    if (!toTipAlpha(pixels.data)) {
      throw new Error('That image is blank as a brush tip. Use a dark shape on a light background.');
    }
    ctx.putImageData(pixels, 0, 0);
    tip = canvas;
    try {
      localStorage.setItem(STORAGE_KEY, canvas.toDataURL('image/png'));
    } catch {
      // Quota or private mode: the tip still works until the page is closed.
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}
