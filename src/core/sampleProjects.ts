import { Layer } from './Layer';
import {
  ReadyTemplate,
  SANS,
  SERIF,
  makeLayer,
  makePhotoLayer,
  makeShade,
  makeTextLayer,
} from './templates';
import { createSampleProject } from '../assets/sampleImage';
import type { AdjustmentData, LayerStyles } from '../types/editor';

/**
 * A finished, layered project to explore the editor with. Photo samples use the CC0
 * photos shipped in public/stock (sources in public/stock/CREDITS.md), so they open
 * without any third-party request.
 */
export interface SampleProject extends ReadyTemplate {
  /** What the layers show off, in a few words. */
  features: string;
  /** Shown on the card; a test keeps it equal to what `buildLayers` returns. */
  layerCount: number;
}

function makeAdjustment(name: string, width: number, height: number, adjustment: AdjustmentData): Layer {
  const layer = new Layer({ name, width, height, type: 'adjustment', adjustment });
  // Matches the store's own adjustment layers, which always come with a mask.
  layer.addMask(true);
  return layer;
}

function withStyles(layer: Layer, styles: LayerStyles): Layer {
  layer.styles = styles;
  return layer;
}

const LAKE = '/stock/moraine-lake.jpg';
const COFFEE = '/stock/pouring-coffee.jpg';
const BRIDGE = '/stock/bridge-night.jpg';
const PORTRAIT = '/stock/flower-crown.jpg';

export const SAMPLE_PROJECTS: SampleProject[] = [
  {
    id: 'sample-lake-poster',
    name: 'Mountain Lake Poster',
    category: 'Sample',
    width: 1600,
    height: 1064,
    previewBadge: '3:2',
    photo: LAKE,
    tone: '#1c2026',
    features: 'Adjustment layer, soft light glow, editable text',
    layerCount: 6,
    buildLayers: () => {
      const w = 1600;
      const h = 1064;
      const photo = makePhotoLayer(LAKE, '#1c2026', w, h, { x: 0, y: 0, w, h }, 0.5, 0.5, 'Photo');
      const glow = makeLayer('Morning Glow', w, h, (ctx) => {
        const grad = ctx.createRadialGradient(1180, 220, 40, 1180, 220, 900);
        grad.addColorStop(0, 'rgba(255, 186, 120, 0.95)');
        grad.addColorStop(1, 'rgba(255, 186, 120, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      });
      glow.blendMode = 'soft-light';
      glow.opacity = 0.7;
      const vivid = makeAdjustment('Hue/Saturation', w, h, {
        type: 'hue-saturation',
        params: { hue: 0, saturation: 14 },
      });
      const shade = makeShade(w, h, [0, h], [0, 640], 0.85);
      const title = withStyles(
        makeTextLayer(w, h, 'Title', { text: 'MORAINE LAKE', fontFamily: SANS, fontSize: 124, bold: true, color: '#ffffff', align: 'center' }, 0, 772, w, 150),
        { dropShadow: { enabled: true, color: '#000000', blur: 24, offsetX: 0, offsetY: 6, opacity: 0.45 } }
      );
      const subtitle = makeTextLayer(w, h, 'Subtitle', { text: 'Banff National Park, Canada', fontFamily: SANS, fontSize: 40, color: '#e8edf2', align: 'center' }, 0, 920, w, 60);
      return [photo, glow, vivid, shade, title, subtitle];
    },
  },
  {
    id: 'sample-cafe-promo',
    name: 'Café Promo Post',
    category: 'Sample',
    width: 1080,
    height: 1350,
    previewBadge: '4:5',
    photo: COFFEE,
    tone: '#2a1d16',
    features: 'Contrast layer, warm color blend, layer styles',
    layerCount: 8,
    buildLayers: () => {
      const w = 1080;
      const h = 1350;
      const photo = makePhotoLayer(COFFEE, '#2a1d16', w, h, { x: 0, y: 0, w, h }, 0.55, 0.5, 'Photo');
      const punch = makeAdjustment('Brightness/Contrast', w, h, {
        type: 'brightness-contrast',
        params: { brightness: 4, contrast: 12 },
      });
      const warmth = makeLayer('Warm Tone', w, h, (ctx) => {
        ctx.fillStyle = '#ffb347';
        ctx.fillRect(0, 0, w, h);
      });
      warmth.blendMode = 'soft-light';
      warmth.opacity = 0.3;
      const shade = makeShade(w, h, [0, 0], [0, 620], 0.88);
      const title = makeTextLayer(w, h, 'Title', { text: 'Slow\nmornings', fontFamily: SERIF, fontSize: 132, lineHeight: 142, italic: true, color: '#fff8ef' }, 72, 96, 900, 300);
      const note = makeTextLayer(w, h, 'Note', { text: 'Iced lattes, poured to order', fontFamily: SANS, fontSize: 40, color: '#f1e4d6' }, 76, 404, 900, 60);
      const badge = withStyles(
        makeLayer('Badge', w, h, (ctx) => {
          ctx.fillStyle = '#fff8ef';
          ctx.beginPath();
          if (typeof ctx.roundRect === 'function') {
            ctx.roundRect(72, 1170, 360, 96, 48);
          } else {
            ctx.rect(72, 1170, 360, 96);
          }
          ctx.fill();
        }),
        { dropShadow: { enabled: true, color: '#000000', blur: 22, offsetX: 0, offsetY: 8, opacity: 0.4 } }
      );
      const badgeText = makeTextLayer(w, h, 'Badge Text', { text: 'Open 7 to 7', fontFamily: SANS, fontSize: 40, bold: true, color: '#2a1d16', align: 'center' }, 72, 1194, 360, 60);
      return [photo, punch, warmth, shade, title, note, badge, badgeText];
    },
  },
  {
    id: 'sample-neon-night',
    name: 'Neon City Night',
    category: 'Sample',
    width: 1600,
    height: 1060,
    previewBadge: '3:2',
    photo: BRIDGE,
    tone: '#16121c',
    features: 'Screen and multiply blends, outer glow text',
    layerCount: 6,
    buildLayers: () => {
      const w = 1600;
      const h = 1060;
      const photo = makePhotoLayer(BRIDGE, '#16121c', w, h, { x: 0, y: 0, w, h }, 0.5, 0.5, 'Photo');
      const grade = makeAdjustment('Hue/Saturation', w, h, {
        type: 'hue-saturation',
        params: { hue: -8, saturation: 22 },
      });
      const neon = makeLayer('Neon Wash', w, h, (ctx) => {
        const grad = ctx.createLinearGradient(0, 0, w, h);
        grad.addColorStop(0, '#ff2bd6');
        grad.addColorStop(1, '#22d3ee');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      });
      neon.blendMode = 'screen';
      neon.opacity = 0.22;
      const vignette = makeLayer('Vignette', w, h, (ctx) => {
        const grad = ctx.createRadialGradient(w / 2, h / 2, h * 0.35, w / 2, h / 2, w * 0.72);
        grad.addColorStop(0, '#ffffff');
        grad.addColorStop(1, '#2a2438');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      });
      vignette.blendMode = 'multiply';
      const title = withStyles(
        makeTextLayer(w, h, 'Title', { text: 'AFTER DARK', fontFamily: SANS, fontSize: 150, bold: true, color: '#ffffff' }, 90, 96, 1100, 180),
        { outerGlow: { enabled: true, color: '#ff4fd8', blur: 28, opacity: 0.85 } }
      );
      const caption = makeTextLayer(w, h, 'Caption', { text: 'City lights after sunset', fontFamily: SANS, fontSize: 42, color: '#d9e6ff' }, 96, 280, 900, 60);
      return [photo, grade, neon, vignette, title, caption];
    },
  },
  {
    id: 'sample-bloom-portrait',
    name: 'Bloom Portrait',
    category: 'Sample',
    width: 1600,
    height: 1067,
    previewBadge: '3:2',
    photo: PORTRAIT,
    tone: '#e9b54a',
    features: 'Portrait retouch layers, try Select Subject',
    layerCount: 5,
    buildLayers: () => {
      const w = 1600;
      const h = 1067;
      const photo = makePhotoLayer(PORTRAIT, '#e9b54a', w, h, { x: 0, y: 0, w, h }, 0.5, 0.5, 'Photo');
      const lift = makeAdjustment('Brightness/Contrast', w, h, {
        type: 'brightness-contrast',
        params: { brightness: 5, contrast: 8 },
      });
      const glow = makeLayer('Soft Glow', w, h, (ctx) => {
        const grad = ctx.createRadialGradient(820, 420, 60, 820, 420, 760);
        grad.addColorStop(0, 'rgba(255, 236, 200, 0.9)');
        grad.addColorStop(1, 'rgba(255, 236, 200, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, h);
      });
      glow.blendMode = 'screen';
      glow.opacity = 0.35;
      const title = makeTextLayer(w, h, 'Title', { text: 'Bloom', fontFamily: SERIF, fontSize: 168, italic: true, color: '#3b2508' }, 72, 360, 470, 200);
      const caption = makeTextLayer(w, h, 'Caption', { text: 'Spring portraits', fontFamily: SANS, fontSize: 38, color: '#4d3412' }, 80, 568, 460, 60);
      return [photo, lift, glow, title, caption];
    },
  },
  {
    id: 'sample-synthwave',
    name: 'Synthwave Poster',
    category: 'Sample',
    width: 1200,
    height: 800,
    previewBadge: '3:2',
    tone: '#0e111a',
    features: 'Drawn art layers, opens even offline',
    layerCount: 7,
    buildLayers: () => createSampleProject(),
  },
];

/** The sample opened by "Open sample image". */
export const FEATURED_SAMPLE = SAMPLE_PROJECTS[0];

/** The drawn sample needs no download, so it is the fallback when a photo can't load. */
export const OFFLINE_SAMPLE = SAMPLE_PROJECTS[SAMPLE_PROJECTS.length - 1];

export function sampleFileName(sample: Pick<SampleProject, 'name'>): string {
  return `sample-${sample.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')}`;
}
