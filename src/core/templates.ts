import { Layer } from './Layer';
import { Compositor } from './Compositor';
import { TextData } from '../types/editor';
import { createCanvas } from '../utils/canvasHelper';

export interface ReadyTemplate {
  id: string;
  name: string;
  category: string;
  width: number;
  height: number;
  previewBadge: string;
  /** CC0 photo in public/templates or public/stock; see CREDITS.md there. */
  photo?: string;
  /** Shown behind the photo until it has loaded. */
  tone: string;
  buildLayers: () => Layer[];
}

const thumbnailCache = new Map<string, string>();
const photoCache = new Map<string, HTMLImageElement>();
/** Small copies, for the cards on the start screen only. */
const previewPhotoCache = new Map<string, HTMLImageElement>();
/** True while a card is drawn; a project never gets a small copy in its layers. */
let drawingPreview = false;

function photoFor(src: string): HTMLImageElement | undefined {
  return photoCache.get(src) ?? (drawingPreview ? previewPhotoCache.get(src) : undefined);
}

/** The 640 px copy of a shipped photo, in the `thumbs` folder next to it. */
export function previewPhotoPath(photo: string): string {
  return photo.replace(/\/([^/]+)$/, '/thumbs/$1');
}

async function loadFonts(): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.load) {
    await Promise.all([
      document.fonts.load('400 32px "IBM Plex Sans"'),
      document.fonts.load('600 32px "IBM Plex Sans"'),
      document.fonts.load('700 32px "IBM Plex Sans"'),
    ]).catch(() => undefined);
  }
}

async function loadPhoto(url: string): Promise<HTMLImageElement> {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}

/** Loads a template's photo and fonts; call before `buildLayers`. */
export async function loadTemplateAssets(tpl: ReadyTemplate): Promise<void> {
  await loadFonts();
  if (!tpl.photo || photoCache.has(tpl.photo)) return;
  const release = holdPreviews();
  try {
    photoCache.set(tpl.photo, await loadPhoto(tpl.photo));
  } finally {
    release();
  }
}

const loadingPreviews = new Set<HTMLImageElement>();
let holds = 0;
let waiting: (() => void)[] = [];

/** Stops the card photos still downloading, so the project being opened gets the connection. */
function holdPreviews(): () => void {
  holds++;
  for (const img of loadingPreviews) img.src = '';
  loadingPreviews.clear();
  return () => {
    if (--holds > 0) return;
    const resume = waiting;
    waiting = [];
    for (const next of resume) next();
  };
}

/** Loads a card photo, starting over after a hold. */
async function loadPreviewPhoto(url: string): Promise<HTMLImageElement> {
  for (;;) {
    while (holds > 0) await new Promise<void>((resolve) => waiting.push(resolve));
    const img = new Image();
    loadingPreviews.add(img);
    img.src = url;
    try {
      await img.decode();
      return img;
    } catch (err) {
      // No longer listed: a hold stopped it, the photo itself is fine.
      if (loadingPreviews.has(img)) throw err;
    } finally {
      loadingPreviews.delete(img);
    }
  }
}

/**
 * Loads what a template's card needs. The full photos of all cards add up to about
 * 5 MB, which on a slow connection held back the editor's own code.
 */
export async function loadTemplatePreview(tpl: ReadyTemplate): Promise<void> {
  await loadFonts();
  if (!tpl.photo || photoCache.has(tpl.photo) || previewPhotoCache.has(tpl.photo)) return;
  previewPhotoCache.set(tpl.photo, await loadPreviewPhoto(previewPhotoPath(tpl.photo)));
}

export function makeLayer(
  name: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): Layer {
  const layer = new Layer({ name, width, height });
  draw(layer.ctx);
  return layer;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  text: string,
  opts: {
    font: string;
    bg: string;
    fg: string;
    border?: string;
    padX?: number;
    height?: number;
    alignRight?: boolean;
    align?: 'left' | 'right' | 'center';
  }
): { x: number; w: number } {
  const padX = opts.padX ?? 20;
  const h = opts.height ?? 44;
  ctx.save();
  ctx.font = opts.font;
  const metrics = ctx.measureText(text);
  const w = Math.ceil(metrics.width + padX * 2);
  const align = opts.align ?? (opts.alignRight ? 'right' : 'left');
  const px = align === 'right' ? x - w : align === 'center' ? Math.round(x - w / 2) : x;
  drawRoundedRect(ctx, px, y, w, h, h / 2);
  ctx.fillStyle = opts.bg;
  ctx.fill();
  if (opts.border) {
    ctx.strokeStyle = opts.border;
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.fillStyle = opts.fg;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'center';
  ctx.fillText(text, px + w / 2, y + h / 2 + 1);
  ctx.restore();
  return { x: px, w };
}

function drawCropMarks(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  len: number,
  color: string,
  lineWidth = 2
): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.beginPath();
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  ctx.moveTo(x, y + h - len);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + len, y + h);
  ctx.moveTo(x + w - len, y + h);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x + w, y + h - len);
  ctx.stroke();
  ctx.restore();
}

function makeGradientBg(
  width: number,
  height: number,
  from: string,
  to: string,
  accentCircle?: { x: number; y: number; r: number; color: string }
): Layer {
  return makeLayer('Background', width, height, (ctx) => {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, from);
    grad.addColorStop(1, to);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);

    if (accentCircle) {
      const rad = ctx.createRadialGradient(
        accentCircle.x,
        accentCircle.y,
        0,
        accentCircle.x,
        accentCircle.y,
        accentCircle.r
      );
      rad.addColorStop(0, accentCircle.color);
      rad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = rad;
      ctx.fillRect(0, 0, width, height);
    }
  });
}

function drawVignette(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  strength = 0.42
): void {
  const rad = ctx.createRadialGradient(
    width / 2,
    height / 2,
    Math.min(width, height) * 0.28,
    width / 2,
    height / 2,
    Math.hypot(width, height) * 0.56
  );
  rad.addColorStop(0, 'rgba(0, 0, 0, 0)');
  rad.addColorStop(1, `rgba(4, 6, 10, ${strength})`);
  ctx.fillStyle = rad;
  ctx.fillRect(0, 0, width, height);
}

/**
 * How much smaller the text must be to fit its box, 1 when it already fits. Georgia is
 * missing on Android and Linux, and the serif font used instead is wider, so a box
 * sized for Georgia would cut off the last letter.
 */
function scaleToFit(ctx: CanvasRenderingContext2D, td: TextData, boxW: number): number {
  ctx.save();
  ctx.font = `${td.italic ? 'italic ' : ''}${td.bold ? 'bold ' : ''}${td.fontSize}px ${td.fontFamily}`;
  ctx.textAlign = td.align ?? 'left';
  let needed = 0;
  for (const line of td.text.split('\n')) {
    const m = ctx.measureText(line);
    // Slanted letters can reach past the measured width.
    const left = m.actualBoundingBoxLeft ?? 0;
    const right = m.actualBoundingBoxRight ?? 0;
    const ink = td.align === 'center' ? 2 * Math.max(left, right) : td.align === 'right' ? left : right;
    needed = Math.max(needed, m.width, ink);
  }
  ctx.restore();
  return needed > boxW ? boxW / needed : 1;
}

export function makeTextLayer(
  docW: number,
  docH: number,
  name: string,
  textData: TextData,
  x: number,
  y: number,
  boxW = docW,
  boxH = docH
): Layer {
  const layer = new Layer({
    name,
    width: boxW,
    height: boxH,
    type: 'text',
    textData,
  });
  layer.x = x;
  layer.y = y;
  const scale = scaleToFit(layer.ctx, textData, boxW);
  if (scale < 1) {
    layer.textData = {
      ...textData,
      fontSize: Math.floor(textData.fontSize * scale),
      ...(textData.lineHeight ? { lineHeight: Math.floor(textData.lineHeight * scale) } : {}),
    };
  }
  layer.renderTextLayer();
  return layer;
}

/** The photo, cropped to fill the box. `focusX`/`focusY` pick what survives the crop. */
export function makePhotoLayer(
  src: string,
  tone: string,
  width: number,
  height: number,
  box: { x: number; y: number; w: number; h: number },
  focusX = 0.5,
  focusY = 0.5,
  name = 'Background'
): Layer {
  return makeLayer(name, width, height, (ctx) => {
    ctx.fillStyle = tone;
    ctx.fillRect(0, 0, width, height);
    const img = photoFor(src);
    if (!img) return;
    const scale = Math.max(box.w / img.naturalWidth, box.h / img.naturalHeight);
    const sw = box.w / scale;
    const sh = box.h / scale;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(
      img,
      (img.naturalWidth - sw) * focusX,
      (img.naturalHeight - sh) * focusY,
      sw,
      sh,
      box.x,
      box.y,
      box.w,
      box.h
    );
  });
}

/** A soft darkening so type stays readable over a photo. */
export function makeShade(
  width: number,
  height: number,
  from: [number, number],
  to: [number, number],
  strength: number,
  rgb = '8, 9, 12'
): Layer {
  return makeLayer('Shade', width, height, (ctx) => {
    const grad = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
    grad.addColorStop(0, `rgba(${rgb}, ${strength})`);
    grad.addColorStop(0.48, `rgba(${rgb}, ${strength * 0.58})`);
    grad.addColorStop(1, `rgba(${rgb}, 0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  });
}

export const SANS = 'IBM Plex Sans, sans-serif';
export const SERIF = 'Georgia, "Times New Roman", serif';

export const READY_TEMPLATES: ReadyTemplate[] = [
  {
    id: 'youtube-thumbnail',
    name: 'YouTube Thumbnail',
    category: 'Video',
    width: 1280,
    height: 720,
    previewBadge: '16:9',
    photo: '/templates/camera.jpg',
    tone: '#1b1613',
    buildLayers: () => {
      const w = 1280;
      const h = 720;
      const photo = makePhotoLayer('/templates/camera.jpg', '#1b1613', w, h, { x: 0, y: 0, w, h }, 0.55, 0.45);
      const shade = makeLayer('Cinematic Grade', w, h, (ctx) => {
        const grad = ctx.createLinearGradient(0, 0, 960, 0);
        grad.addColorStop(0, 'rgba(8, 10, 14, 0.94)');
        grad.addColorStop(0.55, 'rgba(10, 11, 14, 0.66)');
        grad.addColorStop(1, 'rgba(10, 11, 14, 0.08)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
        drawVignette(ctx, w, h, 0.48);
      });
      const accents = makeLayer('Badges & Highlight', w, h, (ctx) => {
        drawPill(ctx, 74, 88, 'COLOR GRADING GUIDE', {
          font: '700 22px IBM Plex Sans, sans-serif',
          bg: '#ef4444',
          fg: '#ffffff',
          padX: 22,
          height: 46,
        });
        drawPill(ctx, w - 58, h - 88, '4K', {
          font: '700 22px IBM Plex Sans, sans-serif',
          bg: 'rgba(10, 12, 18, 0.78)',
          fg: '#facc15',
          border: 'rgba(250, 204, 21, 0.65)',
          padX: 18,
          height: 44,
          alignRight: true,
        });
        ctx.save();
        ctx.translate(64, 382);
        ctx.rotate(-0.028);
        ctx.fillStyle = '#facc15';
        drawRoundedRect(ctx, 0, 0, 578, 162, 14);
        ctx.fill();
        ctx.restore();
        ctx.fillStyle = '#facc15';
        drawRoundedRect(ctx, 74, 586, 6, 48, 3);
        ctx.fill();
      });
      const lead = makeTextLayer(
        w,
        h,
        'Headline',
        { text: 'FIX YOUR', fontFamily: SANS, fontSize: 132, bold: true, color: '#ffffff' },
        72,
        214,
        700,
        160
      );
      const punch = makeTextLayer(
        w,
        h,
        'Highlighted Word',
        { text: 'COLORS', fontFamily: SANS, fontSize: 128, bold: true, color: '#141106' },
        86,
        378,
        560,
        160
      );
      const sub = makeTextLayer(
        w,
        h,
        'Subtitle',
        { text: 'Pro workflow in 5 simple steps', fontFamily: SANS, fontSize: 38, color: '#e2e8f0' },
        98,
        584,
        660,
        60
      );
      return [photo, shade, accents, lead, punch, sub];
    },
  },
  {
    id: 'profile-dp',
    name: 'Profile Photo (DP)',
    category: 'Profile',
    width: 1080,
    height: 1080,
    previewBadge: 'Round',
    photo: '/stock/studio-man.jpg',
    tone: '#0e131e',
    buildLayers: () => {
      const w = 1080;
      const h = 1080;
      const c = w / 2;
      // Full-canvas rich dark studio background (passes bg.name === 'Background' test)
      const bg = makeGradientBg(w, h, '#0b0f18', '#161e2e', {
        x: c,
        y: c,
        r: 620,
        color: 'rgba(99, 102, 241, 0.28)',
      });
      // Circular studio portrait cutout with refined ambient warmth & vignette
      const portrait = makeLayer('Portrait', w, h, (ctx) => {
        const innerR = 432;
        ctx.save();
        ctx.beginPath();
        ctx.arc(c, c, innerR, 0, Math.PI * 2);
        ctx.clip();

        // Studio slate gradient backdrop behind subject fallback
        const pbg = ctx.createRadialGradient(c, 380, 60, c, c, innerR + 60);
        pbg.addColorStop(0, '#334155');
        pbg.addColorStop(1, '#0f172a');
        ctx.fillStyle = pbg;
        ctx.fillRect(c - innerR, c - innerR, innerR * 2, innerR * 2);

        const img = photoFor('/stock/studio-man.jpg');
        if (img) {
          // Zoom nicely to center head & shoulders inside the circular avatar
          const boxSize = innerR * 2.18;
          const scale = Math.max(boxSize / img.naturalWidth, boxSize / img.naturalHeight);
          const sw = boxSize / scale;
          const sh = boxSize / scale;
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(
            img,
            (img.naturalWidth - sw) * 0.56,
            (img.naturalHeight - sh) * 0.22,
            sw,
            sh,
            c - innerR - 40,
            c - innerR - 10,
            boxSize,
            boxSize
          );
        }

        // Subtle rim & bottom studio vignette for depth
        const shade = ctx.createRadialGradient(c, 420, 180, c, c, innerR);
        shade.addColorStop(0, 'rgba(0,0,0,0)');
        shade.addColorStop(1, 'rgba(10, 14, 24, 0.42)');
        ctx.fillStyle = shade;
        ctx.fillRect(0, 0, w, h);
        ctx.restore();
      });
      // Sleek dual luminous accent ring (creator / verified pro avatar frame)
      const ring = makeLayer('Studio Ring', w, h, (ctx) => {
        ctx.save();
        const grad = ctx.createLinearGradient(120, 120, 960, 960);
        grad.addColorStop(0, '#38bdf8');
        grad.addColorStop(0.5, '#818cf8');
        grad.addColorStop(1, '#c084fc');
        ctx.beginPath();
        ctx.arc(c, c, 468, 0, Math.PI * 2);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 24;
        ctx.stroke();

        ctx.beginPath();
        ctx.arc(c, c, 434, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.lineWidth = 4;
        ctx.stroke();

        // Subtle verified studio dot badge at lower-right edge of ring
        ctx.beginPath();
        ctx.arc(868, 868, 66, 0, Math.PI * 2);
        ctx.fillStyle = '#0b0f18';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(868, 868, 48, 0, Math.PI * 2);
        ctx.fillStyle = '#38bdf8';
        ctx.fill();
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 10;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(847, 869);
        ctx.lineTo(862, 885);
        ctx.lineTo(891, 852);
        ctx.stroke();
        ctx.restore();
      });
      // WhatsApp, Instagram and LinkedIn show avatars as a circle; keep guide hidden until toggled.
      const guide = makeLayer('Round crop guide (show to place your photo)', w, h, (ctx) => {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.arc(c, c, 432, 0, Math.PI * 2, true);
        ctx.fill('evenodd');
      });
      guide.visible = false;
      return [bg, portrait, ring, guide];
    },
  },
  {
    id: 'linkedin-banner',
    name: 'LinkedIn Banner',
    category: 'Profile',
    width: 1584,
    height: 396,
    previewBadge: '4:1',
    photo: '/stock/steel-wave.jpg',
    tone: '#0b0f18',
    buildLayers: () => {
      const w = 1584;
      const h = 396;
      const photo = makePhotoLayer('/stock/steel-wave.jpg', '#0b0f18', w, h, { x: 0, y: 0, w, h }, 0.4, 0.45);
      const shade = makeLayer('Gradient Overlay', w, h, (ctx) => {
        const grad = ctx.createLinearGradient(w, 0, 380, 0);
        grad.addColorStop(0, 'rgba(8, 12, 22, 0.96)');
        grad.addColorStop(0.46, 'rgba(10, 15, 28, 0.84)');
        grad.addColorStop(1, 'rgba(10, 15, 28, 0.14)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      });
      const accents = makeLayer('Accent Bar & Skills', w, h, (ctx) => {
        const barGrad = ctx.createLinearGradient(0, 86, 0, 294);
        barGrad.addColorStop(0, '#38bdf8');
        barGrad.addColorStop(1, '#6366f1');
        ctx.fillStyle = barGrad;
        drawRoundedRect(ctx, 1496, 92, 8, 210, 4);
        ctx.fill();

        const p1 = drawPill(ctx, 1468, 266, 'DESIGN SYSTEMS', {
          font: '600 17px IBM Plex Sans, sans-serif',
          bg: 'rgba(255, 255, 255, 0.08)',
          fg: '#e2e8f0',
          border: 'rgba(255, 255, 255, 0.18)',
          padX: 16,
          height: 36,
          alignRight: true,
        });
        const p2 = drawPill(ctx, p1.x - 12, 266, 'PRODUCT UI', {
          font: '600 17px IBM Plex Sans, sans-serif',
          bg: 'rgba(255, 255, 255, 0.08)',
          fg: '#e2e8f0',
          border: 'rgba(255, 255, 255, 0.18)',
          padX: 16,
          height: 36,
          alignRight: true,
        });
        drawPill(ctx, p2.x - 12, 266, 'FIGMA', {
          font: '600 17px IBM Plex Sans, sans-serif',
          bg: 'rgba(56, 189, 248, 0.16)',
          fg: '#7dd3fc',
          border: 'rgba(56, 189, 248, 0.4)',
          padX: 16,
          height: 36,
          alignRight: true,
        });
      });
      const name = makeTextLayer(
        w,
        h,
        'Your Name',
        { text: 'Alexa Mercer', fontFamily: SANS, fontSize: 74, bold: true, color: '#ffffff', align: 'right' },
        720,
        92,
        748,
        92
      );
      const role = makeTextLayer(
        w,
        h,
        'Role',
        { text: 'Principal Product Designer  ·  San Francisco', fontFamily: SANS, fontSize: 28, color: '#cbd5e1', align: 'right' },
        680,
        192,
        788,
        46
      );
      return [photo, shade, accents, name, role];
    },
  },
  {
    id: 'auto-editorial',
    name: 'Automotive Poster',
    category: 'Editorial',
    width: 1080,
    height: 1350,
    previewBadge: '4:5',
    photo: '/stock/white-supercar.jpg',
    tone: '#121214',
    buildLayers: () => {
      const w = 1080;
      const h = 1350;
      const photo = makePhotoLayer('/stock/white-supercar.jpg', '#121214', w, h, { x: 0, y: 0, w, h }, 0.52, 0.5);
      const shade = makeLayer('Editorial Shade', w, h, (ctx) => {
        const top = ctx.createLinearGradient(0, 0, 0, 420);
        top.addColorStop(0, 'rgba(9, 10, 14, 0.88)');
        top.addColorStop(1, 'rgba(9, 10, 14, 0)');
        ctx.fillStyle = top;
        ctx.fillRect(0, 0, w, 420);

        const bot = ctx.createLinearGradient(0, h, 0, 880);
        bot.addColorStop(0, 'rgba(9, 10, 14, 0.94)');
        bot.addColorStop(0.6, 'rgba(9, 10, 14, 0.5)');
        bot.addColorStop(1, 'rgba(9, 10, 14, 0)');
        ctx.fillStyle = bot;
        ctx.fillRect(0, 880, w, h - 880);
      });
      const graphics = makeLayer('Editorial Rules & Badges', w, h, (ctx) => {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(72, 80, 56, 6);
        drawPill(ctx, w - 72, 62, 'SPEC SHEET  01', {
          font: '700 20px IBM Plex Sans, sans-serif',
          bg: 'rgba(239, 68, 68, 0.92)',
          fg: '#ffffff',
          padX: 20,
          height: 44,
          alignRight: true,
        });
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(72, 1184);
        ctx.lineTo(w - 72, 1184);
        ctx.stroke();
      });
      const eyebrow = makeTextLayer(
        w,
        h,
        'Eyebrow',
        { text: 'AUTOMOTIVE  ·  ISSUE 09', fontFamily: SANS, fontSize: 28, bold: true, color: '#e2e8f0' },
        72,
        104,
        620,
        42
      );
      const title = makeTextLayer(
        w,
        h,
        'Headline',
        { text: 'APEX\nMACHINE', fontFamily: SANS, fontSize: 132, bold: true, lineHeight: 122, color: '#ffffff' },
        68,
        158,
        820,
        280
      );
      const specs = makeTextLayer(
        w,
        h,
        'Specs',
        { text: '1,600 HP  ·  TWIN-TURBO V8  ·  CARBON MONOCOQUE', fontFamily: SANS, fontSize: 26, bold: true, color: '#f8fafc', align: 'center' },
        72,
        1224,
        w - 144,
        46
      );
      return [photo, shade, graphics, eyebrow, title, specs];
    },
  },
  {
    id: 'instagram-post',
    name: 'Instagram Post',
    category: 'Social',
    width: 1080,
    height: 1080,
    previewBadge: '1:1',
    photo: '/templates/arched-door.jpg',
    tone: '#141d19',
    buildLayers: () => {
      const w = 1080;
      const h = 1080;
      const photo = makePhotoLayer('/templates/arched-door.jpg', '#141d19', w, h, { x: 0, y: 0, w, h: 770 }, 0.4, 0.5);
      const frame = makeLayer('Editorial Footer & Rule', w, h, (ctx) => {
        ctx.fillStyle = '#c8b58a';
        ctx.fillRect(0, 766, w, 4);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
        ctx.lineWidth = 2;
        ctx.strokeRect(32, 32, w - 64, 704);
        drawPill(ctx, 72, 62, 'AMSTERDAM', {
          font: '600 20px IBM Plex Sans, sans-serif',
          bg: 'rgba(16, 22, 19, 0.72)',
          fg: '#f4f6f2',
          border: 'rgba(200, 181, 138, 0.55)',
          padX: 20,
          height: 44,
        });
      });
      const kicker = makeTextLayer(
        w,
        h,
        'Issue Tag',
        { text: 'CITY JOURNAL  ·  NO. 04', fontFamily: SANS, fontSize: 22, bold: true, color: '#c8b58a' },
        72,
        806,
        520,
        36
      );
      const title = makeTextLayer(
        w,
        h,
        'Title',
        { text: 'The green door\non Kerkstraat', fontFamily: SERIF, fontSize: 68, lineHeight: 80, color: '#f4f6f2' },
        72,
        856,
        700,
        180
      );
      const handle = makeTextLayer(
        w,
        h,
        'Handle',
        { text: '@yourname', fontFamily: SANS, fontSize: 28, color: '#a9bcb1', align: 'right' },
        708,
        984,
        300,
        46
      );
      return [photo, frame, kicker, title, handle];
    },
  },
  {
    id: 'product-card',
    name: 'Product Promo Card',
    category: 'Commerce',
    width: 1200,
    height: 1200,
    previewBadge: '1:1',
    photo: '/templates/boots.jpg',
    tone: '#1b120e',
    buildLayers: () => {
      const w = 1200;
      const h = 1200;
      const photo = makePhotoLayer('/templates/boots.jpg', '#1b120e', w, h, { x: 0, y: 0, w, h }, 0.2, 0.5);
      const shade = makeLayer('Luxury Scrim', w, h, (ctx) => {
        const bot = ctx.createLinearGradient(0, h, 0, 620);
        bot.addColorStop(0, 'rgba(18, 12, 9, 0.96)');
        bot.addColorStop(0.55, 'rgba(18, 12, 9, 0.62)');
        bot.addColorStop(1, 'rgba(18, 12, 9, 0)');
        ctx.fillStyle = bot;
        ctx.fillRect(0, 620, w, h - 620);
        drawVignette(ctx, w, h, 0.35);
      });
      const badges = makeLayer('Drop Badge & Price Pill', w, h, (ctx) => {
        drawPill(ctx, 72, 68, 'LIMITED DROP  ·  FW26', {
          font: '700 22px IBM Plex Sans, sans-serif',
          bg: 'rgba(20, 14, 10, 0.78)',
          fg: '#f6d59b',
          border: 'rgba(246, 213, 155, 0.5)',
          padX: 24,
          height: 48,
        });
        ctx.strokeStyle = 'rgba(246, 213, 155, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(72, 928);
        ctx.lineTo(w - 72, 928);
        ctx.stroke();

        drawPill(ctx, w - 72, 982, '$180', {
          font: '700 50px IBM Plex Sans, sans-serif',
          bg: '#f6d59b',
          fg: '#1b120e',
          padX: 34,
          height: 92,
          alignRight: true,
        });
      });
      const title = makeTextLayer(
        w,
        h,
        'Product Name',
        { text: 'The Chukka Boot', fontFamily: SERIF, fontSize: 80, color: '#ffffff' },
        72,
        960,
        780,
        104
      );
      const note = makeTextLayer(
        w,
        h,
        'Note',
        { text: 'FULL-GRAIN LEATHER  ·  HAND STITCHED', fontFamily: SANS, fontSize: 26, bold: true, color: '#d8cfc8' },
        76,
        1076,
        760,
        44
      );
      return [photo, shade, badges, title, note];
    },
  },
  {
    id: 'food-menu-card',
    name: 'Food & Café Promo',
    category: 'Commerce',
    width: 1080,
    height: 1350,
    previewBadge: '4:5',
    photo: '/stock/rocket-pizza.jpg',
    tone: '#1b1a14',
    buildLayers: () => {
      const w = 1080;
      const h = 1350;
      const photo = makePhotoLayer('/stock/rocket-pizza.jpg', '#1b1a14', w, h, { x: 0, y: 0, w, h }, 0.52, 0.5);
      const shade = makeLayer('Warm Scrim', w, h, (ctx) => {
        const bot = ctx.createLinearGradient(0, h, 0, 740);
        bot.addColorStop(0, 'rgba(18, 17, 12, 0.96)');
        bot.addColorStop(0.55, 'rgba(18, 17, 12, 0.65)');
        bot.addColorStop(1, 'rgba(18, 17, 12, 0)');
        ctx.fillStyle = bot;
        ctx.fillRect(0, 740, w, h - 740);
      });
      const badges = makeLayer('Menu Pill & Frame', w, h, (ctx) => {
        drawPill(ctx, 64, 64, 'NEW SEASON MENU', {
          font: '700 22px IBM Plex Sans, sans-serif',
          bg: '#d97706',
          fg: '#ffffff',
          padX: 24,
          height: 48,
        });
        drawPill(ctx, w - 64, 1188, '$18', {
          font: '700 44px IBM Plex Sans, sans-serif',
          bg: '#fef3c7',
          fg: '#1f1a0e',
          padX: 30,
          height: 82,
          alignRight: true,
        });
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(68, 1082, 72, 5);
      });
      const title = makeTextLayer(
        w,
        h,
        'Dish Name',
        { text: 'Artisan\nBurrata Pizza', fontFamily: SERIF, fontSize: 88, lineHeight: 94, italic: true, color: '#fffbeb' },
        64,
        894,
        740,
        200
      );
      const desc = makeTextLayer(
        w,
        h,
        'Ingredients',
        { text: 'WOOD-FIRED CRUST · WILD ARUGULA · LEMON ZEST', fontFamily: SANS, fontSize: 24, bold: true, color: '#e5e0d5' },
        68,
        1120,
        760,
        46
      );
      const footer = makeTextLayer(
        w,
        h,
        'Restaurant',
        { text: 'La Forno Kitchen  ·  Daily 12–11 PM', fontFamily: SANS, fontSize: 28, color: '#d6d3d1' },
        68,
        1212,
        680,
        44
      );
      return [photo, shade, badges, title, desc, footer];
    },
  },
  {
    id: 'event-poster',
    name: 'Night Event Poster',
    category: 'Editorial',
    width: 1080,
    height: 1350,
    previewBadge: '4:5',
    photo: '/stock/harbour-skyline.jpg',
    tone: '#0e0b1a',
    buildLayers: () => {
      const w = 1080;
      const h = 1350;
      const photo = makePhotoLayer('/stock/harbour-skyline.jpg', '#0e0b1a', w, h, { x: 0, y: 0, w, h }, 0.5, 0.5);
      const shade = makeLayer('Neon Duotone Grade', w, h, (ctx) => {
        const g = ctx.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, 'rgba(30, 12, 62, 0.85)');
        g.addColorStop(0.5, 'rgba(10, 10, 22, 0.35)');
        g.addColorStop(1, 'rgba(7, 9, 20, 0.96)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      });
      const graphics = makeLayer('Frame & Date Pill', w, h, (ctx) => {
        ctx.strokeStyle = 'rgba(167, 139, 250, 0.5)';
        ctx.lineWidth = 3;
        ctx.strokeRect(42, 42, w - 84, h - 84);
        drawPill(ctx, w / 2, 96, 'ROOFTOP SESSIONS', {
          font: '700 22px IBM Plex Sans, sans-serif',
          bg: 'rgba(124, 58, 237, 0.88)',
          fg: '#ffffff',
          padX: 26,
          height: 48,
          align: 'center',
        });
        drawPill(ctx, 84, 1184, 'SAT 28 NOV  ·  21:00 LATE', {
          font: '700 26px IBM Plex Sans, sans-serif',
          bg: '#38bdf8',
          fg: '#06121e',
          padX: 28,
          height: 62,
        });
      });
      const title = makeTextLayer(
        w,
        h,
        'Event Title',
        { text: 'AFTER\nHOURS', fontFamily: SANS, fontSize: 162, bold: true, lineHeight: 146, color: '#ffffff', align: 'center' },
        0,
        214,
        w,
        320
      );
      const lineup = makeTextLayer(
        w,
        h,
        'Lineup',
        { text: 'LIVE ELECTRONIC SET  ·  HARBOUR DECK', fontFamily: SANS, fontSize: 30, bold: true, color: '#c4b5fd', align: 'center' },
        0,
        548,
        w,
        50
      );
      const venue = makeTextLayer(
        w,
        h,
        'Venue',
        { text: 'Pier 09 Observatory', fontFamily: SERIF, fontSize: 48, italic: true, color: '#f8fafc' },
        84,
        1096,
        740,
        66
      );
      return [photo, shade, graphics, title, lineup, venue];
    },
  },
  {
    id: 'instagram-story',
    name: 'Story / Reel Cover',
    category: 'Social',
    width: 1080,
    height: 1920,
    previewBadge: '9:16',
    photo: '/templates/torii-gates.jpg',
    tone: '#2c100d',
    buildLayers: () => {
      const w = 1080;
      const h = 1920;
      const photo = makePhotoLayer('/templates/torii-gates.jpg', '#2c100d', w, h, { x: 0, y: 0, w, h }, 0.5, 0.5);
      const shade = makeLayer('Editorial Gradient', w, h, (ctx) => {
        const top = ctx.createLinearGradient(0, 0, 0, 520);
        top.addColorStop(0, 'rgba(18, 7, 6, 0.72)');
        top.addColorStop(1, 'rgba(18, 7, 6, 0)');
        ctx.fillStyle = top;
        ctx.fillRect(0, 0, w, 520);

        const bot = ctx.createLinearGradient(0, h, 0, 960);
        bot.addColorStop(0, 'rgba(18, 7, 6, 0.94)');
        bot.addColorStop(0.55, 'rgba(18, 7, 6, 0.56)');
        bot.addColorStop(1, 'rgba(18, 7, 6, 0)');
        ctx.fillStyle = bot;
        ctx.fillRect(0, 960, w, h - 960);
      });
      const frame = makeLayer('Travel Frame & Pill', w, h, (ctx) => {
        ctx.strokeStyle = 'rgba(255, 245, 235, 0.36)';
        ctx.lineWidth = 2;
        ctx.strokeRect(48, 48, w - 96, h - 96);

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath();
        ctx.moveTo(160, 178);
        ctx.lineTo(310, 178);
        ctx.moveTo(w - 310, 178);
        ctx.lineTo(w - 160, 178);
        ctx.stroke();

        drawPill(ctx, w / 2, 1744, 'READ TRAVEL GUIDE  ↑', {
          font: '700 24px IBM Plex Sans, sans-serif',
          bg: 'rgba(255, 255, 255, 0.14)',
          fg: '#ffffff',
          border: 'rgba(255, 255, 255, 0.4)',
          padX: 34,
          height: 62,
          align: 'center',
        });
      });
      const tag = makeTextLayer(
        w,
        h,
        'Location Tag',
        { text: 'JAPAN  ·  DAY 03', fontFamily: SANS, fontSize: 30, bold: true, color: '#fde68a', align: 'center' },
        0,
        152,
        w,
        52
      );
      const title = makeTextLayer(
        w,
        h,
        'Title',
        { text: 'Kyoto', fontFamily: SERIF, fontSize: 256, italic: true, color: '#ffffff', align: 'center' },
        0,
        1292,
        w,
        290
      );
      const caption = makeTextLayer(
        w,
        h,
        'Caption',
        { text: 'a quiet walk before the crowds', fontFamily: SANS, fontSize: 42, color: '#f8ede3', align: 'center' },
        0,
        1588,
        w,
        68
      );
      return [photo, shade, frame, tag, title, caption];
    },
  },
  {
    id: 'whatsapp-status',
    name: 'WhatsApp Status',
    category: 'Social',
    width: 1080,
    height: 1920,
    previewBadge: '9:16',
    photo: '/stock/sea-sunset.jpg',
    tone: '#281711',
    buildLayers: () => {
      const w = 1080;
      const h = 1920;
      const photo = makePhotoLayer('/stock/sea-sunset.jpg', '#281711', w, h, { x: 0, y: 0, w, h }, 0.52, 0.5);
      const shade = makeLayer('Warm Dusk Grade', w, h, (ctx) => {
        const top = ctx.createLinearGradient(0, 0, 0, 960);
        top.addColorStop(0, 'rgba(20, 12, 16, 0.72)');
        top.addColorStop(1, 'rgba(20, 12, 16, 0)');
        ctx.fillStyle = top;
        ctx.fillRect(0, 0, w, 960);

        const bot = ctx.createLinearGradient(0, h, 0, 1380);
        bot.addColorStop(0, 'rgba(14, 10, 16, 0.82)');
        bot.addColorStop(1, 'rgba(14, 10, 16, 0)');
        ctx.fillStyle = bot;
        ctx.fillRect(0, 1380, w, h - 1380);
      });
      const ornament = makeLayer('Mood Pill & Rule', w, h, (ctx) => {
        drawPill(ctx, w / 2, 232, 'GOLDEN HOUR', {
          font: '700 24px IBM Plex Sans, sans-serif',
          bg: 'rgba(255, 255, 255, 0.14)',
          fg: '#fde68a',
          border: 'rgba(253, 230, 138, 0.48)',
          padX: 28,
          height: 54,
          align: 'center',
        });
        ctx.fillStyle = 'rgba(253, 230, 138, 0.75)';
        ctx.fillRect(w / 2 - 48, 636, 96, 4);
      });
      const quote = makeTextLayer(
        w,
        h,
        'Quote',
        { text: 'Chase the light,\nkeep the calm.', fontFamily: SERIF, fontSize: 112, lineHeight: 132, italic: true, color: '#ffffff', align: 'center' },
        0,
        326,
        w,
        290
      );
      const sub = makeTextLayer(
        w,
        h,
        'Subtitle',
        { text: 'SUNDAY  ·  EVENING NOTES', fontFamily: SANS, fontSize: 32, bold: true, color: '#f8fafc', align: 'center' },
        0,
        1710,
        w,
        56
      );
      return [photo, shade, ornament, quote, sub];
    },
  },
  {
    id: 'minimal-quote',
    name: 'Minimal Architecture',
    category: 'Editorial',
    width: 1080,
    height: 1080,
    previewBadge: '1:1',
    photo: '/stock/curved-tower.jpg',
    tone: '#e5e7eb',
    buildLayers: () => {
      const w = 1080;
      const h = 1080;
      // Gallery matte paper background
      const bg = makeGradientBg(w, h, '#f8fafc', '#eef1f5');
      const photo = makePhotoLayer(
        '/stock/curved-tower.jpg',
        '#cbd5e1',
        w,
        h,
        { x: 64, y: 64, w: w - 128, h: 720 },
        0.5,
        0.38,
        'Architecture Photo'
      );
      const rule = makeLayer('Gallery Rule', w, h, (ctx) => {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(64, 826, w - 128, 3);
      });
      const title = makeTextLayer(
        w,
        h,
        'Headline',
        { text: 'FORM FOLLOWS LIGHT', fontFamily: SANS, fontSize: 56, bold: true, color: '#0f172a' },
        64,
        856,
        760,
        84
      );
      const meta = makeTextLayer(
        w,
        h,
        'Meta',
        { text: 'ARCHITECTURAL MONOGRAPH  ·  LONDON', fontFamily: SANS, fontSize: 22, bold: true, color: '#64748b' },
        66,
        944,
        660,
        38
      );
      const issue = makeTextLayer(
        w,
        h,
        'Issue Number',
        { text: '07', fontFamily: SERIF, fontSize: 88, italic: true, color: '#0f172a', align: 'right' },
        826,
        858,
        190,
        118
      );
      return [bg, photo, rule, title, meta, issue];
    },
  },
  {
    id: 'passport-photo',
    name: 'Passport Photo (2×2")',
    category: 'Print',
    width: 600,
    height: 600,
    previewBadge: '300 DPI',
    tone: '#f8fafc',
    buildLayers: () => {
      const w = 600;
      const h = 600;
      const bg = makeGradientBg(w, h, '#ffffff', '#f1f5f9');

      const guide = makeLayer('Alignment Guide (Hide before export)', w, h, (ctx) => {
        drawCropMarks(ctx, 28, 28, w - 56, h - 56, 26, 'rgba(37, 99, 235, 0.78)', 2.5);

        // Eye-level tinted horizontal band
        ctx.fillStyle = 'rgba(37, 99, 235, 0.08)';
        ctx.fillRect(54, 218, w - 108, 60);

        if (typeof ctx.setLineDash === 'function') ctx.setLineDash([7, 6]);
        ctx.strokeStyle = 'rgba(37, 99, 235, 0.72)';
        ctx.lineWidth = 2.5;

        // Head oval
        ctx.beginPath();
        if (typeof ctx.ellipse === 'function') {
          ctx.ellipse(300, 248, 114, 152, 0, 0, Math.PI * 2);
        } else {
          ctx.arc(300, 248, 128, 0, Math.PI * 2);
        }
        ctx.stroke();

        // Shoulders arc
        ctx.beginPath();
        if (typeof ctx.ellipse === 'function') {
          ctx.ellipse(300, 560, 198, 134, 0, Math.PI, Math.PI * 2);
        } else {
          ctx.arc(300, 560, 170, Math.PI, Math.PI * 2);
        }
        ctx.stroke();

        // Eye-level & center axis lines
        ctx.strokeStyle = 'rgba(37, 99, 235, 0.48)';
        ctx.lineWidth = 1.75;
        ctx.beginPath();
        ctx.moveTo(54, 218);
        ctx.lineTo(546, 218);
        ctx.moveTo(54, 278);
        ctx.lineTo(546, 278);
        ctx.moveTo(300, 48);
        ctx.lineTo(300, 512);
        ctx.stroke();
        if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(37, 99, 235, 0.85)';
        ctx.font = '700 12px IBM Plex Sans, sans-serif';
        ctx.fillText('EYE ZONE', 60, 210);

        drawPill(ctx, 300, 526, '2×2 IN · 300 DPI · BIOMETRIC', {
          font: '700 13px IBM Plex Sans, sans-serif',
          bg: 'rgba(37, 99, 235, 0.1)',
          fg: '#1d4ed8',
          border: 'rgba(37, 99, 235, 0.35)',
          padX: 16,
          height: 30,
          align: 'center',
        });
      });

      return [bg, guide];
    },
  },
];

/**
 * Renders and caches a real pixel thumbnail of a template's multi-layer composition
 * at its true aspect ratio, freeing temporary full-resolution layer canvases right away.
 */
export function renderTemplateThumbnailDataUrl(
  tpl: ReadyTemplate,
  maxW = 900,
  maxH = 640
): string {
  const loaded = !tpl.photo || photoCache.has(tpl.photo) || previewPhotoCache.has(tpl.photo);
  const key = `${tpl.id}:${maxW}x${maxH}:${loaded}`;
  const cached = thumbnailCache.get(key);
  if (cached) return cached;

  const scale = Math.min(maxW / Math.max(1, tpl.width), maxH / Math.max(1, tpl.height));
  const outW = Math.max(24, Math.round(tpl.width * scale));
  const outH = Math.max(24, Math.round(tpl.height * scale));
  const thumb = createCanvas(outW, outH);
  const tctx = thumb.getContext('2d');
  if (!tctx) return '';

  let layers: Layer[] = [];
  try {
    drawingPreview = true;
    try {
      layers = tpl.buildLayers();
    } finally {
      drawingPreview = false;
    }
    tctx.save();
    tctx.scale(scale, scale);
    Compositor.compositeLayers(layers, tctx, tpl.width, tpl.height, false);
    tctx.restore();

    const htmlCanvas = thumb as unknown as HTMLCanvasElement;
    if (typeof htmlCanvas.toDataURL === 'function') {
      const url = htmlCanvas.toDataURL('image/jpeg', 0.9);
      if (url && url !== 'data:,') {
        thumbnailCache.set(key, url);
        return url;
      }
    }
    return '';
  } finally {
    for (const l of layers) {
      l.canvas.width = 0;
      l.canvas.height = 0;
    }
    thumb.width = 0;
    thumb.height = 0;
  }
}

export function clearTemplateThumbnailCache(): void {
  thumbnailCache.clear();
}
