export interface CanvasBuffer {
  width: number;
  height: number;
  getContext(type: '2d'): CanvasRenderingContext2D | null;
}

export const MAX_CANVAS_DIMENSION = 16384;
export const MAX_CANVAS_AREA = 67108864; // ~67 Megapixels (~268MB raw buffer)
export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB raster / project limit
export const MAX_PSD_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB PSD limit

/**
 * Validates and clamps canvas dimensions to prevent browser memory crashes (OOM DOS).
 */
export function clampDimensions(width: number, height: number): { width: number; height: number } {
  const w = Math.max(1, Math.min(MAX_CANVAS_DIMENSION, Math.floor(Number(width) || 1)));
  const h = Math.max(1, Math.min(MAX_CANVAS_DIMENSION, Math.floor(Number(height) || 1)));

  if (w * h > MAX_CANVAS_AREA) {
    const ratio = Math.sqrt(MAX_CANVAS_AREA / (w * h));
    return {
      width: Math.max(1, Math.floor(w * ratio)),
      height: Math.max(1, Math.floor(h * ratio)),
    };
  }
  return { width: w, height: h };
}

/**
 * Sanitizes download filenames against directory traversal and illegal characters.
 */
export function sanitizeFilename(filename: string, defaultName: string = 'export'): string {
  const basename = filename.split(/[/\\]/).pop() || '';
  const sanitized = basename
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/^\.+/, '')
    .trim();
  return sanitized.slice(0, 100) || defaultName;
}

/**
 * Validates and ensures a color string is a valid #RRGGBB hex code for HTML color inputs.
 */
export function safeHexColor(val: string | undefined | null, fallback = '#000000'): string {
  if (!val) return fallback;
  if (/^#[0-9a-fA-F]{6}$/.test(val)) return val;
  if (/^#[0-9a-fA-F]{3}$/.test(val)) {
    return `#${val[1]}${val[1]}${val[2]}${val[2]}${val[3]}${val[3]}`;
  }
  return fallback;
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const clamped = clampDimensions(width, height);

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = clamped.width;
    canvas.height = clamped.height;
    return canvas;
  }

  // Fallback mock canvas for headless Node/test environments
  const mockCtx: any = {
    canvas: null,
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    lineCap: 'round',
    lineJoin: 'round',
    save: () => {},
    restore: () => {},
    beginPath: () => {},
    closePath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    bezierCurveTo: () => {},
    quadraticCurveTo: () => {},
    stroke: () => {},
    fill: () => {},
    rect: () => {},
    arc: () => {},
    ellipse: () => {},
    clearRect: () => {},
    fillRect: () => {},
    strokeRect: () => {},
    fillText: () => {},
    measureText: (text: string) => ({ width: text.length * 10 }),
    createLinearGradient: () => ({
      addColorStop: () => {},
    }),
    createRadialGradient: () => ({
      addColorStop: () => {},
    }),
    drawImage: () => {},
    createImageData: (w: number, h: number) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4),
    }),
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4),
    }),
    putImageData: () => {},
    setTransform: () => {},
    resetTransform: () => {},
    scale: () => {},
    translate: () => {},
    clip: () => {},
  };

  const mockCanvas: any = {
    width: clamped.width,
    height: clamped.height,
    getContext: (type: string) => {
      if (type === '2d') {
        mockCtx.canvas = mockCanvas;
        return mockCtx;
      }
      return null;
    },
  };

  return mockCanvas as HTMLCanvasElement;
}

/**
 * Detects if the current client is a mobile or touch device (Android, iOS, iPad, touchscreen).
 */
export function isMobileOrTouchDevice(): boolean {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  const isMobileUA = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(ua);
  const isTouchScreen =
    (typeof window.matchMedia === 'function' && window.matchMedia('(pointer: coarse)').matches) ||
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0;
  const isSmallScreen = typeof window.innerWidth === 'number' && window.innerWidth < 768;
  return isMobileUA || isTouchScreen || isSmallScreen;
}

