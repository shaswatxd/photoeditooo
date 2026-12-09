/**
 * Built-in vector stickers, arrows, badges, and callouts for thumbnails and annotations.
 * Each item is a clean 100×100 viewBox SVG path that renders crisply at any size.
 */

export type StickerCategory = 'arrows' | 'badges' | 'callouts' | 'icons';

export interface VectorSticker {
  id: string;
  name: string;
  category: StickerCategory;
  /** SVG path `d` strings in a 0..100 coordinate space. */
  paths: string[];
  defaultFill: string;
  defaultStroke?: string;
}

export const VECTOR_STICKERS: VectorSticker[] = [
  // Arrows
  {
    id: 'arrow-right',
    name: 'Bold Arrow',
    category: 'arrows',
    paths: ['M10 38 H56 V18 L92 50 L56 82 V62 H10 Z'],
    defaultFill: '#ef4444',
    defaultStroke: '#ffffff',
  },
  {
    id: 'arrow-curved',
    name: 'Curved Pointer',
    category: 'arrows',
    paths: ['M16 78 C20 34 46 24 66 28 V14 L92 38 L66 60 V46 C48 44 34 54 30 82 Z'],
    defaultFill: '#f59e0b',
    defaultStroke: '#0f172a',
  },
  {
    id: 'arrow-diag',
    name: 'Diagonal Arrow',
    category: 'arrows',
    paths: ['M18 70 L58 30 L44 16 H84 V56 L70 42 L30 82 Z'],
    defaultFill: '#3b82f6',
    defaultStroke: '#ffffff',
  },
  {
    id: 'arrow-double',
    name: 'Double Arrow',
    category: 'arrows',
    paths: ['M8 50 L32 24 V39 H68 V24 L92 50 L68 76 V61 H32 V76 Z'],
    defaultFill: '#10b981',
    defaultStroke: '#0f172a',
  },

  // Badges
  {
    id: 'badge-burst',
    name: 'Starburst Seal',
    category: 'badges',
    paths: [
      'M50 6 L61 18 L77 14 L80 30 L94 38 L86 52 L94 66 L80 74 L77 90 L61 86 L50 96 L39 86 L23 90 L20 74 L6 66 L14 52 L6 38 L20 30 L23 14 L39 18 Z',
    ],
    defaultFill: '#f59e0b',
    defaultStroke: '#ffffff',
  },
  {
    id: 'badge-verified',
    name: 'Verified Badge',
    category: 'badges',
    paths: [
      'M50 8 L63 14 L77 15 L84 28 L93 39 L89 53 L93 67 L82 77 L75 89 L61 89 L50 96 L39 89 L25 89 L18 77 L7 67 L11 53 L7 39 L16 28 L23 15 L37 14 Z',
      'M34 51 L45 62 L68 38 L74 44 L45 73 L28 57 Z',
    ],
    defaultFill: '#3b82f6',
    defaultStroke: '#ffffff',
  },
  {
    id: 'badge-crown',
    name: 'Crown',
    category: 'badges',
    paths: ['M12 76 L20 30 L40 50 L50 22 L60 50 L80 30 L88 76 Z M14 82 H86 V89 H14 Z'],
    defaultFill: '#eab308',
    defaultStroke: '#0f172a',
  },
  {
    id: 'badge-bolt',
    name: 'Lightning Bolt',
    category: 'badges',
    paths: ['M58 6 L18 56 H46 L38 94 L82 42 H54 Z'],
    defaultFill: '#facc15',
    defaultStroke: '#0f172a',
  },
  {
    id: 'badge-flame',
    name: 'Hot Flame',
    category: 'badges',
    paths: [
      'M52 8 C66 24 84 40 82 62 C80 80 67 92 50 92 C33 92 18 80 18 61 C18 47 26 36 33 28 C33 38 38 43 42 44 C40 30 44 18 52 8 Z',
    ],
    defaultFill: '#f97316',
    defaultStroke: '#fef08a',
  },

  // Callouts
  {
    id: 'callout-speech',
    name: 'Speech Bubble',
    category: 'callouts',
    paths: ['M12 18 H88 A8 8 0 0 1 96 26 V64 A8 8 0 0 1 88 72 H42 L20 90 V72 H12 A8 8 0 0 1 4 64 V26 A8 8 0 0 1 12 18 Z'],
    defaultFill: '#ffffff',
    defaultStroke: '#0f172a',
  },
  {
    id: 'callout-pill',
    name: 'Label Pill',
    category: 'callouts',
    paths: ['M26 24 H74 A26 26 0 0 1 74 76 H26 A26 26 0 0 1 26 24 Z'],
    defaultFill: '#ef4444',
    defaultStroke: '#ffffff',
  },
  {
    id: 'callout-alert',
    name: 'Alert Triangle',
    category: 'callouts',
    paths: ['M50 10 L92 86 H8 Z'],
    defaultFill: '#f59e0b',
    defaultStroke: '#0f172a',
  },

  // Icons
  {
    id: 'icon-star',
    name: 'Five-Point Star',
    category: 'icons',
    paths: ['M50 8 L62 36 L92 38 L69 58 L76 88 L50 72 L24 88 L31 58 L8 38 L38 36 Z'],
    defaultFill: '#facc15',
    defaultStroke: '#0f172a',
  },
  {
    id: 'icon-heart',
    name: 'Heart',
    category: 'icons',
    paths: ['M50 86 C20 66 10 50 10 34 C10 20 21 12 33 12 C41 12 47 16 50 23 C53 16 59 12 67 12 C79 12 90 20 90 34 C90 50 80 66 50 86 Z'],
    defaultFill: '#ec4899',
    defaultStroke: '#ffffff',
  },
  {
    id: 'icon-play',
    name: 'Play Button',
    category: 'icons',
    paths: ['M18 18 H82 A12 12 0 0 1 94 30 V70 A12 12 0 0 1 82 82 H18 A12 12 0 0 1 6 70 V30 A12 12 0 0 1 18 18 Z', 'M42 34 L68 50 L42 66 Z'],
    defaultFill: '#ef4444',
    defaultStroke: '#ffffff',
  },
  {
    id: 'icon-sparkle',
    name: 'Sparkle',
    category: 'icons',
    paths: ['M50 6 Q54 46 94 50 Q54 54 50 94 Q46 54 6 50 Q46 46 50 6 Z'],
    defaultFill: '#38bdf8',
    defaultStroke: '#ffffff',
  },
];

/** Builds a standalone SVG string for a sticker at `size × size` px. */
export function buildStickerSvg(
  sticker: VectorSticker,
  fill: string,
  stroke: string,
  strokeWidth: number,
  size: number
): string {
  const safeSize = Math.max(16, Math.round(size));
  const sw = Math.max(0, Math.min(12, strokeWidth));
  const pathEls = sticker.paths
    .map((d, idx) => {
      // Secondary inner path (e.g., checkmark / play triangle) uses stroke color as contrast fill
      const pathFill = idx === 0 ? fill : stroke || '#ffffff';
      const pathStroke = idx === 0 && sw > 0 ? ` stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"` : '';
      return `<path d="${d}" fill="${pathFill}"${pathStroke} />`;
    })
    .join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${safeSize}" height="${safeSize}" viewBox="0 0 100 100">${pathEls}</svg>`;
}
