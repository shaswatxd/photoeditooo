import { CreatorElement, ElementCategory } from '../../data/creatorElements';
import { MONO_PREVIEW_COLOR } from './svgPrepare';

/**
 * Online unlimited vector sticker & icon loader backed by the public,
 * zero-key, CORS-enabled Iconify API (200,000+ open-source SVGs).
 */

const ICONIFY_API = 'https://api.iconify.design';

/**
 * Colorful sticker-first collections tried before general icon sets so
 * Stickers & Badges always prioritizes rich multi-color graphics.
 */
const COLOR_STICKER_PREFIXES =
  'fluent-emoji,noto,twemoji,flat-color-icons,openmoji,fxemoji,emojione,streamline-emojis,vscode-icons,skill-icons,logos,circle-flags';

export const CATEGORY_ICON_SEEDS: Record<ElementCategory, string[]> = {
  All: [
    'sparkle',
    'star',
    'fire',
    'crown',
    'rocket',
    'heart',
    'trophy',
    'music',
    'camera',
    'gem',
    'lightning',
    'party',
    'gift',
    'medal',
  ],
  'Social & Creator': [
    'youtube',
    'instagram',
    'chat',
    'share',
    'like',
    'bell',
    'video',
    'microphone',
    'podcast',
    'camera',
    'megaphone',
  ],
  'Gaming & Streaming': [
    'game',
    'controller',
    'sword',
    'shield',
    'trophy',
    'skull',
    'dragon',
    'lightning',
    'joystick',
    'alien',
    'robot',
  ],
  'Sale & Badges': [
    'sale',
    'discount',
    'tag',
    'shopping',
    'gift',
    'percent',
    'price',
    'bag',
    'ticket',
    'cart',
    'money',
  ],
  'Seals & Stamps': [
    'medal',
    'award',
    'ribbon',
    'verified',
    'check',
    'certificate',
    'star',
    'crown',
    'badge',
    'shield',
  ],
  'UI & Callouts': [
    'message',
    'notification',
    'chart',
    'graph',
    'calendar',
    'clock',
    'search',
    'settings',
    'bookmark',
    'folder',
    'window',
  ],
  'Typography & Titles': [
    'megaphone',
    'newspaper',
    'sparkles',
    'fire',
    'lightning',
    'flag',
    'ribbon',
    'label',
    'speaker',
  ],
  'Mockups & Devices': [
    'phone',
    'laptop',
    'desktop',
    'tablet',
    'camera',
    'headphones',
    'watch',
    'screen',
    'keyboard',
    'speaker',
  ],
  'Arrows & Pointers': [
    'arrow',
    'cursor',
    'pointer',
    'direction',
    'compass',
    'target',
    'refresh',
    'next',
    'back',
  ],
  'Geometric & Shapes': [
    'diamond',
    'hexagon',
    'star',
    'circle',
    'triangle',
    'crystal',
    'cube',
    'prism',
    'shape',
    'polygon',
  ],
  'VFX & Emojis': [
    'fire',
    'explosion',
    'sparkles',
    'lightning',
    'magic',
    'rainbow',
    'party',
    'cool',
    'heart',
    'smile',
    'sunglasses',
  ],
  'Festive & Lifestyle': [
    'party',
    'cake',
    'coffee',
    'flower',
    'sun',
    'moon',
    'lamp',
    'balloon',
    'travel',
    'food',
    'pizza',
    'music',
  ],
  'Frames & Ribbons': [
    'frame',
    'border',
    'ribbon',
    'banner',
    'wreath',
    'laurel',
    'badge',
    'decoration',
  ],
};

interface IconifySearchResponse {
  icons?: string[];
  total?: number;
}

interface IconifyIconEntry {
  body: string;
  width?: number;
  height?: number;
  left?: number;
  top?: number;
}

interface IconifyBatchJsonResponse {
  prefix?: string;
  width?: number;
  height?: number;
  icons?: Record<string, IconifyIconEntry>;
  aliases?: Record<string, { parent: string; width?: number; height?: number; left?: number; top?: number }>;
}

const batchCache = new Map<string, CreatorElement[]>();

/**
 * Fetches inline `<svg>` markup for many Iconify icons in a single HTTP request
 * per prefix (`/{prefix}.json?icons=...`), avoiding browser 429 rate-limits
 * caused by firing 30+ parallel `<img>` SVG requests at once.
 */
async function hydrateIconifySvgs(
  iconIds: string[],
  signal?: AbortSignal
): Promise<Map<string, string>> {
  const result = new Map<string, string>();
  const byPrefix = new Map<string, string[]>();

  for (const id of iconIds) {
    const [prefix, name] = id.split(':');
    if (!prefix || !name) continue;
    const list = byPrefix.get(prefix) ?? [];
    list.push(name);
    byPrefix.set(prefix, list);
  }

  await Promise.all(
    Array.from(byPrefix.entries()).map(async ([prefix, names]) => {
      try {
        const res = await fetch(
          `${ICONIFY_API}/${encodeURIComponent(prefix)}.json?icons=${names.map(encodeURIComponent).join(',')}`,
          { signal }
        );
        if (!res.ok) return;
        const data = (await res.json()) as IconifyBatchJsonResponse;
        const defaultW = data.width ?? 24;
        const defaultH = data.height ?? 24;
        const icons = data.icons ?? {};
        const aliases = data.aliases ?? {};

        for (const name of names) {
          const alias = aliases[name];
          const entry = icons[name] ?? (alias ? icons[alias.parent] : undefined);
          if (!entry?.body) continue;

          const w = alias?.width ?? entry.width ?? defaultW;
          const h = alias?.height ?? entry.height ?? defaultH;
          const left = alias?.left ?? entry.left ?? 0;
          const top = alias?.top ?? entry.top ?? 0;
          const body = entry.body.replace(/currentColor/g, MONO_PREVIEW_COLOR);

          result.set(
            `${prefix}:${name}`,
            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${left} ${top} ${w} ${h}">${body}</svg>`
          );
        }
      } catch {
        // Ignore individual prefix errors; caller can fall back to svgUrl if needed
      }
    })
  );

  return result;
}

function formatIconTitle(iconId: string): string {
  const [, rawName = iconId] = iconId.split(':');
  return rawName
    .replace(/[-_]+/g, ' ')
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

/**
 * Builds an Iconify SVG URL. Passing `color` ensures monochrome `currentColor`
 * icons render crisply on dark studio surfaces instead of invisible black,
 * while multi-color sticker sets keep their full palette.
 */
export function buildIconifySvgUrl(
  iconId: string,
  color: string = MONO_PREVIEW_COLOR
): string {
  const [prefix, name] = iconId.split(':');
  if (!prefix || !name) return '';
  const encodedColor = encodeURIComponent(color);
  return `${ICONIFY_API}/${encodeURIComponent(prefix)}/${encodeURIComponent(name)}.svg?color=${encodedColor}`;
}

export function getSeedForCategory(category: ElementCategory, step: number): string {
  const seeds = CATEGORY_ICON_SEEDS[category] || CATEGORY_ICON_SEEDS.All;
  return seeds[Math.abs(step) % seeds.length];
}

/** Keeps the artwork's own aspect ratio, with the longer side at 200. */
export function iconSize(svg: string): { width: number; height: number } {
  const box = svg.match(/viewBox="\s*[-\d.]+\s+[-\d.]+\s+([\d.]+)\s+([\d.]+)/);
  const w = Number(box?.[1]) || 1;
  const h = Number(box?.[2]) || 1;
  const scale = 200 / Math.max(w, h);
  return { width: Math.round(w * scale), height: Math.round(h * scale) };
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

  const limit = Math.max(8, Math.min(64, options.limit ?? 32));
  const start = Math.max(0, options.start ?? 0);
  const category: ElementCategory = options.category ?? 'All';

  const cacheKey = `${trimmed.toLowerCase()}|${category}|${start}|${limit}|${options.preferColor !== false}`;
  const cached = batchCache.get(cacheKey);
  if (cached) return cached;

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

  // Try colorful sticker sets first, then top up from the full Iconify catalog
  // so every search & category always returns a rich batch.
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

  const svgMap = await hydrateIconifySvgs(iconIds, options.signal);

  const mapped = iconIds
    .map((iconId): CreatorElement | null => {
      const inlineSvg = svgMap.get(iconId) ?? '';
      const svgUrl = buildIconifySvgUrl(iconId);
      if (!inlineSvg && !svgUrl) return null;
      const [prefix = 'icon', rawName = iconId] = iconId.split(':');
      return {
        id: `online-${iconId.replace(/[^a-zA-Z0-9_-]/g, '-')}`,
        title: formatIconTitle(iconId),
        category,
        tags: [trimmed.toLowerCase(), prefix.toLowerCase(), ...rawName.split(/[-_]+/)],
        ...iconSize(inlineSvg),
        svg: inlineSvg,
        svgUrl,
        isOnline: true,
        isMono: inlineSvg.includes(MONO_PREVIEW_COLOR),
      };
    })
    .filter((item): item is CreatorElement => item !== null);

  if (mapped.length > 0) {
    batchCache.set(cacheKey, mapped);
  }
  return mapped;
}

/**
 * Fetches a rich batch of stickers for a category by rotating through its
 * curated seed keywords and combining results if needed.
 */
export async function fetchCategoryStickersBatch(
  category: ElementCategory,
  step: number,
  options: { limit?: number; signal?: AbortSignal } = {}
): Promise<CreatorElement[]> {
  const limit = options.limit ?? 36;
  const seed1 = getSeedForCategory(category, step);
  const firstBatch = await fetchOnlineElements(seed1, {
    category,
    start: 0,
    limit,
    signal: options.signal,
  });

  if (firstBatch.length >= Math.min(24, limit)) {
    return firstBatch;
  }

  const seed2 = getSeedForCategory(category, step + 1);
  if (seed2 === seed1) return firstBatch;

  const secondBatch = await fetchOnlineElements(seed2, {
    category,
    start: 0,
    limit,
    signal: options.signal,
  });

  const seen = new Set(firstBatch.map((el) => el.id));
  const combined = [...firstBatch];
  for (const el of secondBatch) {
    if (!seen.has(el.id)) {
      seen.add(el.id);
      combined.push(el);
    }
  }
  return combined.slice(0, limit);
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
