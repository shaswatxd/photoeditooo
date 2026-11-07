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
  const buf = new Uint8ClampedArray(clamped.width * clamped.height * 4);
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
    clearRect: (x: number, y: number, w: number, h: number) => {
      const x0 = Math.max(0, Math.floor(x));
      const y0 = Math.max(0, Math.floor(y));
      const x1 = Math.min(clamped.width, Math.floor(x + w));
      const y1 = Math.min(clamped.height, Math.floor(y + h));
      for (let r = y0; r < y1; r++) {
        for (let c = x0; c < x1; c++) {
          const idx = (r * clamped.width + c) * 4;
          buf[idx] = 0;
          buf[idx + 1] = 0;
          buf[idx + 2] = 0;
          buf[idx + 3] = 0;
        }
      }
    },
    fillRect: (x: number, y: number, w: number, h: number) => {
      const x0 = Math.max(0, Math.floor(x));
      const y0 = Math.max(0, Math.floor(y));
      const x1 = Math.min(clamped.width, Math.floor(x + w));
      const y1 = Math.min(clamped.height, Math.floor(y + h));
      for (let r = y0; r < y1; r++) {
        for (let c = x0; c < x1; c++) {
          const idx = (r * clamped.width + c) * 4;
          buf[idx] = 255;
          buf[idx + 1] = 255;
          buf[idx + 2] = 255;
          buf[idx + 3] = 255;
        }
      }
    },
    strokeRect: () => {},
    fillText: () => {},
    measureText: (text: string) => ({ width: text.length * 10 }),
    createLinearGradient: () => ({
      addColorStop: () => {},
    }),
    createRadialGradient: () => ({
      addColorStop: () => {},
    }),
    drawImage: (src: any, ...args: any[]) => {
      if (src && src._buffer) {
        let dx = 0;
        let dy = 0;
        if (args.length === 2) {
          dx = Math.floor(args[0]);
          dy = Math.floor(args[1]);
        } else if (args.length === 4) {
          dx = Math.floor(args[0]);
          dy = Math.floor(args[1]);
        } else if (args.length >= 8) {
          dx = Math.floor(args[4]);
          dy = Math.floor(args[5]);
        }
        const sw = src.width;
        const sh = src.height;
        for (let r = 0; r < sh; r++) {
          const tr = dy + r;
          if (tr < 0 || tr >= clamped.height) continue;
          for (let c = 0; c < sw; c++) {
            const tc = dx + c;
            if (tc < 0 || tc >= clamped.width) continue;
            const sIdx = (r * sw + c) * 4;
            const tIdx = (tr * clamped.width + tc) * 4;
            if (src._buffer[sIdx + 3] > 0) {
              buf[tIdx] = src._buffer[sIdx];
              buf[tIdx + 1] = src._buffer[sIdx + 1];
              buf[tIdx + 2] = src._buffer[sIdx + 2];
              buf[tIdx + 3] = src._buffer[sIdx + 3];
            }
          }
        }
      }
    },
    createImageData: (w: number, h: number) => ({
      width: w,
      height: h,
      data: new Uint8ClampedArray(w * h * 4),
    }),
    getImageData: (sx: number, sy: number, sw: number, sh: number) => {
      const copy = new Uint8ClampedArray(sw * sh * 4);
      const x0 = Math.max(0, Math.floor(sx));
      const y0 = Math.max(0, Math.floor(sy));
      for (let r = 0; r < sh; r++) {
        const tr = y0 + r;
        if (tr < 0 || tr >= clamped.height) continue;
        for (let c = 0; c < sw; c++) {
          const tc = x0 + c;
          if (tc < 0 || tc >= clamped.width) continue;
          const sIdx = (tr * clamped.width + tc) * 4;
          const tIdx = (r * sw + c) * 4;
          copy[tIdx] = buf[sIdx];
          copy[tIdx + 1] = buf[sIdx + 1];
          copy[tIdx + 2] = buf[sIdx + 2];
          copy[tIdx + 3] = buf[sIdx + 3];
        }
      }
      return {
        width: sw,
        height: sh,
        data: copy,
      };
    },
    putImageData: (imgData: any, dx: number = 0, dy: number = 0) => {
      if (imgData && imgData.data) {
        const srcData = imgData.data;
        const sw = imgData.width || clamped.width;
        const sh = imgData.height || clamped.height;
        for (let r = 0; r < sh; r++) {
          const tr = dy + r;
          if (tr < 0 || tr >= clamped.height) continue;
          for (let c = 0; c < sw; c++) {
            const tc = dx + c;
            if (tc < 0 || tc >= clamped.width) continue;
            const sIdx = (r * sw + c) * 4;
            const tIdx = (tr * clamped.width + tc) * 4;
            buf[tIdx] = srcData[sIdx];
            buf[tIdx + 1] = srcData[sIdx + 1];
            buf[tIdx + 2] = srcData[sIdx + 2];
            buf[tIdx + 3] = srcData[sIdx + 3];
          }
        }
      }
    },
    setTransform: () => {},
    resetTransform: () => {},
    rotate: () => {},
    scale: () => {},
    translate: () => {},
    clip: () => {},
  };

  const mockCanvas: any = {
    width: clamped.width,
    height: clamped.height,
    _buffer: buf,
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

