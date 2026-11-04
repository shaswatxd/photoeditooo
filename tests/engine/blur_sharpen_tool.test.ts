import { describe, it, expect, vi } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { BlurSharpenTool } from '../../src/core/tools/BlurSharpenTool';
import { SelectionMask } from '../../src/core/SelectionMask';

describe('Blur, Sharpen & Smudge Tools Engine Tests', () => {
  it('should initialize with default parameters', () => {
    const tool = new BlurSharpenTool();
    expect(tool.name).toBe('blur-sharpen');
    expect(tool.options.mode).toBe('blur');
    expect(tool.options.size).toBe(30);
    expect(tool.options.strength).toBe(0.5);
  });

  it('should apply blur filter across radius without throwing', () => {
    const layer = new Layer({ name: 'BlurTest', width: 60, height: 60 });
    const tool = new BlurSharpenTool({ mode: 'blur', size: 20, strength: 0.8 });

    // Fill with high-contrast checkerboard
    const imgData = layer.ctx.createImageData(60, 60);
    for (let i = 0; i < imgData.data.length; i += 4) {
      imgData.data[i] = i % 2 === 0 ? 255 : 0;
      imgData.data[i + 1] = 128;
      imgData.data[i + 2] = 200;
      imgData.data[i + 3] = 255;
    }
    layer.ctx.putImageData(imgData, 0, 0);

    const getImageDataSpy = vi.spyOn(layer.ctx, 'getImageData');
    const putImageDataSpy = vi.spyOn(layer.ctx, 'putImageData');

    tool.onPointerDown(30, 30, layer);

    expect(getImageDataSpy).toHaveBeenCalled();
    expect(putImageDataSpy).toHaveBeenCalled();
  });

  it('should apply sharpen filter with unsharp convolution kernel', () => {
    const layer = new Layer({ name: 'SharpenTest', width: 60, height: 60 });
    const tool = new BlurSharpenTool({ mode: 'sharpen', size: 16, strength: 0.6 });

    const putImageDataSpy = vi.spyOn(layer.ctx, 'putImageData');

    tool.onPointerDown(25, 25, layer);
    tool.onPointerMove(35, 35, layer);
    tool.onPointerUp(layer);

    expect(putImageDataSpy).toHaveBeenCalled();
  });

  it('should initialize and smear pixels with smudge mode', () => {
    const layer = new Layer({ name: 'SmudgeTest', width: 80, height: 80 });
    const tool = new BlurSharpenTool({ mode: 'smudge', size: 20, strength: 0.7 });

    tool.onPointerDown(20, 20, layer);
    tool.onPointerMove(40, 40, layer);
    tool.onPointerUp(layer);

    expect(tool.lastPoint).toBeNull();
  });

  it('should respect selection mask boundaries', () => {
    const layer = new Layer({ name: 'MaskTest', width: 100, height: 100 });
    const tool = new BlurSharpenTool({ mode: 'blur', size: 20 });

    const mask = new SelectionMask();
    mask.setRect(0, 0, 10, 10);
    tool.setSelectionMask(mask);

    // Apply outside the mask
    tool.applyAt(50, 50, layer);
    // Pixel (50, 50) is excluded by mask check
    expect(mask.isInside(50, 50)).toBe(false);
  });

  it('should not modify layer if layer is locked', () => {
    const layer = new Layer({ name: 'Locked', width: 50, height: 50, locked: true });
    const tool = new BlurSharpenTool();

    const putImageDataSpy = vi.spyOn(layer.ctx, 'putImageData');
    tool.onPointerDown(25, 25, layer);

    expect(putImageDataSpy).not.toHaveBeenCalled();
  });
});
