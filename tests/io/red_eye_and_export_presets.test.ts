import { describe, it, expect } from 'vitest';
import { Adjustments } from '../../src/core/filters/Adjustments';
import { Layer } from '../../src/core/Layer';
import { ImageExporter } from '../../src/core/io/ImageExporter';
import { SOCIAL_PLATFORMS, SOCIAL_PRESETS, fitInside, presetSlug } from '../../src/core/io/exportPresets';

/** Builds an ImageData with the given pixels (row-major RGBA tuples). */
function imageDataFrom(pixels: [number, number, number, number][], width = pixels.length): ImageData {
  const data = new Uint8ClampedArray(pixels.length * 4);
  pixels.forEach((px, index) => {
    data[index * 4] = px[0];
    data[index * 4 + 1] = px[1];
    data[index * 4 + 2] = px[2];
    data[index * 4 + 3] = px[3];
  });
  return { width, height: pixels.length / width, data } as ImageData;
}

const px = (image: ImageData, index: number) => Array.from(image.data.slice(index * 4, index * 4 + 4));

describe('Red-eye removal', () => {
  it('neutralises a flash pupil and leaves skin alone', () => {
    const image = imageDataFrom([
      [220, 40, 45, 255], // flash red pupil
      [232, 178, 150, 255], // skin tone
      [255, 0, 0, 255], // pure red graphic — no green/blue underneath
      [40, 40, 40, 255], // dark
    ]);

    const changed = Adjustments.applyRedEye(image);

    expect(changed).toBe(1);
    const fixed = px(image, 0);
    expect(fixed[0]).toBeLessThan(120);
    expect(fixed[1]).toBe(40);
    expect(fixed[2]).toBeGreaterThanOrEqual(45);
    // Everything else is untouched.
    expect(px(image, 1)).toEqual([232, 178, 150, 255]);
    expect(px(image, 2)).toEqual([255, 0, 0, 255]);
    expect(px(image, 3)).toEqual([40, 40, 40, 255]);
  });

  it('skips transparent pixels', () => {
    const image = imageDataFrom([[220, 40, 45, 0]]);
    expect(Adjustments.applyRedEye(image)).toBe(0);
  });

  it('respects the selection callback', () => {
    const image = imageDataFrom(
      [
        [220, 40, 45, 255],
        [220, 40, 45, 255],
        [220, 40, 45, 255],
        [220, 40, 45, 255],
      ],
      2
    );

    // Only the left column is "selected".
    const changed = Adjustments.applyRedEye(image, (x) => x === 0, 2);

    expect(changed).toBe(2);
    expect(px(image, 0)[0]).toBeLessThan(120);
    expect(px(image, 1)[0]).toBe(220);
    expect(px(image, 2)[0]).toBeLessThan(120);
    expect(px(image, 3)[0]).toBe(220);
  });

  it('reports zero on a photo without red-eye', () => {
    const image = imageDataFrom([
      [90, 120, 160, 255],
      [12, 200, 30, 255],
    ]);
    expect(Adjustments.applyRedEye(image)).toBe(0);
  });
});

describe('Social export presets', () => {
  it('fits a landscape document inside a square preset without cropping', () => {
    const fit = fitInside(1920, 1080, SOCIAL_PRESETS[0]);
    expect(fit.width).toBe(1080);
    expect(fit.height).toBe(608); // 1080 * 1080/1920 = 607.5 → 608
    expect(fit.x).toBe(0);
    expect(fit.y).toBe(236);
  });

  it('fits a portrait document inside a story preset', () => {
    const fit = fitInside(1080, 1080, SOCIAL_PRESETS[1]);
    expect(fit.width).toBe(1080);
    expect(fit.height).toBe(1080);
    expect(fit.y).toBe(420);
  });

  it('never upscales past the target box', () => {
    const fit = fitInside(4000, 4000, { width: 100, height: 100 });
    expect(fit.width).toBeLessThanOrEqual(100);
    expect(fit.height).toBeLessThanOrEqual(100);
  });

  it('slugs a preset for the filename', () => {
    expect(presetSlug(SOCIAL_PRESETS[2])).toBe('yt-thumb-1280x720');
  });

  it('renders the preset canvas at the exact target size', () => {
    const layer = new Layer({ name: 'art', width: 40, height: 20 });
    const img = layer.ctx.createImageData(40, 20);
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = 10;
      img.data[i + 1] = 200;
      img.data[i + 2] = 90;
      img.data[i + 3] = 255;
    }
    layer.ctx.putImageData(img, 0, 0);
    layer.invalidateRenderCache();

    const canvas = ImageExporter.renderPresetCanvas([layer], 40, 20, SOCIAL_PRESETS[0], 'png')!;
    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1080);

    // Letterbox is transparent; the fitted image area is opaque. The headless
    // canvas mock does not resample (it ignores the destination rect), so the
    // opaque area starts at the fit origin instead of covering the centre — the
    // real scaling is verified in Chromium.
    const ctx = canvas.getContext('2d')!;
    const fit = fitInside(40, 20, SOCIAL_PRESETS[0]);
    expect(Array.from(ctx.getImageData(4, 4, 1, 1).data)[3]).toBe(0);
    expect(Array.from(ctx.getImageData(fit.x + 2, fit.y + 2, 1, 1).data)[3]).toBe(255);
  });

  it('fills the letterbox white for JPEG', () => {
    const layer = new Layer({ name: 'art', width: 40, height: 20 });
    const canvas = ImageExporter.renderPresetCanvas([layer], 40, 20, SOCIAL_PRESETS[0], 'jpeg')!;
    const ctx = canvas.getContext('2d')!;
    const corner = Array.from(ctx.getImageData(2, 2, 1, 1).data);
    expect(corner[3]).toBe(255);
    expect(corner.slice(0, 3)).toEqual([255, 255, 255]);
  });
});

describe('Social presets', () => {
  it('has WhatsApp DP, WhatsApp status and Pinterest pin sizes', () => {
    const byId = new Map(SOCIAL_PRESETS.map((p) => [p.id, p]));
    expect(byId.get('wa-dp')).toMatchObject({ width: 640, height: 640, round: true, category: 'whatsapp' });
    expect(byId.get('wa-status')).toMatchObject({ width: 1080, height: 1920, category: 'whatsapp' });
    expect(byId.get('pin')).toMatchObject({ width: 1000, height: 1500, category: 'pinterest' });
  });

  it('marks only square presets as round', () => {
    for (const preset of SOCIAL_PRESETS.filter((p) => p.round)) {
      expect(preset.width).toBe(preset.height);
    }
  });

  it('gives every preset a tab in the resizer and unique ids', () => {
    const tabs = new Set(SOCIAL_PLATFORMS.map((p) => p.id));
    for (const preset of SOCIAL_PRESETS) expect(tabs.has(preset.category!)).toBe(true);
    expect(new Set(SOCIAL_PRESETS.map((p) => p.id)).size).toBe(SOCIAL_PRESETS.length);
  });
});
