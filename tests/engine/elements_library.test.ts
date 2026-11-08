import { describe, it, expect } from 'vitest';
import { CREATOR_ELEMENTS, ELEMENT_CATEGORIES } from '../../src/data/creatorElements';

describe('Creator Elements & Stickers Library', () => {
  it('contains elements across all designated categories', () => {
    expect(CREATOR_ELEMENTS.length).toBeGreaterThanOrEqual(15);

    const categoriesWithElements = new Set(CREATOR_ELEMENTS.map((el) => el.category));
    // Verify each non-'All' category has at least one element
    ELEMENT_CATEGORIES.filter((c) => c !== 'All').forEach((cat) => {
      expect(categoriesWithElements.has(cat as any)).toBe(true);
    });
  });

  it('every element has unique id, valid dimensions, and non-empty tags', () => {
    const ids = new Set<string>();
    for (const el of CREATOR_ELEMENTS) {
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
    const ytSub = CREATOR_ELEMENTS.find((el) => el.id === 'yt-subscribe');
    expect(ytSub).toBeDefined();
    expect(ytSub?.tags).toContain('youtube');

    const saleBadge = CREATOR_ELEMENTS.find((el) => el.id === 'badge-50-off');
    expect(saleBadge).toBeDefined();

    const arrow = CREATOR_ELEMENTS.find((el) => el.id === 'yt-red-curved-arrow');
    expect(arrow).toBeDefined();

    const verified = CREATOR_ELEMENTS.find((el) => el.id === 'verified-tick');
    expect(verified).toBeDefined();
  });
});
