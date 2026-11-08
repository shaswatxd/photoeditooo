import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { SmartSegmentation } from '../../src/core/ai/SmartSegmentation';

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
});
