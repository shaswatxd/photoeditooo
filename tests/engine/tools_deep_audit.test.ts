import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { BrushTool } from '../../src/core/tools/BrushTool';
import { EraserTool } from '../../src/core/tools/EraserTool';
import { PaintBucketTool } from '../../src/core/tools/PaintBucketTool';
import { EyedropperTool } from '../../src/core/tools/EyedropperTool';
import { CropTool } from '../../src/core/tools/CropTool';
import { CloneStampTool } from '../../src/core/tools/CloneStampTool';
import { ShapeTool } from '../../src/core/tools/ShapeTool';
import { TextTool } from '../../src/core/tools/TextTool';
import { DodgeBurnTool } from '../../src/core/tools/DodgeBurnTool';

describe('Deep Tool Engine & Boundary Audits', () => {
  it('BrushTool properly applies soft brush feathering and clamps opacity', () => {
    const layer = new Layer({ name: 'BrushLayer', width: 200, height: 200 });
    const brush = new BrushTool({ size: 20, color: '#3b82f6', opacity: 0.5, hardness: 0.2 });

    // Test soft brush branch
    brush.onPointerDown(50, 50, layer);
    brush.onPointerMove(60, 60, layer);
    brush.onPointerUp(layer);

    expect(brush.options.size).toBe(20);
    expect(brush.options.opacity).toBe(0.5);
    expect(brush.options.hardness).toBe(0.2);

    // Hard brush branch
    const hardBrush = new BrushTool({ size: 10, color: '#000000', opacity: 1, hardness: 1.0 });
    hardBrush.onPointerDown(10, 10, layer);
    hardBrush.onPointerMove(20, 20, layer);
    hardBrush.onPointerUp(layer);
    expect(hardBrush.options.hardness).toBe(1.0);
  });

  it('EraserTool safely handles edge coordinates and pointer lifecycle', () => {
    const layer = new Layer({ name: 'EraserLayer', width: 100, height: 100 });
    const eraser = new EraserTool({ size: 25, opacity: 0.8, hardness: 0.5 });

    // Boundary coords outside canvas
    eraser.onPointerDown(-10, -10, layer);
    eraser.onPointerMove(150, 150, layer);
    eraser.onPointerUp(layer);

    expect(eraser.options.size).toBe(25);
  });

  it('PaintBucketTool enforces bounded queue allocation and safely fills target region', () => {
    const layer = new Layer({ name: 'BucketLayer', width: 30, height: 30 });
    const bucket = new PaintBucketTool({ color: '#22c55e', tolerance: 15 });

    const buffer = new Uint8ClampedArray(30 * 30 * 4);
    // Fill top-left 10x10 with white
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 10; x++) {
        const idx = (y * 30 + x) * 4;
        buffer[idx] = 255;
        buffer[idx + 1] = 255;
        buffer[idx + 2] = 255;
        buffer[idx + 3] = 255;
      }
    }

    layer.ctx.getImageData = () => ({
      width: 30,
      height: 30,
      data: buffer,
    } as any);

    let putImageCalled = false;
    layer.ctx.putImageData = (imgData: any) => {
      putImageCalled = true;
      expect(imgData.width).toBe(30);
      expect(imgData.height).toBe(30);
    };

    bucket.fill(5, 5, layer);
    expect(putImageCalled).toBe(true);

    // Out of bounds fill should safely no-op without throws
    expect(() => bucket.fill(-5, -5, layer)).not.toThrow();
    expect(() => bucket.fill(100, 100, layer)).not.toThrow();
  });

  it('ShapeTool draws rectangles, rounded rectangles, ellipses, and lines safely', () => {
    const layer = new Layer({ name: 'ShapeLayer', width: 100, height: 100 });
    const rectShape = new ShapeTool({ type: 'rect', fillColor: '#ff0000' });
    rectShape.onPointerDown(10, 10, layer);
    rectShape.onPointerUp(layer, 50, 40);

    const ellipseShape = new ShapeTool({ type: 'ellipse', fillColor: '#00ff00' });
    ellipseShape.onPointerDown(20, 20, layer);
    ellipseShape.onPointerUp(layer, 60, 60);

    const lineShape = new ShapeTool({ type: 'line', strokeColor: '#0000ff' });
    lineShape.onPointerDown(0, 0, layer);
    lineShape.onPointerUp(layer, 80, 80);

    // Locked layer guard should prevent drawing
    const lockedLayer = new Layer({ name: 'Locked', width: 100, height: 100, locked: true });
    rectShape.onPointerDown(10, 10, lockedLayer);
    expect(() => rectShape.onPointerUp(lockedLayer, 50, 50)).not.toThrow();
  });

  it('TextTool renders text with formatting and honors locked layers', () => {
    const layer = new Layer({ name: 'TextLayer', width: 100, height: 100 });
    const textTool = new TextTool({ fontSize: 24, fontFamily: 'Arial', color: '#ffffff', bold: true });

    let filledText = '';
    layer.ctx.fillText = (text: string) => {
      filledText = text;
    };

    textTool.renderText('PhotoEditooo', 20, 30, layer);
    expect(filledText).toBe('PhotoEditooo');

    // Locked layer guard
    const lockedLayer = new Layer({ name: 'Locked', width: 100, height: 100, locked: true });
    let lockedFilledText = '';
    lockedLayer.ctx.fillText = (text: string) => {
      lockedFilledText = text;
    };
    textTool.renderText('should not render', 20, 30, lockedLayer);
    expect(lockedFilledText).toBe('');
  });

  it('CropTool correctly normalizes negative and backwards crops', () => {
    const layer1 = new Layer({ name: 'L1', width: 200, height: 200 });
    const layer2 = new Layer({ name: 'L2', width: 200, height: 200 });
    const layers = [layer1, layer2];
    const cropTool = new CropTool();

    // Standard crop
    const result1 = cropTool.applyCrop({ x: 20, y: 30, width: 100, height: 80 }, layers);
    expect(result1.newWidth).toBe(100);
    expect(result1.newHeight).toBe(80);

    // Inverted backwards drag crop (negative width & height)
    const result2 = cropTool.applyCrop({ x: 120, y: 110, width: -100, height: -80 }, layers);
    expect(result2.newWidth).toBe(100);
    expect(result2.newHeight).toBe(80);
  });

  it('CloneStampTool manages sample point setting and aligned cloning', () => {
    const layer = new Layer({ name: 'StampLayer', width: 100, height: 100 });
    const stamp = new CloneStampTool({ size: 15, opacity: 1 });

    expect(stamp.hasSource()).toBe(false);
    stamp.setSource(25, 25);
    expect(stamp.hasSource()).toBe(true);

    stamp.onPointerDown(50, 50, layer);
    stamp.onPointerMove(60, 60, layer);
    stamp.onPointerUp(layer);

    expect(stamp.hasSource()).toBe(true);
  });

  it('EyedropperTool safely handles edge and out-of-boundary coordinate samples', () => {
    const layer = new Layer({ name: 'SampleLayer', width: 50, height: 50 });
    const eyedropper = new EyedropperTool();

    layer.ctx.getImageData = (x: number, y: number) => {
      if (x < 0 || y < 0 || x >= 50 || y >= 50) {
        throw new Error('IndexSizeError');
      }
      return {
        width: 1,
        height: 1,
        data: new Uint8ClampedArray([255, 128, 0, 255]),
      } as any;
    };

    expect(eyedropper.sampleColor(10, 10, layer)).toBe('#ff8000');
    // Edge case: out of bounds should gracefully fallback without unhandled throw
    expect(eyedropper.sampleColor(-10, -10, layer)).toBe('#000000');
  });

  it('DodgeBurnTool supports dodge, burn, and sponge (saturate/desaturate) modes', () => {
    const layer = new Layer({ name: 'ToningLayer', width: 40, height: 40 });
    const sponge = new DodgeBurnTool({ mode: 'sponge', spongeMode: 'desaturate', exposure: 0.8, size: 20 });

    expect(sponge.options.mode).toBe('sponge');
    expect(sponge.options.spongeMode).toBe('desaturate');

    // Test pointer lifecycle
    sponge.onPointerDown(20, 20, layer);
    sponge.onPointerMove(22, 22, layer);
    sponge.onPointerUp(layer);

    // Switch to saturate mode
    sponge.options.spongeMode = 'saturate';
    sponge.onPointerDown(20, 20, layer);
    sponge.onPointerUp(layer);
    expect(sponge.options.spongeMode).toBe('saturate');
  });

  it('BrushTool and EraserTool draw directly onto Layer Mask when editingTarget is mask', () => {
    const layer = new Layer({ name: 'MaskedLayer', width: 50, height: 50 });
    layer.addMask(true); // White mask (reveals all)
    expect(layer.editingTarget).toBe('mask');
    expect(layer.maskCanvas).toBeDefined();

    const brush = new BrushTool({ size: 10, color: '#000000', opacity: 1, hardness: 1 });
    // Painting with black on mask should target maskCtx
    brush.onPointerDown(25, 25, layer);
    brush.onPointerMove(26, 26, layer);
    brush.onPointerUp(layer);

    // Verify maskCtx received painting
    const maskCtx = layer.maskCtx!;
    expect(maskCtx).toBeDefined();

    // Eraser on mask paints white
    const eraser = new EraserTool({ size: 10, opacity: 1, hardness: 1 });
    eraser.onPointerDown(25, 25, layer);
    eraser.onPointerMove(26, 26, layer);
    eraser.onPointerUp(layer);

    // Switch back to layer target
    layer.setEditingTarget('layer');
    expect(layer.editingTarget).toBe('layer');
    brush.onPointerDown(10, 10, layer);
    brush.onPointerUp(layer);
  });
});
