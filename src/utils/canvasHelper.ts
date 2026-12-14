export interface CanvasBuffer {
  width: number;
  height: number;
  getContext(type: '2d'): CanvasRenderingContext2D | null;
}

export const MAX_CANVAS_DIMENSION = 16384;
export const MAX_CANVAS_AREA = 67108864; // ~67 Megapixels (~268MB raw buffer)
export type CanvasPlatform = 'ios-webkit' | 'android' | 'desktop';

export interface CanvasLimits {
  platform: CanvasPlatform;
  /** Largest single canvas dimension the browser will accept. */
  maxDimension: number;
  /** Largest canvas area (width × height) the browser will accept. */
  maxArea: number;
  /** Heuristic ceiling for the sum of all live canvas bytes. */
  totalBudgetBytes: number;
}

/** Documented iOS Safari limit: a canvas above 16,777,216 px is rejected. */
const IOS_WEBKIT_AREA = 16_777_216;
const IOS_TOTAL_BUDGET = 256 * 1024 * 1024;
const ANDROID_TOTAL_BUDGET = 512 * 1024 * 1024;
const DESKTOP_TOTAL_BUDGET = 2 * 1024 * 1024 * 1024;

/** Detects the runtime family that decides the canvas ceilings. */
export function detectCanvasPlatform(): CanvasPlatform {
  if (typeof navigator === 'undefined') return 'desktop';

  const ua = navigator.userAgent || '';
  const platform = (navigator as Navigator & { platform?: string }).platform ?? '';
  const maxTouchPoints = navigator.maxTouchPoints ?? 0;

  // iPadOS 13+ reports a desktop Mac user agent and only reveals itself through
  // multi-touch support.
  const isIOS = /iPad|iPhone|iPod/i.test(ua) || (platform === 'MacIntel' && maxTouchPoints > 1);
  if (isIOS) return 'ios-webkit';
  if (/Android/i.test(ua)) return 'android';
  return 'desktop';
}

function limitsFor(platform: CanvasPlatform): CanvasLimits {
  if (platform === 'ios-webkit') {
    return {
      platform,
      maxDimension: 4096,
      maxArea: IOS_WEBKIT_AREA,
      totalBudgetBytes: IOS_TOTAL_BUDGET,
    };
  }
  return {
    platform,
    maxDimension: MAX_CANVAS_DIMENSION,
    maxArea: MAX_CANVAS_AREA,
    totalBudgetBytes: platform === 'android' ? ANDROID_TOTAL_BUDGET : DESKTOP_TOTAL_BUDGET,
  };
}

let cachedLimits: CanvasLimits | null = null;

/** Limits for the current runtime, cached after the first call. */
export function getCanvasLimits(): CanvasLimits {
  if (!cachedLimits) cachedLimits = limitsFor(detectCanvasPlatform());
  return cachedLimits;
}

/** Test/embedding hook: forces the platform (pass null to re-detect). */
export function setCanvasPlatformOverride(platform: CanvasPlatform | null): void {
  cachedLimits = platform ? limitsFor(platform) : null;
}

/** Bytes one RGBA canvas of this size needs. */
export function canvasBytes(width: number, height: number): number {
  return Math.max(1, Math.floor(width)) * Math.max(1, Math.floor(height)) * 4;
}

/**
 * Thrown when the browser refuses a canvas buffer. Callers surface it instead of
 * leaving a half-applied action behind.
 */
export class CanvasBudgetError extends Error {
  public readonly width: number;
  public readonly height: number;
  public readonly budgetBytes: number;

  constructor(width: number, height: number, budgetBytes = 0, label = 'canvas') {
    super(
      `This browser cannot allocate a ${Math.round(width)}×${Math.round(height)} ${label} buffer ` +
        `(${Math.round(canvasBytes(width, height) / (1024 * 1024))} MB). ` +
        `${
          budgetBytes > 0
            ? `It only has about ${Math.round(budgetBytes / (1024 * 1024))} MB of canvas memory. `
            : ''
        }` +
        `Reduce the document size or close some layers.`
    );
    this.name = 'CanvasBudgetError';
    this.width = width;
    this.height = height;
    this.budgetBytes = budgetBytes;
  }
}

/**
 * Clamp notices. Import, PSD and project paths used to resize silently; they now
 * leave a message here that the app surfaces as a warning toast.
 */
const canvasWarnings: string[] = [];

export function noteCanvasWarning(message: string): void {
  if (canvasWarnings.includes(message)) return;
  if (canvasWarnings.length >= 20) return;
  canvasWarnings.push(message);
}

/** Returns and clears the pending clamp/limit messages. */
export function drainCanvasWarnings(): string[] {
  return canvasWarnings.splice(0, canvasWarnings.length);
}

export const MAX_FILE_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB raster / project limit
export const MAX_PSD_FILE_SIZE_BYTES = 100 * 1024 * 1024; // 100 MB PSD limit

/**
 * Validates and clamps canvas dimensions to prevent browser memory crashes (OOM DOS).
 */
export function clampDimensions(width: number, height: number): { width: number; height: number } {
  const limits = getCanvasLimits();
  const requestedW = Math.max(1, Math.floor(Number(width) || 1));
  const requestedH = Math.max(1, Math.floor(Number(height) || 1));

  let w = Math.min(limits.maxDimension, requestedW);
  let h = Math.min(limits.maxDimension, requestedH);

  if (w !== requestedW || h !== requestedH) {
    noteCanvasWarning(
      `${requestedW}×${requestedH} exceeds the ${limits.maxDimension}px per-side canvas limit on ` +
        `${limits.platform}. Using ${w}×${h}.`
    );
  }

  // The per-side cap alone can still leave an area above the limit (16384² on
  // desktop, 4096² already equals the iOS cap), so both must be applied.
  if (w * h > limits.maxArea) {
    const ratio = Math.sqrt(limits.maxArea / (w * h));
    const next = {
      width: Math.max(1, Math.floor(w * ratio)),
      height: Math.max(1, Math.floor(h * ratio)),
    };
    noteCanvasWarning(
      `${w}×${h} does not fit this browser's canvas limit ` +
        `(${Math.round(limits.maxArea / 1_000_000)} MP on ${limits.platform}). ` +
        `Resized to ${next.width}×${next.height}.`
    );
    w = next.width;
    h = next.height;
  }

  return { width: w, height: h };
}

/**
 * Sanitizes download filenames against directory traversal and illegal characters.
 */
export function sanitizeFilename(filename: string, defaultName: string = 'export'): string {
  const basename = filename.split(/[/\\]/).pop() || '';
  const withoutControlChars = Array.from(basename, (ch) => (ch.charCodeAt(0) <= 0x1f ? '_' : ch)).join('');
  const sanitized = withoutControlChars
    .replace(/[<>:"/\\|?*]/g, '_')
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

/**
 * Chrome moves a canvas off the GPU once its pixels have been read back a few
 * times (getImageData). After that every edit re-uploads the whole canvas to be
 * shown: a 24 MP layer went from 7 ms to about 100 ms a frame, so painting on a
 * big photo lagged after almost any undo step, removal or filter.
 *
 * Big canvases made here therefore read their pixels through a CPU-side helper
 * canvas: the region is copied there 1:1 and read from it, which gives the same
 * pixels while the canvas itself is never read and stays on the GPU.
 */
const READ_THROUGH_MIN_PIXELS = 1_000_000;
let readScratch: { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null = null;

function readThrough(
  source: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  settings?: ImageDataSettings
): ImageData | null {
  if (!readScratch) {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return null;
    readScratch = { canvas, ctx };
  }
  const { canvas, ctx } = readScratch;
  // Setting the size also clears it, so areas outside the source read as transparent.
  canvas.width = sw;
  canvas.height = sh;
  ctx.imageSmoothingEnabled = false;
  ctx.globalCompositeOperation = 'copy';
  ctx.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  ctx.globalCompositeOperation = 'source-over';
  const data = settings ? ctx.getImageData(0, 0, sw, sh, settings) : ctx.getImageData(0, 0, sw, sh);
  // Do not keep a huge buffer around after a whole-layer read.
  if (sw * sh > 4_000_000) {
    canvas.width = 1;
    canvas.height = 1;
  }
  return data;
}

function keepOnGpu(canvas: HTMLCanvasElement): void {
  if (typeof canvas.getContext !== 'function') return;
  const getContext = canvas.getContext.bind(canvas) as HTMLCanvasElement['getContext'];
  const wrapped = new WeakSet<object>();
  (canvas as { getContext: unknown }).getContext = (type: string, options?: unknown) => {
    const ctx = (getContext as (t: string, o?: unknown) => RenderingContext | null)(type, options);
    if (type !== '2d' || !ctx || wrapped.has(ctx)) return ctx;
    wrapped.add(ctx);
    const c2d = ctx as CanvasRenderingContext2D;
    // A canvas asked to stay on the CPU is cheap to read already.
    if (typeof c2d.getImageData !== 'function' || c2d.getContextAttributes?.().willReadFrequently) return ctx;
    const direct = c2d.getImageData.bind(c2d);
    c2d.getImageData = ((sx: number, sy: number, sw: number, sh: number, settings?: ImageDataSettings) => {
      const small = canvas.width * canvas.height < READ_THROUGH_MIN_PIXELS;
      if (small || !(sw > 0) || !(sh > 0) || !Number.isInteger(sx) || !Number.isInteger(sy) || !Number.isInteger(sw) || !Number.isInteger(sh)) {
        return settings ? direct(sx, sy, sw, sh, settings) : direct(sx, sy, sw, sh);
      }
      return readThrough(canvas, sx, sy, sw, sh, settings) ?? (settings ? direct(sx, sy, sw, sh, settings) : direct(sx, sy, sw, sh));
    }) as CanvasRenderingContext2D['getImageData'];
    return ctx;
  };
}

export function createCanvas(width: number, height: number): HTMLCanvasElement {
  const clamped = clampDimensions(width, height);

  if (typeof document !== 'undefined') {
    const canvas = document.createElement('canvas');
    canvas.width = clamped.width;
    canvas.height = clamped.height;
    keepOnGpu(canvas);
    return canvas;
  }

  // Fallback mock canvas for headless Node/test environments
  const buf = new Uint8ClampedArray(clamped.width * clamped.height * 4);
  interface MockCanvasLike {
    width: number;
    height: number;
    _buffer?: Uint8ClampedArray;
  }
  const mockCtx: Record<string, unknown> = {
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
    strokeText: () => {},
    measureText: (text: string) => ({ width: text.length * 10 }),
    createLinearGradient: () => ({
      addColorStop: () => {},
    }),
    createRadialGradient: () => ({
      addColorStop: () => {},
    }),
    drawImage: (src: MockCanvasLike | null | undefined, ...args: number[]) => {
      if (src && src._buffer) {
        let sx = 0;
        let sy = 0;
        let sw = src.width;
        let sh = src.height;
        let dx = 0;
        let dy = 0;
        if (args.length === 2) {
          dx = Math.floor(args[0]);
          dy = Math.floor(args[1]);
        } else if (args.length === 4) {
          dx = Math.floor(args[0]);
          dy = Math.floor(args[1]);
        } else if (args.length >= 8) {
          sx = Math.floor(args[0]);
          sy = Math.floor(args[1]);
          sw = Math.floor(args[2]);
          sh = Math.floor(args[3]);
          dx = Math.floor(args[4]);
          dy = Math.floor(args[5]);
        }
        for (let r = 0; r < sh; r++) {
          const sr = sy + r;
          if (sr < 0 || sr >= src.height) continue;
          const tr = dy + r;
          if (tr < 0 || tr >= clamped.height) continue;
          for (let c = 0; c < sw; c++) {
            const sc = sx + c;
            if (sc < 0 || sc >= src.width) continue;
            const tc = dx + c;
            if (tc < 0 || tc >= clamped.width) continue;
            const sIdx = (sr * src.width + sc) * 4;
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
    putImageData: (imgData: { data?: Uint8ClampedArray; width?: number; height?: number } | null | undefined, dx: number = 0, dy: number = 0) => {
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
    transform: () => {},
    rotate: () => {},
    scale: () => {},
    translate: () => {},
    clip: () => {},
  };

  const mockCanvas: Record<string, unknown> = {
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

  return mockCanvas as unknown as HTMLCanvasElement;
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

