import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { SmartSegmentation } from '../../src/core/ai/SmartSegmentation';
import { canInspectLayerForAi, canMutateRasterLayerForAi } from '../../src/core/ai/layerGuards';

describe('AI Studio Features Tests (Local On-Device Models)', () => {
  function makePortraitLayer(w = 40, h = 40): Layer {
    const layer = new Layer({ name: 'Portrait', width: w, height: h });
    const ctx = layer.ctx;
    const img = ctx.createImageData(w, h);
    const d = img.data;

    // Background: flat dark gray (40, 40, 40)
    for (let i = 0; i < d.length; i += 4) {
      d[i] = 40;
      d[i + 1] = 40;
      d[i + 2] = 40;
      d[i + 3] = 255;
    }

    // Foreground subject: bright center square at (12..28, 10..30)
    for (let y = 10; y <= 30; y++) {
      for (let x = 12; x <= 28; x++) {
        const idx = (y * w + x) * 4;
        // Human skin tone in center (200, 140, 110)
        d[idx] = 200;
        d[idx + 1] = 140;
        d[idx + 2] = 110;
        d[idx + 3] = 255;
      }
    }

    ctx.putImageData(img, 0, 0);
    return layer;
  }

  it('blurs background while keeping foreground subject sharp', () => {
    const layer = makePortraitLayer(40, 40);
    const centerIdx = (20 * 40 + 20) * 4;
    const origCenterR = layer.ctx.getImageData(0, 0, 40, 40).data[centerIdx];

    const success = SmartSegmentation.blurBackground(layer, 40, 40, 4);
    expect(success).toBe(true);

    const postImg = layer.ctx.getImageData(0, 0, 40, 40);
    // Subject center remains sharp
    expect(postImg.data[centerIdx]).toBe(origCenterR);
  });

  it('replaces background with solid studio backdrop color', () => {
    const layer = makePortraitLayer(40, 40);
    const success = SmartSegmentation.replaceBackground(layer, 40, 40, 240, 240, 245);
    expect(success).toBe(true);

    const postImg = layer.ctx.getImageData(0, 0, 40, 40);
    // Background corner pixel (2, 2) should now be replaced with backdrop color 240
    const cornerIdx = (2 * 40 + 2) * 4;
    expect(postImg.data[cornerIdx]).toBeGreaterThanOrEqual(235);
  });

  it('detects and blurs face regions for privacy protection', () => {
    const layer = makePortraitLayer(40, 40);
    const success = SmartSegmentation.blurFaces(layer, 6);
    expect(success).toBe(true);
  });

  it('creates an editable layer mask directly from the subject matte', () => {
    const layer = makePortraitLayer(40, 40);
    const success = SmartSegmentation.createMaskFromSubject(layer, 40, 40);
    expect(success).toBe(true);
    expect(layer.maskCanvas).not.toBeNull();
  });

  it('blurs detected face ellipses without altering orange background pixels', () => {
    const layer = new Layer({ name: 'SunsetPortrait', width: 80, height: 80 });
    const img = layer.ctx.createImageData(80, 80);
    const d = img.data;
    // Orange sunset background everywhere
    for (let i = 0; i < d.length; i += 4) {
      d[i] = 240;
      d[i + 1] = 145;
      d[i + 2] = 60;
      d[i + 3] = 255;
    }
    // High-contrast checkerboard inside the detected face box (25..55, 20..50)
    for (let y = 20; y < 50; y++) {
      for (let x = 25; x < 55; x++) {
        const idx = (y * 80 + x) * 4;
        const bright = ((x + y) & 1) === 0 ? 230 : 40;
        d[idx] = bright;
        d[idx + 1] = bright;
        d[idx + 2] = bright;
        d[idx + 3] = 255;
      }
    }
    layer.ctx.putImageData(img, 0, 0);

    const applied = SmartSegmentation.blurFaceRegions(
      layer,
      [{ x: 25, y: 20, width: 30, height: 30 }],
      8
    );
    expect(applied).toBe(true);

    const out = layer.ctx.getImageData(0, 0, 80, 80).data;
    // Top-left sunset pixel remains untouched
    expect(out[0]).toBe(240);
    expect(out[1]).toBe(145);
    expect(out[2]).toBe(60);
    // Center of face is smoothly blurred (~135 average of 230 and 40)
    const centerIdx = (35 * 80 + 40) * 4;
    expect(out[centerIdx]).toBeGreaterThan(100);
    expect(out[centerIdx]).toBeLessThan(170);
  });

  it('refuses pixel-mutating AI operations on non-raster or locked layers', () => {
    const group = new Layer({ name: 'Group', width: 40, height: 40, type: 'group', isGroup: true });
    const text = new Layer({ name: 'Text', width: 40, height: 40, type: 'text' });
    const locked = makePortraitLayer(40, 40);
    locked.locked = true;

    expect(SmartSegmentation.removeBackground(group, 40, 40)).toBe(false);
    expect(SmartSegmentation.removeBackground(text, 40, 40)).toBe(false);
    expect(SmartSegmentation.removeBackground(locked, 40, 40)).toBe(false);
    expect(SmartSegmentation.blurFaceRegions(text, [{ x: 10, y: 10, width: 20, height: 20 }], 6)).toBe(false);
    expect(SmartSegmentation.blurFaces(group, 6)).toBe(false);
  });

  it('distinguishes inspectable layers from pixel-mutable raster layers for AI UI guards', () => {
    const raster = new Layer({ name: 'Photo', width: 20, height: 20, type: 'raster' });
    const text = new Layer({ name: 'Title', width: 20, height: 20, type: 'text' });
    const shape = new Layer({ name: 'Box', width: 20, height: 20, type: 'shape' });
    const group = new Layer({ name: 'Folder', width: 20, height: 20, type: 'group', isGroup: true });
    const adj = new Layer({ name: 'Levels', width: 20, height: 20, type: 'adjustment' });
    const lockedRaster = new Layer({ name: 'Locked', width: 20, height: 20, type: 'raster' });
    lockedRaster.locked = true;
    const lockPixelsRaster = new Layer({ name: 'AlphaLocked', width: 20, height: 20, type: 'raster' });
    lockPixelsRaster.lockPixels = true;

    expect(canInspectLayerForAi(raster)).toBe(true);
    expect(canInspectLayerForAi(text)).toBe(true);
    expect(canInspectLayerForAi(shape)).toBe(true);
    expect(canInspectLayerForAi(group)).toBe(false);
    expect(canInspectLayerForAi(adj)).toBe(false);
    expect(canInspectLayerForAi(null)).toBe(false);

    expect(canMutateRasterLayerForAi(raster)).toBe(true);
    expect(canMutateRasterLayerForAi(text)).toBe(false);
    expect(canMutateRasterLayerForAi(shape)).toBe(false);
    expect(canMutateRasterLayerForAi(group)).toBe(false);
    expect(canMutateRasterLayerForAi(adj)).toBe(false);
    expect(canMutateRasterLayerForAi(lockedRaster)).toBe(false);
    expect(canMutateRasterLayerForAi(lockPixelsRaster)).toBe(false);
  });
});
