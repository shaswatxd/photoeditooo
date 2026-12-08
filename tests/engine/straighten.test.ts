import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { inscribedScale, straightenCropRect, straightenLayers } from '../../src/core/straighten';

const deg = (d: number) => (d * Math.PI) / 180;

describe('straighten geometry', () => {
  it('keeps the full image at 0° and shrinks as the angle grows', () => {
    expect(inscribedScale(1200, 800, 0)).toBeCloseTo(1, 6);
    const s3 = inscribedScale(1200, 800, deg(3));
    const s10 = inscribedScale(1200, 800, deg(10));
    expect(s3).toBeLessThan(1);
    expect(s10).toBeLessThan(s3);
    expect(inscribedScale(1200, 800, deg(-3))).toBeCloseTo(s3, 9);
  });

  it('crop rectangle keeps the shape, is centered, and fits inside the turned image', () => {
    const w = 1200, h = 800, a = deg(7);
    const r = straightenCropRect(w, h, a);
    expect(r.width / r.height).toBeCloseTo(w / h, 2);
    expect(r.x).toBe(Math.round((w - r.width) / 2));
    expect(r.y).toBe(Math.round((h - r.height) / 2));
    // Every corner of the crop, turned back by the angle, lies inside the original image.
    const cx = w / 2, cy = h / 2;
    for (const [px, py] of [[r.x, r.y], [r.x + r.width, r.y], [r.x, r.y + r.height], [r.x + r.width, r.y + r.height]]) {
      const dx = px - cx, dy = py - cy;
      const ux = dx * Math.cos(-a) - dy * Math.sin(-a);
      const uy = dx * Math.sin(-a) + dy * Math.cos(-a);
      expect(Math.abs(ux)).toBeLessThanOrEqual(w / 2 + 0.5);
      expect(Math.abs(uy)).toBeLessThanOrEqual(h / 2 + 0.5);
    }
  });
});

describe('straightenLayers', () => {
  const photo = () => new Layer({ name: 'Photo', width: 400, height: 200 });

  it('does nothing at 0°', () => {
    const l = photo();
    expect(straightenLayers([l], 400, 200, 0, true)).toEqual({ width: 400, height: 200 });
    expect([l.width, l.height, l.x, l.y]).toEqual([400, 200, 0, 0]);
  });

  it('turns a photo layer about the document center without cropping', () => {
    const l = photo();
    const size = straightenLayers([l], 400, 200, 10, false);
    expect(size).toEqual({ width: 400, height: 200 });
    // The turned layer is larger and still centered on the document.
    expect(l.width).toBeGreaterThan(400);
    expect(l.height).toBeGreaterThan(200);
    // Positions are whole pixels, so the center can be off by half a pixel.
    expect(Math.abs(l.x + l.width / 2 - 200)).toBeLessThanOrEqual(1);
    expect(Math.abs(l.y + l.height / 2 - 100)).toBeLessThanOrEqual(1);
  });

  it('crops the document to the rectangle without empty corners', () => {
    const l = photo();
    const size = straightenLayers([l], 400, 200, 5, true);
    const r = straightenCropRect(400, 200, deg(5));
    expect(size).toEqual({ width: r.width, height: r.height });
    expect(size.width).toBeLessThan(400);
  });

  it('turns the mask together with the pixels', () => {
    const l = photo();
    l.addMask(true);
    straightenLayers([l], 400, 200, 12, false);
    expect(l.maskCanvas?.width).toBe(l.width);
    expect(l.maskCanvas?.height).toBe(l.height);
  });

  it('leaves text layers level and editable, but moves them with the crop', () => {
    const text = new Layer({
      name: 'Title',
      width: 120,
      height: 40,
      x: 140,
      y: 80,
      type: 'text',
      textData: { text: 'Hi', fontFamily: 'Arial', fontSize: 24, color: '#ffffff' } as never,
    });
    const size = straightenLayers([photo(), text], 400, 200, 6, true);
    expect(text.type).toBe('text');
    expect(text.width).toBeLessThanOrEqual(120);
    const r = straightenCropRect(400, 200, deg(6));
    expect(size.width).toBe(r.width);
    expect(text.x).toBeLessThan(140);
  });
});
