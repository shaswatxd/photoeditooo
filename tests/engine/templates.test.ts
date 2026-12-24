import { describe, expect, it } from 'vitest';
import { existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { READY_TEMPLATES, makeTextLayer, previewPhotoPath } from '../../src/core/templates';
import { SAMPLE_PROJECTS } from '../../src/core/sampleProjects';

describe('Ready-made Start Screen templates', () => {
  it('provides at least 6 multi-layer templates with valid dimensions', () => {
    expect(READY_TEMPLATES.length).toBeGreaterThanOrEqual(6);
    for (const tpl of READY_TEMPLATES) {
      expect(tpl.width).toBeGreaterThan(0);
      expect(tpl.height).toBeGreaterThan(0);
      expect(tpl.name.length).toBeGreaterThan(0);
    }
  });

  it('builds editable multi-layer stacks for every template', () => {
    for (const tpl of READY_TEMPLATES) {
      const layers = tpl.buildLayers();
      expect(layers.length).toBeGreaterThanOrEqual(2);
      const bg = layers[0];
      expect(bg.name).toBe('Background');
      expect(bg.width).toBe(tpl.width);
      expect(bg.height).toBe(tpl.height);
    }
  });
});

describe('Template text', () => {
  // The test canvas measures 10 px for each letter.
  const text = { text: 'Bloom', fontFamily: 'Georgia, serif', fontSize: 100, lineHeight: 120, color: '#000' };

  it('gets smaller when the font on this device is too wide for the box', () => {
    const layer = makeTextLayer(1000, 1000, 'Title', text, 10, 20, 40, 200);
    expect(layer.textData).toMatchObject({ text: 'Bloom', fontSize: 80, lineHeight: 96 });
    expect([layer.x, layer.y, layer.width, layer.height]).toEqual([10, 20, 40, 200]);
  });

  it('keeps its size when it fits', () => {
    const layer = makeTextLayer(1000, 1000, 'Title', text, 10, 20, 50, 200);
    expect(layer.textData).toMatchObject({ fontSize: 100, lineHeight: 120 });
  });
});

describe('Start screen cards', () => {
  it('have a small copy of every photo, under 1 MB in all', () => {
    const photos = new Set([...READY_TEMPLATES, ...SAMPLE_PROJECTS].flatMap((t) => t.photo ?? []));
    let total = 0;
    for (const photo of photos) {
      const file = resolve(__dirname, '../../public', `.${previewPhotoPath(photo)}`);
      expect(existsSync(file), previewPhotoPath(photo)).toBe(true);
      total += statSync(file).size;
    }
    expect(photos.size).toBeGreaterThan(10);
    expect(total).toBeLessThan(1_000_000);
  });
});

describe('Social templates', () => {
  it('includes a WhatsApp status at 9:16 and a round profile photo', () => {
    const status = READY_TEMPLATES.find((t) => t.id === 'whatsapp-status');
    expect(status).toMatchObject({ width: 1080, height: 1920 });
    const dp = READY_TEMPLATES.find((t) => t.id === 'profile-dp');
    expect(dp).toMatchObject({ width: 1080, height: 1080 });
  });

  it('keeps the profile photo round guide hidden so it is not exported', () => {
    const dp = READY_TEMPLATES.find((t) => t.id === 'profile-dp')!;
    const guide = dp.buildLayers().find((l) => l.name.startsWith('Round crop guide'));
    expect(guide).toBeDefined();
    expect(guide!.visible).toBe(false);
  });
});
