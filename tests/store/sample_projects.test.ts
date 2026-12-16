import { describe, it, expect } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { useEditorStore } from '../../src/store/useEditorStore';
import {
  FEATURED_SAMPLE,
  OFFLINE_SAMPLE,
  SAMPLE_PROJECTS,
  sampleFileName,
} from '../../src/core/sampleProjects';
import { createSampleProject } from '../../src/assets/sampleImage';

const credits = readFileSync(resolve(__dirname, '../../public/stock/CREDITS.md'), 'utf8');

describe('sample projects', () => {
  it('have unique ids and the layer counts their cards show', () => {
    const ids = new Set(SAMPLE_PROJECTS.map((s) => s.id));
    expect(ids.size).toBe(SAMPLE_PROJECTS.length);
    for (const sample of SAMPLE_PROJECTS) {
      const layers = sample.buildLayers();
      expect(layers.length, sample.name).toBe(sample.layerCount);
      for (const layer of layers) {
        expect(layer.width, `${sample.name}: ${layer.name}`).toBeGreaterThan(0);
      }
    }
  });

  it('use only photos that ship with the app and are credited', () => {
    for (const sample of SAMPLE_PROJECTS) {
      if (!sample.photo) continue;
      expect(sample.photo.startsWith('/stock/'), sample.name).toBe(true);
      expect(existsSync(resolve(__dirname, '../../public', `.${sample.photo}`)), sample.photo).toBe(true);
      const file = sample.photo.split('/').pop()!;
      expect(credits.includes(file), `${file} in CREDITS.md`).toBe(true);
    }
  });

  it('keep text editable as text layers', () => {
    for (const sample of SAMPLE_PROJECTS) {
      const texts = sample.buildLayers().filter((l) => l.type === 'text');
      expect(texts.length, sample.name).toBeGreaterThanOrEqual(2);
      for (const t of texts) expect(t.textData?.text.length).toBeGreaterThan(0);
    }
  });

  it('show off adjustment layers and blend modes in the photo samples', () => {
    for (const sample of SAMPLE_PROJECTS.filter((s) => s.photo)) {
      const layers = sample.buildLayers();
      expect(layers.some((l) => l.type === 'adjustment'), sample.name).toBe(true);
      expect(layers.some((l) => l.blendMode !== 'source-over'), sample.name).toBe(true);
    }
  });

  it('feature a photo sample and keep a drawn one for offline use', () => {
    expect(FEATURED_SAMPLE.photo).toBeTruthy();
    expect(OFFLINE_SAMPLE.photo).toBeUndefined();
  });

  it('get tidy file names', () => {
    expect(sampleFileName({ name: 'Café Promo Post' })).toBe('sample-caf-promo-post');
    expect(sampleFileName({ name: 'Mountain Lake Poster' })).toBe('sample-mountain-lake-poster');
  });
});

describe('loadSampleProject', () => {
  it('opens a given sample in a new tab at its own size, with the top layer active', () => {
    const before = useEditorStore.getState().documents.length;
    const layers = FEATURED_SAMPLE.buildLayers();
    useEditorStore.getState().loadSampleProject({
      name: 'sample-test',
      width: FEATURED_SAMPLE.width,
      height: FEATURED_SAMPLE.height,
      layers,
    });
    const state = useEditorStore.getState();
    expect(state.documents.length).toBe(before + 1);
    expect(state.document.name).toBe('sample-test');
    expect(state.document.width).toBe(FEATURED_SAMPLE.width);
    expect(state.document.height).toBe(FEATURED_SAMPLE.height);
    expect(state.activeLayerId).toBe(layers[layers.length - 1].id);
    expect(state.isDirty).toBe(false);
  });

  it('still opens the drawn poster with no argument', () => {
    useEditorStore.getState().loadSampleProject();
    const state = useEditorStore.getState();
    expect(state.document.width).toBe(1200);
    expect(state.document.height).toBe(800);
    expect(state.layers.filter((l) => l.type === 'text').map((l) => l.name)).toEqual([
      'Headline',
      'Tagline',
      'Feature List',
    ]);
  });

  it('draws the poster headline as editable text', () => {
    const headline = createSampleProject().find((l) => l.name === 'Headline');
    expect(headline?.type).toBe('text');
    expect(headline?.textData?.text).toBe('PHOTOEDITOOO');
  });
});
