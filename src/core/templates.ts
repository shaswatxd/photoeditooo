import { Layer } from './Layer';
import { TextData } from '../types/editor';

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

function makeGradientBg(
  width: number,
  height: number,
  from: string,
  to: string,
  accentCircle?: { x: number; y: number; r: number; color: string }
): Layer {
  const bg = new Layer({ name: 'Background', width, height });
  const grad = bg.ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, from);
  grad.addColorStop(1, to);
  bg.ctx.fillStyle = grad;
  bg.ctx.fillRect(0, 0, width, height);

  if (accentCircle) {
    const rad = bg.ctx.createRadialGradient(
      accentCircle.x,
      accentCircle.y,
      0,
      accentCircle.x,
      accentCircle.y,
      accentCircle.r
    );
    rad.addColorStop(0, accentCircle.color);
    rad.addColorStop(1, 'rgba(0,0,0,0)');
    bg.ctx.fillStyle = rad;
    bg.ctx.fillRect(0, 0, width, height);
  }
  return bg;
}

function makeTextLayer(
  docW: number,
  docH: number,
  name: string,
  textData: TextData,
  x: number,
  y: number
): Layer {
  const layer = new Layer({
    name,
    width: docW,
    height: docH,
    type: 'text',
    textData,
  });
  layer.x = x;
  layer.y = y;
  layer.renderTextLayer();
  return layer;
}

function makeAccentPill(
  docW: number,
  docH: number,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  fill: string,
  radius = 12
): Layer {
  const layer = new Layer({ name, width: docW, height: docH });
  const ctx = layer.ctx;
  ctx.fillStyle = fill;
  ctx.beginPath();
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
  ctx.fill();
  return layer;
}

export const READY_TEMPLATES: ReadyTemplate[] = [
  {
    id: 'youtube-thumbnail',
    name: 'YouTube Thumbnail',
    category: 'Video',
    width: 1280,
    height: 720,
    previewGradient: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 55%, #ec4899 100%)',
    previewBadge: '16:9',
    buildLayers: () => {
      const w = 1280;
      const h = 720;
      const bg = makeGradientBg(w, h, '#0f172a', '#1e1b4b', {
        x: 980,
        y: 360,
        r: 460,
        color: 'rgba(236, 72, 153, 0.38)',
      });
      const badge = makeAccentPill(w, h, 'Badge Pill', 72, 120, 220, 52, '#f59e0b', 10);
      const badgeText = makeTextLayer(
        w,
        h,
        'Badge Label',
        {
          text: 'NEW VIDEO',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 28,
          bold: true,
          color: '#0f172a',
          align: 'left',
        },
        96,
        130
      );
      const headline = makeTextLayer(
        w,
        h,
        'Headline',
        {
          text: 'HOW TO EDIT\nLIKE A PRO',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 108,
          bold: true,
          color: '#ffffff',
          align: 'left',
          strokeColor: '#000000',
          strokeWidth: 4,
        },
        72,
        215
      );
      const subtitle = makeTextLayer(
        w,
        h,
        'Subtitle',
        {
          text: 'Drop your portrait or cutout photo on the right ->',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 32,
          bold: false,
          color: '#cbd5e1',
          align: 'left',
        },
        76,
        525
      );
      return [bg, badge, badgeText, headline, subtitle];
    },
  },
  {
    id: 'instagram-post',
    name: 'Instagram Post',
    category: 'Social',
    width: 1080,
    height: 1080,
    previewGradient: 'linear-gradient(135deg, #f97316 0%, #ec4899 100%)',
    previewBadge: '1:1',
    buildLayers: () => {
      const w = 1080;
      const h = 1080;
      const bg = makeGradientBg(w, h, '#18181b', '#27272a', {
        x: 540,
        y: 260,
        r: 520,
        color: 'rgba(249, 115, 22, 0.35)',
      });
      const card = makeAccentPill(w, h, 'Card Frame', 90, 140, 900, 800, 'rgba(255,255,255,0.06)', 32);
      const title = makeTextLayer(
        w,
        h,
        'Title',
        {
          text: 'CREATE SOMETHING\nWORTH SHARING.',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 76,
          bold: true,
          color: '#f8fafc',
          align: 'left',
        },
        150,
        360
      );
      const handle = makeTextLayer(
        w,
        h,
        'Handle',
        {
          text: '@yourhandle',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 34,
          bold: false,
          color: '#fb923c',
          align: 'left',
        },
        150,
        820
      );
      return [bg, card, title, handle];
    },
  },
  {
    id: 'instagram-story',
    name: 'Story / Reel Cover',
    category: 'Social',
    width: 1080,
    height: 1920,
    previewGradient: 'linear-gradient(160deg, #7c3aed 0%, #06b6d4 100%)',
    previewBadge: '9:16',
    buildLayers: () => {
      const w = 1080;
      const h = 1920;
      const bg = makeGradientBg(w, h, '#0f172a', '#1e1b4b', {
        x: 540,
        y: 650,
        r: 680,
        color: 'rgba(6, 182, 212, 0.35)',
      });
      const pill = makeAccentPill(w, h, 'CTA Button', 240, 1520, 600, 110, '#3b82f6', 55);
      const title = makeTextLayer(
        w,
        h,
        'Story Headline',
        {
          text: 'WEEKEND\nDROP',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 132,
          bold: true,
          color: '#ffffff',
          align: 'left',
        },
        130,
        660
      );
      const cta = makeTextLayer(
        w,
        h,
        'CTA Label',
        {
          text: 'TAP TO EXPLORE',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 40,
          bold: true,
          color: '#ffffff',
          align: 'left',
        },
        365,
        1552
      );
      return [bg, pill, title, cta];
    },
  },
  {
    id: 'linkedin-banner',
    name: 'LinkedIn Banner',
    category: 'Profile',
    width: 1584,
    height: 396,
    previewGradient: 'linear-gradient(135deg, #0f172a 0%, #1d4ed8 100%)',
    previewBadge: '4:1',
    buildLayers: () => {
      const w = 1584;
      const h = 396;
      const bg = makeGradientBg(w, h, '#0b1120', '#1e3a8a', {
        x: 1320,
        y: 198,
        r: 420,
        color: 'rgba(56, 189, 248, 0.3)',
      });
      const accent = makeAccentPill(w, h, 'Accent Bar', 520, 118, 8, 160, '#38bdf8', 4);
      const nameLayer = makeTextLayer(
        w,
        h,
        'Your Name',
        {
          text: 'YOUR NAME',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 64,
          bold: true,
          color: '#f8fafc',
          align: 'left',
        },
        560,
        122
      );
      const roleLayer = makeTextLayer(
        w,
        h,
        'Role & Tagline',
        {
          text: 'Product Designer · Creative Technologist · yoursite.com',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 30,
          bold: false,
          color: '#93c5fd',
          align: 'left',
        },
        560,
        214
      );
      return [bg, accent, nameLayer, roleLayer];
    },
  },
  {
    id: 'product-card',
    name: 'Product Promo Card',
    category: 'Commerce',
    width: 1200,
    height: 1200,
    previewGradient: 'linear-gradient(145deg, #f8fafc 0%, #cbd5e1 100%)',
    previewBadge: '1:1',
    buildLayers: () => {
      const w = 1200;
      const h = 1200;
      const bg = makeGradientBg(w, h, '#f8fafc', '#e2e8f0');
      const tag = makeAccentPill(w, h, 'Price Tag', 80, 80, 240, 68, '#111827', 34);
      const tagText = makeTextLayer(
        w,
        h,
        'Price Text',
        {
          text: '50% OFF',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 34,
          bold: true,
          color: '#ffffff',
          align: 'left',
        },
        126,
        96
      );
      const title = makeTextLayer(
        w,
        h,
        'Product Name',
        {
          text: 'STUDIO EDITION',
          fontFamily: 'IBM Plex Sans, sans-serif',
          fontSize: 68,
          bold: true,
          color: '#0f172a',
          align: 'left',
        },
        80,
        1020
      );
      return [bg, tag, tagText, title];
    },
  },
  {
    id: 'passport-photo',
    name: 'Passport Photo (2×2")',
    category: 'Print',
    width: 600,
    height: 600,
    previewGradient: 'linear-gradient(180deg, #ffffff 0%, #e5e7eb 100%)',
    previewBadge: '300 DPI',
    buildLayers: () => {
      const w = 600;
      const h = 600;
      const bg = makeGradientBg(w, h, '#ffffff', '#f8fafc');
      // Toggleable alignment guide layer (user hides it before export)
      const guide = new Layer({ name: 'Alignment Guide (Hide before export)', width: w, height: h });
      const ctx = guide.ctx;
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.55)';
      ctx.lineWidth = 2;
      if (typeof ctx.setLineDash === 'function') ctx.setLineDash([6, 6]);
      ctx.beginPath();
      if (typeof ctx.ellipse === 'function') {
        ctx.ellipse(300, 275, 130, 175, 0, 0, Math.PI * 2);
      } else {
        ctx.arc(300, 275, 150, 0, Math.PI * 2);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(60, 250);
      ctx.lineTo(540, 250);
      ctx.stroke();
      return [bg, guide];
    },
  },
];
