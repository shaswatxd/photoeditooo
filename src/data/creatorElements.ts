export type ElementCategory =
  | 'All'
  | 'Social & Creator'
  | 'Gaming & Streaming'
  | 'Sale & Badges'
  | 'Seals & Stamps'
  | 'UI & Callouts'
  | 'Typography & Titles'
  | 'Mockups & Devices'
  | 'Arrows & Pointers'
  | 'Geometric & Shapes'
  | 'VFX & Emojis'
  | 'Festive & Lifestyle'
  | 'Frames & Ribbons';

export interface CreatorElement {
  id: string;
  title: string;
  category: ElementCategory;
  tags: string[];
  width: number;
  height: number;
  svg: string;
  /** Optional remote SVG URL for live online Iconify vector assets. */
  svgUrl?: string;
  /** Marks elements loaded dynamically from the online vector catalog. */
  isOnline?: boolean;
  /** Single-colour artwork that should take the foreground colour on insert. */
  isMono?: boolean;
}

export const ELEMENT_CATEGORIES: ElementCategory[] = [
  'All',
  'Social & Creator',
  'Gaming & Streaming',
  'Sale & Badges',
  'Seals & Stamps',
  'UI & Callouts',
  'Typography & Titles',
  'Mockups & Devices',
  'Arrows & Pointers',
  'Geometric & Shapes',
  'VFX & Emojis',
  'Festive & Lifestyle',
  'Frames & Ribbons',
];

let cachedElements: CreatorElement[] | null = null;
let pendingLoad: Promise<CreatorElement[]> | null = null;

/**
 * Lazily loads the built-in SVG creator elements from /data/creator-elements.json
 * so the 88 KB asset catalog stays out of the JavaScript bundle.
 */
export async function loadCreatorElements(): Promise<CreatorElement[]> {
  if (cachedElements) return cachedElements;
  if (pendingLoad) return pendingLoad;

  pendingLoad = (async () => {
    if (typeof window === 'undefined') {
      const fsModule = 'node:fs';
      const pathModule = 'node:path';
      const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as typeof import('node:fs');
      const { resolve } = (await import(/* @vite-ignore */ pathModule)) as typeof import('node:path');
      const raw = readFileSync(resolve(process.cwd(), 'public/data/creator-elements.json'), 'utf8');
      cachedElements = JSON.parse(raw) as CreatorElement[];
      return cachedElements;
    }

    const res = await fetch('./data/creator-elements.json');
    if (!res.ok) {
      throw new Error(`Failed to load creator elements (${res.status})`);
    }
    cachedElements = (await res.json()) as CreatorElement[];
    return cachedElements;
  })().finally(() => {
    pendingLoad = null;
  });

  return pendingLoad;
}

/**
 * Deterministically shuffles elements based on a refresh counter seed.
 */
export function shuffleElements(elements: CreatorElement[], seed: number): CreatorElement[] {
  if (seed <= 0) return [...elements];
  const copy = [...elements];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.abs(Math.sin(seed * 777 + i * 13)) * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
