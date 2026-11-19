import { CreatorElement, ElementCategory } from '../../data/creatorElements';

/**
 * Online unlimited vector sticker & icon loader backed by the public,
 * zero-key, CORS-enabled Iconify API (200,000+ open-source SVGs).
 */

const ICONIFY_API = 'https://api.iconify.design';

/** Colorful sticker-first collections tried before general icon sets. */
const COLOR_STICKER_PREFIXES =
  'fluent-emoji,noto,twemoji,flat-color-icons,openmoji,fxemoji,emojione';

export const CATEGORY_ICON_SEEDS: Record<ElementCategory, string[]> = {
  All: ['sparkle', 'star', 'fire', 'crown', 'rocket', 'heart', 'trophy', 'music', 'camera', 'gem'],
  'Social & Creator': ['youtube', 'instagram', 'chat', 'share', 'like', 'bell', 'video', 'microphone', 'podcast'],
  'Gaming & Streaming': ['game', 'controller', 'sword', 'shield', 'trophy', 'skull', 'dragon', 'lightning', 'joystick'],
  'Sale & Badges': ['sale', 'discount', 'tag', 'shopping', 'gift', 'percent', 'price', 'bag', 'ticket'],
  'Seals & Stamps': ['medal', 'award', 'ribbon', 'verified', 'check', 'certificate', 'star', 'crown'],
  'UI & Callouts': ['message', 'notification', 'chart', 'graph', 'calendar', 'clock', 'search', 'settings', 'bookmark'],
  'Typography & Titles': ['megaphone', 'newspaper', 'sparkles', 'fire', 'lightning', 'flag', 'ribbon'],
  'Mockups & Devices': ['phone', 'laptop', 'desktop', 'tablet', 'camera', 'headphones', 'watch', 'screen'],
  'Arrows & Pointers': ['arrow', 'cursor', 'pointer', 'direction', 'compass', 'target', 'refresh'],
  'Geometric & Shapes': ['diamond', 'hexagon', 'star', 'circle', 'triangle', 'crystal', 'cube', 'prism'],
  'VFX & Emojis': ['fire', 'explosion', 'sparkles', 'lightning', 'magic', 'rainbow', 'party', 'cool', 'heart'],
  'Festive & Lifestyle': ['party', 'cake', 'coffee', 'flower', 'sun', 'moon', 'lamp', 'balloon', 'travel', 'food'],
  'Frames & Ribbons': ['frame', 'border', 'ribbon', 'banner', 'wreath', 'laurel', 'badge'],
};

interface IconifySearchResponse {
  icons?: string[];
  total?: number;
}

function formatIconTitle(iconId: string): string {
  const [, rawName = iconId] = iconId.split(':');
  return rawName
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function buildIconifySvgUrl(iconId: string): string {
  const [prefix, name] = iconId.split(':');
  if (!prefix || !name) return '';
  return `${ICONIFY_API}/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg`;
}

export function getSeedForCategory(category: ElementCategory, step: number): string {
  const seeds = CATEGORY_ICON_SEEDS[category] || CATEGORY_ICON_SEEDS.All;
  return seeds[Math.abs(step) % seeds.length];
}

export async function fetchOnlineElements(
  query: string,
  options: {
    category?: ElementCategory;
    start?: number;
    limit?: number;
    preferColor?: boolean;
    signal?: AbortSignal;
  } = {}
): Promise<CreatorElement[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  const limit = Math.max(8, Math.min(48, options.limit ?? 24));
  const start = Math.max(0, options.start ?? 0);
  const category: ElementCategory = options.category && options.category !== 'All'
    ? options.category
    : 'VFX & Emojis';

  const fetchBatch = async (prefixes?: string, offset = start): Promise<string[]> => {
    const params = new URLSearchParams({
      query: trimmed,
      limit: String(limit),
    });
    if (offset > 0) params.set('start', String(offset));
    if (prefixes) params.set('prefixes', prefixes);

    const res = await fetch(`${ICONIFY_API}/search?${params.toString()}`, {
      signal: options.signal,
    });
    if (!res.ok) return [];
    const data = (await res.json()) as IconifySearchResponse;
    return Array.isArray(data.icons) ? data.icons : [];
  };

  let iconIds: string[] = [];

  // Try colorful sticker sets first when browsing/preferColor is enabled, then
  // top up from the full Iconify catalog so results never run dry.
  if (options.preferColor !== false) {
    iconIds = await fetchBatch(COLOR_STICKER_PREFIXES, start);
    if (iconIds.length === 0 && start > 0) {
      iconIds = await fetchBatch(COLOR_STICKER_PREFIXES, 0);
    }
  }
  if (iconIds.length < limit) {
    let general = await fetchBatch(undefined, start);
    if (general.length === 0 && start > 0) {
      general = await fetchBatch(undefined, 0);
    }
    const seen = new Set(iconIds);
    for (const id of general) {
      if (!seen.has(id)) {
        seen.add(id);
        iconIds.push(id);
        if (iconIds.length >= limit) break;
      }
    }
  }

  return iconIds
    .map((iconId): CreatorElement | null => {
      const svgUrl = buildIconifySvgUrl(iconId);
      if (!svgUrl) return null;
      const [prefix = 'icon', rawName = iconId] = iconId.split(':');
      return {
        id: `online-${iconId.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
        title: formatIconTitle(iconId),
        category,
        tags: [trimmed.toLowerCase(), prefix.toLowerCase(), ...rawName.split(/[-_]+/)],
        width: 200,
        height: 200,
        svg: '',
        svgUrl,
        isOnline: true,
      };
    })
    .filter((item): item is CreatorElement => item !== null);
}

/** Resolves an element's raw SVG markup (fetches remote Iconify SVG on demand). */
export async function resolveElementSvg(element: CreatorElement): Promise<string> {
  if (element.svg && element.svg.includes('<svg')) {
    return element.svg;
  }
  if (!element.svgUrl) {
    throw new Error('Vector SVG source unavailable');
  }
  const res = await fetch(element.svgUrl);
  if (!res.ok) {
    throw new Error(`Could not download vector asset (${res.status})`);
  }
  const text = await res.text();
  if (!text.includes('<svg')) {
    throw new Error('Invalid vector SVG response');
  }
  return text;
}
