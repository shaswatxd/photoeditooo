/**
 * Reusable watermark renderer (text or logo image, single anchor or tiled grid).
 * Shared by WatermarkModal (non-destructive layer) and BatchProcessor.
 */

export type WatermarkPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'center-left'
  | 'center'
  | 'center-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface WatermarkOptions {
  kind: 'text' | 'image';
  text: string;
  color: string;
  fontSizePct: number; // % of min(width, height), e.g. 5 => 5%
  opacity: number;     // 0.05 to 1
  angle: number;       // degrees, -60 to 60
  tiled: boolean;
  tileGapPct: number;  // % of canvas min dimension between tiles
  position: WatermarkPosition;
  marginPct: number;   // % of canvas min dimension from edges
  shadow: boolean;
  logoScalePct: number; // % of canvas min dimension for logo width
}

export const DEFAULT_WATERMARK_OPTIONS: WatermarkOptions = {
  kind: 'text',
  text: '© PhotoEditooo',
  color: '#ffffff',
  fontSizePct: 5,
  opacity: 0.45,
  angle: -25,
  tiled: false,
  tileGapPct: 26,
  position: 'bottom-right',
  marginPct: 4,
  shadow: true,
  logoScalePct: 18,
};

const STORAGE_KEY = 'photoeditooo:watermark-preset-v1';

export function loadSavedWatermarkOptions(): WatermarkOptions {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_WATERMARK_OPTIONS;
    const parsed = JSON.parse(raw) as Partial<WatermarkOptions>;
    return { ...DEFAULT_WATERMARK_OPTIONS, ...parsed };
  } catch {
    return DEFAULT_WATERMARK_OPTIONS;
  }
}

export function saveWatermarkOptions(opts: WatermarkOptions): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(opts));
  } catch {
    // Ignore storage quota errors
  }
}

export function computeAnchorPoint(
  width: number,
  height: number,
  position: WatermarkPosition,
  marginPx: number
): { x: number; y: number; align: CanvasTextAlign; baseline: CanvasTextBaseline } {
  let x = width / 2;
  let align: CanvasTextAlign = 'center';
  if (position.endsWith('left')) {
    x = marginPx;
    align = 'left';
  } else if (position.endsWith('right')) {
    x = width - marginPx;
    align = 'right';
  }

  let y = height / 2;
  let baseline: CanvasTextBaseline = 'middle';
  if (position.startsWith('top')) {
    y = marginPx;
    baseline = 'top';
  } else if (position.startsWith('bottom')) {
    y = height - marginPx;
    baseline = 'bottom';
  }

  return { x, y, align, baseline };
}

/**
 * Draws a text or logo watermark onto `ctx` sized `width × height`.
 */
export function renderWatermark(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  opts: WatermarkOptions,
  logoImage?: CanvasImageSource & { width: number; height: number } | null
): void {
  if (width <= 0 || height <= 0) return;
  const minDim = Math.min(width, height);
  const rad = (opts.angle * Math.PI) / 180;
  const opacity = Math.max(0.02, Math.min(1, opts.opacity));

  ctx.save();
  ctx.globalAlpha = opacity;

  if (opts.shadow) {
    ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
    ctx.shadowBlur = Math.max(2, Math.round(minDim * 0.008));
    ctx.shadowOffsetX = 1;
    ctx.shadowOffsetY = 1;
  }

  const drawStamp = (cx: number, cy: number, align: CanvasTextAlign, baseline: CanvasTextBaseline) => {
    ctx.save();
    ctx.translate(cx, cy);
    if (rad !== 0) ctx.rotate(rad);

    if (opts.kind === 'image' && logoImage && logoImage.width > 0 && logoImage.height > 0) {
      const targetW = Math.max(16, (minDim * Math.max(4, Math.min(60, opts.logoScalePct))) / 100);
      const targetH = (targetW * logoImage.height) / logoImage.width;
      const ox = align === 'left' ? 0 : align === 'right' ? -targetW : -targetW / 2;
      const oy = baseline === 'top' ? 0 : baseline === 'bottom' ? -targetH : -targetH / 2;
      ctx.drawImage(logoImage, ox, oy, targetW, targetH);
    } else {
      const label = opts.text.trim();
      if (label) {
        const fontSize = Math.max(12, Math.round((minDim * Math.max(1, Math.min(25, opts.fontSizePct))) / 100));
        ctx.font = `600 ${fontSize}px "IBM Plex Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
        ctx.fillStyle = opts.color || '#ffffff';
        ctx.textAlign = align;
        ctx.textBaseline = baseline;
        ctx.fillText(label, 0, 0);
      }
    }
    ctx.restore();
  };

  if (opts.tiled) {
    const step = Math.max(48, Math.round((minDim * Math.max(12, Math.min(80, opts.tileGapPct))) / 100));
    const pad = step;
    let rowIdx = 0;
    for (let y = -pad; y <= height + pad; y += step) {
      const xOffset = (rowIdx % 2) * (step / 2);
      for (let x = -pad + xOffset; x <= width + pad; x += step) {
        drawStamp(x, y, 'center', 'middle');
      }
      rowIdx++;
    }
  } else {
    const marginPx = Math.round((minDim * Math.max(1, Math.min(20, opts.marginPct))) / 100);
    const { x, y, align, baseline } = computeAnchorPoint(width, height, opts.position, marginPx);
    drawStamp(x, y, align, baseline);
  }

  ctx.restore();
}
