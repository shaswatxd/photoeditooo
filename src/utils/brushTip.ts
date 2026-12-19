/**
 * The user's own brush tip, made from an image and kept in localStorage.
 * A tip is an alpha shape: the paint takes the foreground colour.
 */
import { createCanvas } from './canvasHelper';
import { parseAbrFile } from '../core/io/AbrParser';

const STORAGE_KEY = 'photoeditooo-brush-tip';
export const MAX_TIP_SIZE = 256;
const MAX_TIP_FILE_BYTES = 10 * 1024 * 1024;

export interface ImportedBrushTip {
  name: string;
  canvas: HTMLCanvasElement;
  spacing?: number;
}

let tip: HTMLCanvasElement | null = null;
let restoring: Promise<void> | null = null;
let importedAbrTips: ImportedBrushTip[] = [];
let activeAbrIndex = -1;
const abrListeners = new Set<() => void>();

function notifyAbrListeners(): void {
  abrListeners.forEach((listener) => listener());
}

export function getImportedAbrTips(): ImportedBrushTip[] {
  return importedAbrTips;
}

export function getActiveAbrTipIndex(): number {
  return activeAbrIndex;
}

export function subscribeAbrTips(listener: () => void): () => void {
  abrListeners.add(listener);
  return () => {
    abrListeners.delete(listener);
  };
}

function scaleCanvasToTip(src: HTMLCanvasElement): HTMLCanvasElement {
  const scale = Math.min(1, MAX_TIP_SIZE / Math.max(src.width, src.height));
  if (scale >= 1) return src;
  const out = createCanvas(
    Math.max(1, Math.round(src.width * scale)),
    Math.max(1, Math.round(src.height * scale))
  );
  const ctx = out.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(src, 0, 0, out.width, out.height);
  }
  src.width = 0;
  src.height = 0;
  return out;
}

function persistActiveTip(canvas: HTMLCanvasElement): void {
  try {
    localStorage.setItem(STORAGE_KEY, canvas.toDataURL('image/png'));
  } catch {
    // Quota or private mode: the tip still works until the page is closed.
  }
}

export function selectImportedAbrTip(index: number): ImportedBrushTip | null {
  const entry = importedAbrTips[index];
  if (!entry) return null;
  activeAbrIndex = index;
  tip = entry.canvas;
  persistActiveTip(tip);
  notifyAbrListeners();
  return entry;
}

/** Loads an Adobe Photoshop `.abr` brush pack and activates its first tip. */
export async function loadAbrBrushFile(file: File): Promise<ImportedBrushTip[]> {
  if (file.size > MAX_TIP_FILE_BYTES) {
    throw new Error('ABR brush files must be 10 MB or smaller.');
  }
  const buffer = await file.arrayBuffer();
  const parsed = parseAbrFile(buffer);
  const nextTips: ImportedBrushTip[] = [];

  for (const rawTip of parsed) {
    const rawCanvas = createCanvas(rawTip.width, rawTip.height);
    const ctx = rawCanvas.getContext('2d');
    if (!ctx) continue;
    const img = ctx.createImageData(rawTip.width, rawTip.height);
    img.data.set(rawTip.rgba);
    ctx.putImageData(img, 0, 0);
    nextTips.push({
      name: rawTip.name,
      canvas: scaleCanvasToTip(rawCanvas),
      spacing: rawTip.spacing,
    });
  }

  if (nextTips.length === 0) {
    throw new Error('Could not decode any brush tips from this .ABR file.');
  }

  // Release previously imported ABR canvases
  for (const old of importedAbrTips) {
    old.canvas.width = 0;
    old.canvas.height = 0;
  }

  importedAbrTips = nextTips;
  activeAbrIndex = 0;
  tip = nextTips[0].canvas;
  persistActiveTip(tip);
  notifyAbrListeners();
  return nextTips;
}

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
