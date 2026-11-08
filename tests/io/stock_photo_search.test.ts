import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { CURATED_STOCK_PHOTOS } from '../../src/components/modals/StockPhotosModal';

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
      expect(photo.thumbUrl).toMatch(/^https:\/\//);
      expect(photo.fullUrl).toMatch(/^https:\/\//);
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
});
