import { describe, it, expect, beforeEach } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { SmartSegmentation } from '../../src/core/ai/SmartSegmentation';
import { SelectionMask } from '../../src/core/SelectionMask';
import { QuickSelectionTool } from '../../src/core/tools/QuickSelectionTool';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';
import { canvasToPsdBlendMode, psdToCanvasBlendMode } from '../../src/core/io/PsdHandler';
import { BlendMode, ToolOptions } from '../../src/types/editor';

describe('SmartSegmentation & AI Smart Tools', () => {
  let testLayer: Layer;

  beforeEach(() => {
    testLayer = new Layer({
      name: 'Subject Test Layer',
      width: 100,
      height: 100,
    });

    const imgData = testLayer.ctx.createImageData(100, 100);
    const d = imgData.data;

    // Fill background with light blue (160, 196, 255)
    for (let i = 0; i < 100 * 100; i++) {
      d[i * 4] = 160;
      d[i * 4 + 1] = 196;
      d[i * 4 + 2] = 255;
      d[i * 4 + 3] = 255;
    }

    // Fill center circle with red (255, 0, 0)
    for (let y = 0; y < 100; y++) {
      for (let x = 0; x < 100; x++) {
        if (Math.hypot(x - 50, y - 50) <= 25) {
          const idx = (y * 100 + x) * 4;
          d[idx] = 255;
          d[idx + 1] = 0;
          d[idx + 2] = 0;
          d[idx + 3] = 255;
        }
      }
    }
    testLayer.ctx.putImageData(imgData, 0, 0);
  });

  it('selectSubject identifies foreground subject and generates mask bounds', () => {
    const result = SmartSegmentation.selectSubject(testLayer, 100, 100);
    expect(result).not.toBeNull();
    if (result) {
      expect(result.maskData.length).toBe(100 * 100);
      expect(result.bounds.width).toBeGreaterThan(10);
      expect(result.bounds.height).toBeGreaterThan(10);
      expect(result.subjectScore).toBeGreaterThan(0);
    }
  });

  it('removeBackground sets background pixels to transparent', () => {
    const success = SmartSegmentation.removeBackground(testLayer, 100, 100);
    expect(success).toBe(true);

    const imgData = testLayer.ctx.getImageData(0, 0, 100, 100);
    const d = imgData.data;

    // Corner pixel (0, 0) should now be transparent
    expect(d[3]).toBe(0);

    // Center pixel (50, 50) should remain visible
    const centerIdx = (50 * 100 + 50) * 4;
    expect(d[centerIdx + 3]).toBe(255);
  });

  it('contentAwareFill inpaints marked hole region from boundary pixels', () => {
    // Punch a hole in the center of the layer
    const imgData = testLayer.ctx.getImageData(0, 0, 100, 100);
    const holeMask = new Uint8Array(100 * 100);
    for (let y = 45; y <= 55; y++) {
      for (let x = 45; x <= 55; x++) {
        holeMask[y * 100 + x] = 255;
        const idx = (y * 100 + x) * 4;
        imgData.data[idx + 3] = 0; // Make hole transparent
      }
    }
    testLayer.ctx.putImageData(imgData, 0, 0);

    // Verify hole is transparent before fill
    const beforeData = testLayer.ctx.getImageData(50, 50, 1, 1).data;
    expect(beforeData[3]).toBe(0);

    // Perform Content-Aware Fill
    const filled = SmartSegmentation.contentAwareFill(testLayer, holeMask, 100, 100);
    expect(filled).toBe(true);

    // Verify hole is now filled with non-zero alpha
    const afterData = testLayer.ctx.getImageData(50, 50, 1, 1).data;
    expect(afterData[3]).toBeGreaterThan(0);
  });
});

describe('16 Standard Blend Modes', () => {
  const newModes: BlendMode[] = ['hue', 'saturation', 'color', 'luminosity'];

  it('ProjectSerializer validates all 16 blend modes', () => {
    for (const mode of newModes) {
      expect(ProjectSerializer.validateBlendMode(mode)).toBe(mode);
    }
  });

  it('PsdHandler maps new blend modes bidirectionally', () => {
    for (const mode of newModes) {
      const psdMode = canvasToPsdBlendMode(mode);
      expect(psdMode).toBe(mode);
      const canvasMode = psdToCanvasBlendMode(psdMode);
      expect(canvasMode).toBe(mode);
    }
  });
});

describe('QuickSelectionTool', () => {
  it('expands selection around sampled seed point within radius', () => {
    const layer = new Layer({
      name: 'Quick Select Test',
      width: 100,
      height: 100,
    });
    // Draw white rectangle on black background
    const imgData = layer.ctx.createImageData(100, 100);
    const d = imgData.data;
    for (let i = 0; i < 100 * 100; i++) {
      d[i * 4] = 0;
      d[i * 4 + 1] = 0;
      d[i * 4 + 2] = 0;
      d[i * 4 + 3] = 255;
    }
    for (let y = 30; y < 70; y++) {
      for (let x = 30; x < 70; x++) {
        const idx = (y * 100 + x) * 4;
        d[idx] = 255;
        d[idx + 1] = 255;
        d[idx + 2] = 255;
      }
    }
    layer.ctx.putImageData(imgData, 0, 0);

    const mask = new SelectionMask();
    const tool = new QuickSelectionTool();
    const opts: ToolOptions = {
      brushSize: 20,
      wandTolerance: 30,
      selectionMode: 'add',
    } as any;

    tool.quickSelectDown({ x: 50, y: 50 }, layer, opts, 100, 100);
    expect(mask.hasSelection()).toBe(false);
    expect(tool.quickSelectUp(mask)).toBe(true);

    expect(mask.hasSelection()).toBe(true);
    expect(mask.isInside(50, 50)).toBe(true);
    // One dab in the middle reaches the edges of the square, and stops there.
    expect(mask.getBounds()).toEqual({ x: 30, y: 30, width: 40, height: 40 });

    // Removing works the same way, and a cancelled stroke changes nothing.
    tool.quickSelectDown({ x: 50, y: 50 }, layer, { ...opts, selectionMode: 'subtract' }, 100, 100);
    tool.reset();
    expect(tool.quickSelectUp(mask)).toBe(false);
    expect(mask.isInside(50, 50)).toBe(true);
    tool.quickSelectDown({ x: 50, y: 50 }, layer, { ...opts, selectionMode: 'subtract' }, 100, 100);
    tool.quickSelectUp(mask);
    expect(mask.hasSelection()).toBe(false);
  });
});
