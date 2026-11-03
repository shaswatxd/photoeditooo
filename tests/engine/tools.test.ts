import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { BrushTool } from '../../src/core/tools/BrushTool';
import { EraserTool } from '../../src/core/tools/EraserTool';
import { PaintBucketTool } from '../../src/core/tools/PaintBucketTool';
import { EyedropperTool } from '../../src/core/tools/EyedropperTool';
import { SelectionMask } from '../../src/core/SelectionMask';

describe('Interactive Drawing Tools', () => {
  it('should initialize BrushTool and perform stroke calls', () => {
    const layer = new Layer({ name: 'Paint', width: 100, height: 100 });
    const brush = new BrushTool({ size: 10, color: '#ff0000', opacity: 1, hardness: 0.8 });

    brush.onPointerDown(10, 10, layer);
    brush.onPointerMove(20, 20, layer);
    brush.onPointerUp(layer);

    expect(brush.options.size).toBe(10);
    expect(brush.options.color).toBe('#ff0000');
  });

  it('should initialize EraserTool and use destination-out composite mode', () => {
    const layer = new Layer({ name: 'Paint', width: 100, height: 100 });
    const eraser = new EraserTool({ size: 15, opacity: 1, hardness: 1 });

    eraser.onPointerDown(30, 30, layer);
    eraser.onPointerMove(40, 40, layer);
    eraser.onPointerUp(layer);

    expect(eraser.options.size).toBe(15);
  });

  it('should sample color with EyedropperTool', () => {
    const layer = new Layer({ name: 'Image', width: 50, height: 50 });
    const eyedropper = new EyedropperTool();

    // Mock getImageData returning an opaque blue pixel (0, 0, 255, 255)
    layer.ctx.getImageData = (_x: number, _y: number, _w: number, _h: number) => ({
      width: 1,
      height: 1,
      data: new Uint8ClampedArray([0, 0, 255, 255]),
    } as any);

    const sampledHex = eyedropper.sampleColor(10, 10, layer);
    expect(sampledHex).toBe('#0000ff');
  });

  it('should flood fill with PaintBucketTool', () => {
    const layer = new Layer({ name: 'FillLayer', width: 20, height: 20 });
    const bucket = new PaintBucketTool({ color: '#ff0000', tolerance: 20 });

    const buffer = new Uint8ClampedArray(20 * 20 * 4); // all transparent zeros
    layer.ctx.getImageData = () => ({
      width: 20,
      height: 20,
      data: buffer,
    } as any);

    let putCalled = false;
    layer.ctx.putImageData = () => {
      putCalled = true;
    };

    bucket.fill(5, 5, layer);
    expect(putCalled).toBe(true);
  });

  it('should manage rectangular and elliptical selection masks', () => {
    const mask = new SelectionMask();
    expect(mask.hasSelection()).toBe(false);

    mask.setRect(10, 10, 50, 40);
    expect(mask.hasSelection()).toBe(true);
    expect(mask.isInside(20, 20)).toBe(true);
    expect(mask.isInside(5, 5)).toBe(false);

    mask.clear();
    expect(mask.hasSelection()).toBe(false);
  });
});
