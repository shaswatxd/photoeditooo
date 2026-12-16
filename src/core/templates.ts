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
  /** CC0 photo in public/templates; see CREDITS.md there. */
  photo?: string;
  /** Shown behind the photo until it has loaded. */
  tone: string;
  buildLayers: () => Layer[];
}

const thumbnailCache = new Map<string, string>();
const photoCache = new Map<string, HTMLImageElement>();

/** Loads a template's photo and fonts; call before `buildLayers`. */
export async function loadTemplateAssets(tpl: ReadyTemplate): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.load) {
    await Promise.all([
      document.fonts.load('400 32px "IBM Plex Sans"'),
      document.fonts.load('700 32px "IBM Plex Sans"'),
    ]).catch(() => undefined);
  }
  if (!tpl.photo || photoCache.has(tpl.photo)) return;
  const img = new Image();
  img.src = tpl.photo;
  await img.decode();
  photoCache.set(tpl.photo, img);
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
  // Top-left
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);
  // Top-right
  ctx.moveTo(x + w - len, y);
  ctx.lineTo(x + w, y);
  ctx.lineTo(x + w, y + len);
  // Bottom-left
  ctx.moveTo(x, y + h - len);
  ctx.lineTo(x, y + h);
  ctx.lineTo(x + len, y + h);
  // Bottom-right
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
    const img = photoCache.get(src);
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
  strength: number
): Layer {
  return makeLayer('Shade', width, height, (ctx) => {
    const grad = ctx.createLinearGradient(from[0], from[1], to[0], to[1]);
    grad.addColorStop(0, `rgba(8, 9, 12, ${strength})`);
    grad.addColorStop(0.5, `rgba(8, 9, 12, ${strength * 0.55})`);
    grad.addColorStop(1, 'rgba(8, 9, 12, 0)');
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
    tone: '#2a2320',
    buildLayers: () => {
      const w = 1280;
      const h = 720;
      const photo = makePhotoLayer('/templates/camera.jpg', '#2a2320', w, h, { x: 0, y: 0, w, h }, 0.5, 0.45);
      const shade = makeShade(w, h, [0, 0], [900, 0], 0.88);
      const marker = makeLayer('Highlight', w, h, (ctx) => {
        ctx.fillStyle = '#ffd43b';
        ctx.fillRect(56, 394, 574, 172);
      });
      const lead = makeTextLayer(w, h, 'Headline', { text: 'FIX YOUR', fontFamily: SANS, fontSize: 134, bold: true, color: '#ffffff' }, 72, 226, 700, 170);
      const punch = makeTextLayer(w, h, 'Highlighted Word', { text: 'COLORS', fontFamily: SANS, fontSize: 134, bold: true, color: '#16130a' }, 78, 400, 560, 170);
      const sub = makeTextLayer(w, h, 'Subtitle', { text: 'in 5 simple steps', fontFamily: SANS, fontSize: 44, color: '#ffffff' }, 74, 598, 600, 70);
      return [photo, shade, marker, lead, punch, sub];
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
    tone: '#1f2b26',
    buildLayers: () => {
      const w = 1080;
      const h = 1080;
      const photo = makePhotoLayer('/templates/arched-door.jpg', '#1f2b26', w, h, { x: 0, y: 0, w, h: 800 }, 0.4, 0.5);
      const title = makeTextLayer(w, h, 'Title', { text: 'The green door\non Kerkstraat', fontFamily: SERIF, fontSize: 70, lineHeight: 82, color: '#f4f6f2' }, 72, 852, 700, 180);
      const handle = makeTextLayer(w, h, 'Handle', { text: '@yourname', fontFamily: SANS, fontSize: 30, color: '#a9bcb1', align: 'right' }, 708, 976, 300, 50);
      return [photo, title, handle];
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
    tone: '#3a1712',
    buildLayers: () => {
      const w = 1080;
      const h = 1920;
      const photo = makePhotoLayer('/templates/torii-gates.jpg', '#3a1712', w, h, { x: 0, y: 0, w, h }, 0.5, 0.5);
      const shade = makeShade(w, h, [0, h], [0, 960], 0.9);
      const title = makeTextLayer(w, h, 'Title', { text: 'Kyoto', fontFamily: SERIF, fontSize: 250, italic: true, color: '#ffffff', align: 'center' }, 0, 1390, w, 300);
      const caption = makeTextLayer(w, h, 'Caption', { text: 'a walk before the crowds', fontFamily: SANS, fontSize: 46, color: '#ffffff', align: 'center' }, 0, 1680, w, 70);
      return [photo, shade, title, caption];
    },
  },
  {
    id: 'whatsapp-status',
    name: 'WhatsApp Status',
    category: 'Social',
    width: 1080,
    height: 1920,
    previewBadge: '9:16',
    photo: '/templates/fog-forest.jpg',
    tone: '#232b27',
    buildLayers: () => {
      const w = 1080;
      const h = 1920;
      const photo = makePhotoLayer('/templates/fog-forest.jpg', '#232b27', w, h, { x: 0, y: 0, w, h }, 0.5, 0.5);
      const shade = makeShade(w, h, [0, 0], [0, 1100], 0.85);
      const greeting = makeTextLayer(w, h, 'Greeting', { text: 'GOOD MORNING', fontFamily: SANS, fontSize: 40, bold: true, color: '#d9e6df', align: 'center' }, 0, 330, w, 60);
      const quote = makeTextLayer(w, h, 'Quote', { text: 'Slow mornings,\nquiet mind.', fontFamily: SERIF, fontSize: 112, lineHeight: 128, italic: true, color: '#ffffff', align: 'center' }, 0, 430, w, 280);
      return [photo, shade, greeting, quote];
    },
  },
  {
    id: 'profile-dp',
    name: 'Profile Photo (DP)',
    category: 'Profile',
    width: 1080,
    height: 1080,
    previewBadge: 'Round',
    tone: '#2b1f3d',
    buildLayers: () => {
      const w = 1080;
      const h = 1080;
      const c = w / 2;
      const bg = makeGradientBg(w, h, '#ff7a59', '#7b2ff7', { x: 300, y: 260, r: 700, color: 'rgba(255, 214, 102, 0.55)' });
      const ring = makeLayer('Ring', w, h, (ctx) => {
        ctx.beginPath();
        ctx.arc(c, c, 470, 0, Math.PI * 2);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.lineWidth = 18;
        ctx.stroke();
      });
      const initials = makeTextLayer(w, h, 'Initials', { text: 'AM', fontFamily: SANS, fontSize: 360, bold: true, color: '#ffffff', align: 'center' }, 0, 330, w, 430);
      // WhatsApp, Instagram and others show the photo as a circle; anything outside it is cut off.
      const guide = makeLayer('Round crop guide (show to place your photo)', w, h, (ctx) => {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
        ctx.beginPath();
        ctx.rect(0, 0, w, h);
        ctx.arc(c, c, c, 0, Math.PI * 2, true);
        ctx.fill('evenodd');
      });
      guide.visible = false;
      return [bg, ring, initials, guide];
    },
  },
  {
    id: 'linkedin-banner',
    name: 'LinkedIn Banner',
    category: 'Profile',
    width: 1584,
    height: 396,
    previewBadge: '4:1',
    photo: '/templates/fog-forest.jpg',
    tone: '#232b27',
    buildLayers: () => {
      const w = 1584;
      const h = 396;
      const photo = makePhotoLayer('/templates/fog-forest.jpg', '#232b27', w, h, { x: 0, y: 0, w, h }, 0.5, 0.62);
      // Text sits on the right: the profile picture covers the lower left.
      const shade = makeShade(w, h, [w, 0], [520, 0], 0.82);
      const name = makeTextLayer(w, h, 'Your Name', { text: 'Alexa Mercer', fontFamily: SANS, fontSize: 76, bold: true, color: '#ffffff', align: 'right' }, 784, 118, 720, 100);
      const role = makeTextLayer(w, h, 'Role', { text: 'Product designer, design systems', fontFamily: SANS, fontSize: 32, color: '#e4e9e6', align: 'right' }, 784, 224, 720, 50);
      return [photo, shade, name, role];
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
    tone: '#241a15',
    buildLayers: () => {
      const w = 1200;
      const h = 1200;
      const photo = makePhotoLayer('/templates/boots.jpg', '#241a15', w, h, { x: 0, y: 0, w, h }, 0.2, 0.5);
      const shade = makeShade(w, h, [0, h], [0, 700], 0.92);
      const title = makeTextLayer(w, h, 'Product Name', { text: 'The Chukka Boot', fontFamily: SERIF, fontSize: 82, color: '#ffffff' }, 72, 988, 760, 110);
      const note = makeTextLayer(w, h, 'Note', { text: 'Full-grain leather, hand stitched', fontFamily: SANS, fontSize: 32, color: '#d8cfc8' }, 74, 1098, 700, 50);
      const price = makeTextLayer(w, h, 'Price', { text: '$180', fontFamily: SANS, fontSize: 64, bold: true, color: '#ffffff', align: 'right' }, 828, 1074, 300, 90);
      return [photo, shade, title, note, price];
    },
  },
  {
    id: 'passport-photo',
    name: 'Passport Photo (2×2")',
    category: 'Print',
    width: 600,
    height: 600,
    previewBadge: '300 DPI',
    tone: '#ffffff',
    buildLayers: () => {
      const w = 600;
      const h = 600;
      const bg = makeGradientBg(w, h, '#ffffff', '#f8fafc');

      const guide = makeLayer('Alignment Guide (Hide before export)', w, h, (ctx) => {
        // Outer print crop marks
        drawCropMarks(ctx, 36, 36, w - 72, h - 72, 24, 'rgba(37, 99, 235, 0.72)', 2.5);

        if (typeof ctx.setLineDash === 'function') ctx.setLineDash([7, 6]);
        ctx.strokeStyle = 'rgba(37, 99, 235, 0.7)';
        ctx.lineWidth = 2.5;

        // Head oval
        ctx.beginPath();
        if (typeof ctx.ellipse === 'function') {
          ctx.ellipse(300, 250, 114, 155, 0, 0, Math.PI * 2);
        } else {
          ctx.arc(300, 250, 130, 0, Math.PI * 2);
        }
        ctx.stroke();

        // Shoulders arc
        ctx.beginPath();
        if (typeof ctx.ellipse === 'function') {
          ctx.ellipse(300, 560, 196, 135, 0, Math.PI, Math.PI * 2);
        } else {
          ctx.arc(300, 560, 170, Math.PI, Math.PI * 2);
        }
        ctx.stroke();

        // Eye-level zone lines
        ctx.strokeStyle = 'rgba(37, 99, 235, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(56, 224);
        ctx.lineTo(544, 224);
        ctx.moveTo(56, 276);
        ctx.lineTo(544, 276);
        ctx.stroke();
        if (typeof ctx.setLineDash === 'function') ctx.setLineDash([]);

        ctx.fillStyle = 'rgba(37, 99, 235, 0.8)';
        ctx.font = '600 18px IBM Plex Sans, sans-serif';
        ctx.fillText('2×2 IN  ·  300 DPI', 52, 548);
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
  const loaded = !tpl.photo || photoCache.has(tpl.photo);
  const key = `${tpl.id}:${maxW}x${maxH}:${loaded}`;
  const cached = thumbnailCache.get(key);
  if (cached) return cached;

  const scale = Math.min(maxW / Math.max(1, tpl.width), maxH / Math.max(1, tpl.height));
  const outW = Math.max(24, Math.round(tpl.width * scale));
  const outH = Math.max(24, Math.round(tpl.height * scale));
  const thumb = createCanvas(outW, outH);
  const tctx = thumb.getContext('2d');
  if (!tctx) return '';

  const layers = tpl.buildLayers();
  try {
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
