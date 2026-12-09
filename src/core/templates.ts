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
  previewGradient: string;
  previewBadge: string;
  buildLayers: () => Layer[];
}

const thumbnailCache = new Map<string, string>();

function makeLayer(
  name: string,
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D) => void
): Layer {
  const layer = new Layer({ name, width, height });
  draw(layer.ctx);
  return layer;
}

function drawRoundedBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number
): void {
  const r = Math.min(radius, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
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

function drawLandscapeArtwork(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  palette: {
    skyTop: string;
    skyBottom: string;
    sun: string;
    ridgeBack: string;
    ridgeFront: string;
    border: string;
  }
): void {
  ctx.save();
  drawRoundedBox(ctx, x, y, w, h, 4);
  const sky = ctx.createLinearGradient(x, y, x, y + h);
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(1, palette.skyBottom);
  ctx.fillStyle = sky;
  ctx.fill();

  // Warm sun disc
  const sunX = x + w * 0.64;
  const sunY = y + h * 0.42;
  const sunR = Math.min(w, h) * 0.16;
  ctx.fillStyle = palette.sun;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.fill();

  // Distant ridge
  ctx.fillStyle = palette.ridgeBack;
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.72);
  ctx.lineTo(x + w * 0.28, y + h * 0.56);
  ctx.lineTo(x + w * 0.56, y + h * 0.68);
  ctx.lineTo(x + w * 0.84, y + h * 0.52);
  ctx.lineTo(x + w, y + h * 0.62);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();

  // Foreground ridge
  ctx.fillStyle = palette.ridgeFront;
  ctx.beginPath();
  ctx.moveTo(x, y + h * 0.84);
  ctx.lineTo(x + w * 0.36, y + h * 0.7);
  ctx.lineTo(x + w * 0.72, y + h * 0.82);
  ctx.lineTo(x + w, y + h * 0.74);
  ctx.lineTo(x + w, y + h);
  ctx.lineTo(x, y + h);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = palette.border;
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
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

function makeTextLayer(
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

export const READY_TEMPLATES: ReadyTemplate[] = [
  {
    id: 'youtube-thumbnail',
    name: 'YouTube Thumbnail',
    category: 'Video',
    width: 1280,
    height: 720,
    previewGradient: 'linear-gradient(135deg, #111317 0%, #1d2027 100%)',
    previewBadge: '16:9',
    buildLayers: () => {
      const w = 1280;
      const h = 720;
      const bg = makeGradientBg(w, h, '#101216', '#191c22', {
        x: 960,
        y: 340,
        r: 460,
        color: 'rgba(217, 155, 67, 0.16)',
      });

      const frame = makeLayer('Subject Frame', w, h, (ctx) => {
        const fx = 736;
        const fy = 78;
        const fw = 472;
        const fh = 564;

        ctx.fillStyle = '#17191f';
        drawRoundedBox(ctx, fx, fy, fw, fh, 12);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Subtle studio silhouette inside cutout frame
        const rim = ctx.createRadialGradient(fx + fw * 0.52, fy + fh * 0.4, 20, fx + fw * 0.52, fy + fh * 0.4, 260);
        rim.addColorStop(0, 'rgba(245, 158, 11, 0.18)');
        rim.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = rim;
        ctx.fillRect(fx, fy, fw, fh);

        ctx.fillStyle = 'rgba(255,255,255,0.08)';
        ctx.beginPath();
        ctx.arc(fx + fw / 2, fy + fh * 0.38, 72, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        if (typeof ctx.ellipse === 'function') {
          ctx.ellipse(fx + fw / 2, fy + fh * 0.78, 146, 115, 0, Math.PI, Math.PI * 2);
        } else {
          ctx.arc(fx + fw / 2, fy + fh * 0.78, 130, Math.PI, Math.PI * 2);
        }
        ctx.closePath();
        ctx.fill();

        drawCropMarks(ctx, fx + 18, fy + 18, fw - 36, fh - 36, 20, '#f59e0b', 2.5);
      });

      const accentRule = makeLayer('Accent Bar', w, h, (ctx) => {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(72, 114, 5, 38);
      });

      const kicker = makeTextLayer(
        w,
        h,
        'Kicker',
        {
          text: 'COLOR WORKFLOW  ·  EP. 14',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 24,
          bold: true,
          color: '#f59e0b',
          align: 'left',
        },
        92,
        118
      );

      const headline = makeTextLayer(
        w,
        h,
        'Headline',
        {
          text: 'THE 5-STEP\nCOLOR PASS',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 94,
          lineHeight: 102,
          bold: true,
          color: '#f8fafc',
          align: 'left',
        },
        72,
        192
      );

      const subtitle = makeTextLayer(
        w,
        h,
        'Subtitle',
        {
          text: 'Exposure, skin tones & film contrast',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 30,
          bold: false,
          color: '#a1a1aa',
          align: 'left',
        },
        74,
        432
      );

      const meta = makeTextLayer(
        w,
        h,
        'Timecode',
        {
          text: '14:28  ·  BEFORE & AFTER',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 22,
          bold: true,
          color: '#71717a',
          align: 'left',
        },
        74,
        594
      );

      return [bg, frame, accentRule, kicker, headline, subtitle, meta];
    },
  },
  {
    id: 'instagram-post',
    name: 'Instagram Post',
    category: 'Social',
    width: 1080,
    height: 1080,
    previewGradient: 'linear-gradient(145deg, #f2efe8 0%, #e7e1d5 100%)',
    previewBadge: '1:1',
    buildLayers: () => {
      const w = 1080;
      const h = 1080;
      const bg = makeGradientBg(w, h, '#f3efe6', '#e8e2d5');

      const mat = makeLayer('Editorial Mat', w, h, (ctx) => {
        ctx.strokeStyle = 'rgba(24, 24, 27, 0.14)';
        ctx.lineWidth = 2;
        ctx.strokeRect(48, 48, w - 96, h - 96);

        // Minimal sunlit architectural arch & window shadow frame
        const fx = 96;
        const fy = 134;
        const fw = 888;
        const fh = 536;
        const wallGrad = ctx.createLinearGradient(fx, fy, fx + fw, fy + fh);
        wallGrad.addColorStop(0, '#cfd5d1');
        wallGrad.addColorStop(1, '#9ca7a0');
        ctx.fillStyle = wallGrad;
        ctx.fillRect(fx, fy, fw, fh);

        // Soft diagonal sunlight across concrete wall
        ctx.fillStyle = 'rgba(255, 250, 240, 0.42)';
        ctx.beginPath();
        ctx.moveTo(fx, fy);
        ctx.lineTo(fx + fw * 0.58, fy);
        ctx.lineTo(fx + fw * 0.24, fy + fh);
        ctx.lineTo(fx, fy + fh);
        ctx.closePath();
        ctx.fill();

        // Deep architectural doorway arch on the right
        ctx.fillStyle = '#23272b';
        ctx.beginPath();
        ctx.arc(fx + fw * 0.66, fy + fh * 0.56, 155, Math.PI, Math.PI * 2);
        ctx.lineTo(fx + fw * 0.66 + 155, fy + fh);
        ctx.lineTo(fx + fw * 0.66 - 155, fy + fh);
        ctx.closePath();
        ctx.fill();

        // Horizon step line
        ctx.fillStyle = '#181a1d';
        ctx.fillRect(fx, fy + fh * 0.84, fw, fh * 0.16);

        ctx.strokeStyle = 'rgba(24, 24, 27, 0.18)';
        ctx.lineWidth = 2;
        ctx.strokeRect(fx, fy, fw, fh);
      });

      const issue = makeTextLayer(
        w,
        h,
        'Issue Label',
        {
          text: 'ISSUE 04',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 24,
          bold: true,
          color: '#57534e',
          align: 'left',
        },
        96,
        82,
        420,
        60
      );

      const archive = makeTextLayer(
        w,
        h,
        'Archive Label',
        {
          text: 'AUTUMN ARCHIVE',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 24,
          bold: false,
          color: '#78716c',
          align: 'right',
        },
        564,
        82,
        420,
        60
      );

      const title = makeTextLayer(
        w,
        h,
        'Title',
        {
          text: 'Quiet Light,\nRaw Texture.',
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSize: 74,
          lineHeight: 84,
          bold: false,
          color: '#18181b',
          align: 'left',
        },
        96,
        720
      );

      const handle = makeTextLayer(
        w,
        h,
        'Caption',
        {
          text: '@studio.journal  ·  35MM FILM',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 24,
          bold: true,
          color: '#78716c',
          align: 'left',
        },
        96,
        946
      );

      return [bg, mat, issue, archive, title, handle];
    },
  },
  {
    id: 'instagram-story',
    name: 'Story / Reel Cover',
    category: 'Social',
    width: 1080,
    height: 1920,
    previewGradient: 'linear-gradient(160deg, #161514 0%, #24211e 100%)',
    previewBadge: '9:16',
    buildLayers: () => {
      const w = 1080;
      const h = 1920;
      const bg = makeGradientBg(w, h, '#141312', '#1e1c1a');

      const filmFrame = makeLayer('Film Frame', w, h, (ctx) => {
        drawLandscapeArtwork(ctx, 112, 240, 856, 1020, {
          skyTop: '#262120',
          skyBottom: '#4b342b',
          sun: '#d97745',
          ridgeBack: '#2d2320',
          ridgeFront: '#171413',
          border: 'rgba(255, 255, 255, 0.14)',
        });

        ctx.strokeStyle = 'rgba(255,255,255,0.12)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(112, 180);
        ctx.lineTo(968, 180);
        ctx.moveTo(112, 1780);
        ctx.lineTo(968, 1780);
        ctx.stroke();
      });

      const masthead = makeTextLayer(
        w,
        h,
        'Masthead',
        {
          text: 'FIELD NOTES  ·  SERIES II',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 28,
          bold: true,
          color: '#d6d3d1',
          align: 'center',
        },
        0,
        122
      );

      const frameMeta = makeTextLayer(
        w,
        h,
        'Frame Tag',
        {
          text: 'FRAME 08  ·  KODAK PORTRA 400',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 24,
          bold: true,
          color: '#a8a29e',
          align: 'left',
        },
        112,
        1312
      );

      const title = makeTextLayer(
        w,
        h,
        'Story Headline',
        {
          text: 'KYOTO\nMORNING',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 118,
          lineHeight: 122,
          bold: true,
          color: '#fafaf9',
          align: 'left',
        },
        112,
        1380
      );

      const caption = makeTextLayer(
        w,
        h,
        'Caption',
        {
          text: 'Natural light study  —  swipe up',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 30,
          bold: false,
          color: '#a8a29e',
          align: 'left',
        },
        112,
        1678
      );

      return [bg, filmFrame, masthead, frameMeta, title, caption];
    },
  },
  {
    id: 'linkedin-banner',
    name: 'LinkedIn Banner',
    category: 'Profile',
    width: 1584,
    height: 396,
    previewGradient: 'linear-gradient(135deg, #101216 0%, #191d26 100%)',
    previewBadge: '4:1',
    buildLayers: () => {
      const w = 1584;
      const h = 396;
      const bg = makeGradientBg(w, h, '#101217', '#181c24');

      const grid = makeLayer('Architectural Grid', w, h, (ctx) => {
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        for (const gx of [460, 1020, 1460]) {
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, h);
        }
        ctx.moveTo(0, 88);
        ctx.lineTo(w, 88);
        ctx.moveTo(0, 308);
        ctx.lineTo(w, 308);
        ctx.stroke();

        // Accent vertical bar
        ctx.fillStyle = '#60a5fa';
        ctx.fillRect(516, 122, 4, 152);
      });

      const nameLayer = makeTextLayer(
        w,
        h,
        'Your Name',
        {
          text: 'ALEXA MERCER',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 58,
          bold: true,
          color: '#f4f5fb',
          align: 'left',
        },
        552,
        118
      );

      const roleLayer = makeTextLayer(
        w,
        h,
        'Role & Specialty',
        {
          text: 'Staff Product Designer  ·  Design Systems',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 28,
          bold: false,
          color: '#cbd5e1',
          align: 'left',
        },
        552,
        196
      );

      const siteLayer = makeTextLayer(
        w,
        h,
        'Website',
        {
          text: 'alexamercer.design',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 22,
          bold: true,
          color: '#60a5fa',
          align: 'left',
        },
        552,
        244
      );

      return [bg, grid, nameLayer, roleLayer, siteLayer];
    },
  },
  {
    id: 'product-card',
    name: 'Product Promo Card',
    category: 'Commerce',
    width: 1200,
    height: 1200,
    previewGradient: 'linear-gradient(145deg, #ebe7df 0%, #ded9ce 100%)',
    previewBadge: '1:1',
    buildLayers: () => {
      const w = 1200;
      const h = 1200;
      const bg = makeGradientBg(w, h, '#ece8df', '#ddd7cb');

      const studioStage = makeLayer('Studio Plinth', w, h, (ctx) => {
        ctx.strokeStyle = 'rgba(24, 24, 27, 0.14)';
        ctx.lineWidth = 2;
        ctx.strokeRect(56, 56, w - 112, h - 112);

        // Soft studio floor shadow
        ctx.fillStyle = 'rgba(24, 24, 27, 0.08)';
        ctx.beginPath();
        if (typeof ctx.ellipse === 'function') {
          ctx.ellipse(600, 770, 230, 34, 0, 0, Math.PI * 2);
        } else {
          ctx.arc(600, 770, 140, 0, Math.PI * 2);
        }
        ctx.fill();

        // Matte stone circular pedestal + minimal timepiece silhouette
        ctx.fillStyle = '#cfC9bc';
        ctx.beginPath();
        ctx.arc(600, 520, 220, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#1c1d21';
        ctx.beginPath();
        ctx.arc(600, 520, 128, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#52525b';
        ctx.lineWidth = 6;
        ctx.stroke();

        // Minimal dial hands
        ctx.strokeStyle = '#f5f5f4';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(600, 520);
        ctx.lineTo(600, 444);
        ctx.moveTo(600, 520);
        ctx.lineTo(656, 550);
        ctx.stroke();

        // Top & bottom divider lines
        ctx.strokeStyle = 'rgba(24, 24, 27, 0.14)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(100, 166);
        ctx.lineTo(1100, 166);
        ctx.moveTo(100, 926);
        ctx.lineTo(1100, 926);
        ctx.stroke();
      });

      const spec = makeTextLayer(
        w,
        h,
        'Spec Label',
        {
          text: 'SERIES 02  ·  ANODIZED STEEL',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 24,
          bold: true,
          color: '#57534e',
          align: 'left',
        },
        100,
        108
      );

      const title = makeTextLayer(
        w,
        h,
        'Product Name',
        {
          text: 'CHRONO FIELD',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 70,
          bold: true,
          color: '#18181b',
          align: 'left',
        },
        100,
        966
      );

      const subspec = makeTextLayer(
        w,
        h,
        'Edition Note',
        {
          text: 'Limited studio run  ·  40mm case',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 26,
          bold: false,
          color: '#57534e',
          align: 'left',
        },
        100,
        1054
      );

      const price = makeTextLayer(
        w,
        h,
        'Price',
        {
          text: '$240',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 52,
          bold: true,
          color: '#18181b',
          align: 'right',
        },
        800,
        984,
        300,
        100
      );

      return [bg, studioStage, spec, title, subspec, price];
    },
  },
  {
    id: 'passport-photo',
    name: 'Passport Photo (2×2")',
    category: 'Print',
    width: 600,
    height: 600,
    previewGradient: 'linear-gradient(180deg, #ffffff 0%, #f1f5f9 100%)',
    previewBadge: '300 DPI',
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
  maxW = 460,
  maxH = 260
): string {
  const key = `${tpl.id}:${maxW}x${maxH}`;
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
      const url = htmlCanvas.toDataURL('image/png');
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
