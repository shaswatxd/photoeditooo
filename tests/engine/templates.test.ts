import { describe, expect, it } from 'vitest';
import { READY_TEMPLATES } from '../../src/core/templates';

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
