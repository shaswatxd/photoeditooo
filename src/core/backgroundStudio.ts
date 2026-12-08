/**
 * Background Studio backdrop renderer:
 * Renders solid colors, directional studio gradients, or cover-fitted photo backdrops
 * (with optional bokeh blur) onto a 2D canvas context.
 */

export interface StudioGradientPreset {
  id: string;
  name: string;
  from: string;
  to: string;
  angle: number;
}

export const STUDIO_GRADIENT_PRESETS: StudioGradientPreset[] = [
  { id: 'studio-white', name: 'Soft Studio', from: '#f8fafc', to: '#dde4ef', angle: 160 },
  { id: 'warm-cream', name: 'Warm Cream', from: '#fef3c7', to: '#f5d0a9', angle: 145 },
  { id: 'soft-sky', name: 'Soft Sky', from: '#dbeafe', to: '#93c5fd', angle: 155 },
  { id: 'obsidian', name: 'Obsidian', from: '#1e222b', to: '#0b0d12', angle: 150 },
  { id: 'midnight', name: 'Midnight Blue', from: '#1e3a8a', to: '#0f172a', angle: 135 },
  { id: 'sunset-peach', name: 'Sunset Peach', from: '#fb7185', to: '#f59e0b', angle: 130 },
  { id: 'mint-fresh', name: 'Mint Studio', from: '#d1fae5', to: '#6ee7b7', angle: 150 },
  { id: 'editorial-rose', name: 'Editorial Rose', from: '#fce7f3', to: '#f9a8d4', angle: 140 },
  { id: 'cyber-neon', name: 'Cyber Neon', from: '#7c3aed', to: '#06b6d4', angle: 125 },
  { id: 'forest-moss', name: 'Forest Moss', from: '#064e3b', to: '#111827', angle: 155 },
];

export const STUDIO_SOLID_SWATCHES = [
  '#ffffff',
  '#f4f5f7',
  '#e5e7eb',
  '#111827',
  '#0f172a',
  '#2563eb',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#ec4899',
  '#8b5cf6',
];

export interface BackgroundStudioOptions {
  kind: 'gradient' | 'solid' | 'image';
  solidColor: string;
  gradientFrom: string;
  gradientTo: string;
  gradientAngle: number; // degrees
  imageBlurPx: number;   // 0..24
  addSubjectShadow: boolean;
}

export const DEFAULT_STUDIO_OPTIONS: BackgroundStudioOptions = {
  kind: 'gradient',
  solidColor: '#f4f5f7',
  gradientFrom: '#f8fafc',
  gradientTo: '#dde4ef',
  gradientAngle: 160,
  imageBlurPx: 0,
  addSubjectShadow: true,
};

/**
 * Computes cover-fit destination rectangle for drawing an image of `imgW × imgH`
 * into a canvas of `canvasW × canvasH` without distortion.
 */
export function computeCoverRect(
  imgW: number,
  imgH: number,
  canvasW: number,
  canvasH: number
): { x: number; y: number; w: number; h: number } {
  if (imgW <= 0 || imgH <= 0 || canvasW <= 0 || canvasH <= 0) {
    return { x: 0, y: 0, w: canvasW, h: canvasH };
  }
  const scale = Math.max(canvasW / imgW, canvasH / imgH);
  const w = imgW * scale;
  const h = imgH * scale;
  return {
    x: (canvasW - w) / 2,
    y: (canvasH - h) / 2,
    w,
    h,
  };
}

/**
 * Renders the selected studio backdrop onto `ctx` (`width × height`).
 */
export function renderStudioBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: BackgroundStudioOptions,
  backdropImage?: (CanvasImageSource & { width: number; height: number }) | null
): void {
  if (width <= 0 || height <= 0) return;

  ctx.save();
  if (opts.kind === 'solid') {
    ctx.fillStyle = opts.solidColor || '#ffffff';
    ctx.fillRect(0, 0, width, height);
  } else if (opts.kind === 'image' && backdropImage && backdropImage.width > 0 && backdropImage.height > 0) {
    const rect = computeCoverRect(backdropImage.width, backdropImage.height, width, height);
    if (opts.imageBlurPx > 0) {
      ctx.filter = `blur(${Math.round(opts.imageBlurPx)}px)`;
    }
    // Expand slightly when blurred so transparent edge bleed never shows
    const pad = opts.imageBlurPx > 0 ? Math.ceil(opts.imageBlurPx * 2) : 0;
    ctx.drawImage(
      backdropImage,
      rect.x - pad,
      rect.y - pad,
      rect.w + pad * 2,
      rect.h + pad * 2
    );
  } else {
    const rad = ((opts.gradientAngle - 90) * Math.PI) / 180;
    const cx = width / 2;
    const cy = height / 2;
    const halfLen = (Math.abs(width * Math.cos(rad)) + Math.abs(height * Math.sin(rad))) / 2;
    const x0 = cx - Math.cos(rad) * halfLen;
    const y0 = cy - Math.sin(rad) * halfLen;
    const x1 = cx + Math.cos(rad) * halfLen;
    const y1 = cy + Math.sin(rad) * halfLen;
    const grad = ctx.createLinearGradient(x0, y0, x1, y1);
    grad.addColorStop(0, opts.gradientFrom || '#f8fafc');
    grad.addColorStop(1, opts.gradientTo || '#dde4ef');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  }
  ctx.restore();
}
