import { describe, it, expect, beforeAll } from 'vitest';
import {
  loadCreatorElements,
  ELEMENT_CATEGORIES,
  shuffleElements,
  CreatorElement,
} from '../../src/data/creatorElements';

describe('Creator Elements & Stickers Library', () => {
  let elements: CreatorElement[] = [];

  beforeAll(async () => {
    elements = await loadCreatorElements();
  });

  it('contains elements across all designated categories', () => {
    expect(elements.length).toBeGreaterThanOrEqual(15);

    const categoriesWithElements = new Set(elements.map((el) => el.category));
    ELEMENT_CATEGORIES.filter((c) => c !== 'All').forEach((cat) => {
      expect(categoriesWithElements.has(cat)).toBe(true);
    });
  });

  it('every element has unique id, valid dimensions, and non-empty tags', () => {
    const ids = new Set<string>();
    for (const el of elements) {
      expect(ids.has(el.id)).toBe(false);
      ids.add(el.id);

      expect(el.title.trim().length).toBeGreaterThan(0);
      expect(el.width).toBeGreaterThan(0);
      expect(el.height).toBeGreaterThan(0);
      expect(el.tags.length).toBeGreaterThan(0);
      expect(el.svg).toContain('<svg');
      expect(el.svg).toContain('</svg>');
    }
  });

  it('includes essential creator stickers like YouTube Subscribe and 50% OFF', () => {
    const ytSub = elements.find((el) => el.id === 'yt-subscribe');
    expect(ytSub).toBeDefined();
    expect(ytSub?.tags).toContain('youtube');

    const saleBadge = elements.find((el) => el.id === 'badge-50-off');
    expect(saleBadge).toBeDefined();

    const arrow = elements.find((el) => el.id === 'yt-red-curved-arrow');
    expect(arrow).toBeDefined();

    const verified = elements.find((el) => el.id === 'verified-tick');
    expect(verified).toBeDefined();

    const ultraHd = elements.find((el) => el.id === 'seal-4k-ultra-hd');
    expect(ultraHd?.category).toBe('Seals & Stamps');

    const waveform = elements.find((el) => el.id === 'ui-audio-waveform');
    expect(waveform?.category).toBe('UI & Callouts');

    const brutalist = elements.find((el) => el.id === 'geo-brutalist-star');
    expect(brutalist?.category).toBe('Geometric & Shapes');
  });

  it('shuffles elements deterministically on refresh', () => {
    const original = [...elements];
    const shuffled1 = shuffleElements(original, 1);
    const shuffled2 = shuffleElements(original, 2);

    expect(shuffled1.length).toBe(original.length);
    expect(shuffled2.length).toBe(original.length);
    expect(shuffled1[0].id).not.toBe(original[0].id);
    expect(shuffled2[0].id).not.toBe(shuffled1[0].id);
  });
});
