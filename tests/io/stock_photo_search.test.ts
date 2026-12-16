import { describe, it, expect, beforeEach } from 'vitest';
import { normalizeUrlInput } from '../../src/core/io/urlInput';
import { useEditorStore } from '../../src/store/useEditorStore';
import { CURATED_STOCK_PHOTOS, getPhotoAttribution, toAbsoluteUrl } from '../../src/components/modals/StockPhotosModal';

describe('Stock Photo Catalog & Search Engine', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
    useEditorStore.getState().openModal(null);
  });

  it('provides a curated royalty-free catalog with valid dimensions and categories', () => {
    expect(CURATED_STOCK_PHOTOS.length).toBeGreaterThanOrEqual(10);

    const categories = new Set(CURATED_STOCK_PHOTOS.map((p) => p.category));
    expect(categories.has('Nature')).toBe(true);
    expect(categories.has('Urban')).toBe(true);
    expect(categories.has('Portraits')).toBe(true);
    expect(categories.has('Textures')).toBe(true);
    expect(categories.has('Tech')).toBe(true);
    expect(categories.has('Studio')).toBe(true);

    for (const photo of CURATED_STOCK_PHOTOS) {
      expect(photo.title.length).toBeGreaterThan(0);
      expect(photo.author.length).toBeGreaterThan(0);
      expect(photo.thumbUrl).toMatch(/^(\/stock\/|https:\/\/)/);
      expect(photo.fullUrl).toMatch(/^(\/stock\/|https:\/\/)/);
      expect(photo.width).toBeGreaterThanOrEqual(800);
      expect(photo.height).toBeGreaterThanOrEqual(600);
    }
  });

  it('opens and closes stock-photos modal through the store', () => {
    const store = useEditorStore.getState();
    expect(store.modalOpen).toBeNull();

    store.openModal('stock-photos');
    expect(useEditorStore.getState().modalOpen).toBe('stock-photos');

    store.openModal(null);
    expect(useEditorStore.getState().modalOpen).toBeNull();
  });

  it('can open stock photo as a new document tab with matching name and dimensions', () => {
    const store = useEditorStore.getState();
    const photo = CURATED_STOCK_PHOTOS[0];

    // Simulate opening photo
    store.initDocument({
      name: photo.title,
      width: photo.width,
      height: photo.height,
    });

    const state = useEditorStore.getState();
    expect(state.hasDocument).toBe(true);
    expect(state.document.name).toBe(photo.title);
    expect(state.document.width).toBe(photo.width);
    expect(state.document.height).toBe(photo.height);
    expect(state.documents.length).toBe(1);
  });

  it('supports setting initial search query for stock photos via store', () => {
    const store = useEditorStore.getState();
    expect(store.stockPhotosInitialQuery).toBeNull();

    store.setStockPhotosInitialQuery('sun landscape');
    expect(useEditorStore.getState().stockPhotosInitialQuery).toBe('sun landscape');

    store.setStockPhotosInitialQuery(null);
    expect(useEditorStore.getState().stockPhotosInitialQuery).toBeNull();
  });

  it('derives accurate source and license attribution for each stock provider', () => {
    expect(
      getPhotoAttribution({
        thumbUrl: '/stock/alpine-horizon.jpg',
        fullUrl: '/stock/alpine-horizon.jpg',
      })
    ).toEqual({ source: 'Local / PhotoEditooo Starter Pack', license: 'CC0 / Public Domain' });

    expect(
      getPhotoAttribution({
        thumbUrl: 'https://images.unsplash.com/photo-1',
        fullUrl: 'https://images.unsplash.com/photo-1',
      })
    ).toEqual({ source: 'Unsplash', license: 'Unsplash License' });

    expect(
      getPhotoAttribution({
        thumbUrl: 'https://picsum.photos/id/210/480/340',
        fullUrl: 'https://picsum.photos/id/210/1920/1280',
      })
    ).toEqual({ source: 'Unsplash via Lorem Picsum', license: 'Unsplash License' });

    expect(
      getPhotoAttribution({
        thumbUrl: 'https://upload.wikimedia.org/wikipedia/commons/a.jpg',
        fullUrl: 'https://upload.wikimedia.org/wikipedia/commons/a.jpg',
      })
    ).toEqual({ source: 'Wikimedia Commons', license: 'CC / Public Domain' });

    expect(
      getPhotoAttribution({
        thumbUrl: 'https://images.pexels.com/photos/1/a.jpg',
        fullUrl: 'https://images.pexels.com/photos/1/a.jpg',
      })
    ).toEqual({ source: 'Pexels', license: 'Pexels License' });
  });

  it('turns built-in photo paths into URLs the image loader accepts', () => {
    for (const photo of CURATED_STOCK_PHOTOS) {
      expect(normalizeUrlInput(toAbsoluteUrl(photo.fullUrl, 'https://example.com/'))).not.toBeNull();
    }
  });
});
