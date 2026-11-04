import { describe, it, expect, vi } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { GradientTool } from '../../src/core/tools/GradientTool';
import { SelectionMask } from '../../src/core/SelectionMask';
import { Compositor } from '../../src/core/Compositor';

describe('Gradient Tool & Fill Opacity Engine Tests', () => {
  it('should initialize GradientTool with default options', () => {
    const tool = new GradientTool();
    expect(tool.name).toBe('gradient');
    expect(tool.options.type).toBe('linear');
    expect(tool.options.opacity).toBe(1.0);
    expect(tool.options.reverse).toBe(false);
    expect(tool.options.blendMode).toBe('source-over');
  });

  it('should track pointer movement during gradient drag', () => {
    const layer = new Layer({ name: 'Grad', width: 200, height: 200 });
    const tool = new GradientTool();

    tool.onPointerDown(10, 10, layer);
    expect(tool.startPoint).toEqual({ x: 10, y: 10 });
    expect(tool.currentPoint).toEqual({ x: 10, y: 10 });

    tool.onPointerMove(150, 180, layer);
    expect(tool.startPoint).toEqual({ x: 10, y: 10 });
    expect(tool.currentPoint).toEqual({ x: 150, y: 180 });

    tool.reset();
    expect(tool.startPoint).toBeNull();
    expect(tool.currentPoint).toBeNull();
  });

  it('should render linear gradient onto layer canvas context', () => {
    const layer = new Layer({ name: 'LinearGrad', width: 100, height: 100 });
    const tool = new GradientTool({ type: 'linear', opacity: 0.8 });

    const createLinearGradientSpy = vi.spyOn(layer.ctx, 'createLinearGradient');
    const fillRectSpy = vi.spyOn(layer.ctx, 'fillRect');

    tool.render({ x: 0, y: 0 }, { x: 100, y: 100 }, layer, [
      { offset: 0, color: '#000000' },
      { offset: 1, color: '#ffffff' },
    ]);

    expect(createLinearGradientSpy).toHaveBeenCalledWith(0, 0, 100, 100);
    expect(fillRectSpy).toHaveBeenCalledWith(0, 0, 100, 100);
  });

  it('should render radial gradient with computed radius', () => {
    const layer = new Layer({ name: 'RadialGrad', width: 100, height: 100 });
    const tool = new GradientTool({ type: 'radial', opacity: 1.0 });

    const createRadialGradientSpy = vi.spyOn(layer.ctx, 'createRadialGradient');
    const fillRectSpy = vi.spyOn(layer.ctx, 'fillRect');

    // Radius from (50, 50) to (50, 100) is 50px
    tool.render({ x: 50, y: 50 }, { x: 50, y: 100 }, layer);

    expect(createRadialGradientSpy).toHaveBeenCalledWith(50, 50, 0, 50, 50, 50);
    expect(fillRectSpy).toHaveBeenCalledWith(0, 0, 100, 100);
  });

  it('should invert stop offsets when reverse is enabled', () => {
    const layer = new Layer({ name: 'ReverseGrad', width: 100, height: 100 });
    const tool = new GradientTool({ reverse: true });

    const mockGradient = {
      addColorStop: vi.fn(),
    };
    vi.spyOn(layer.ctx, 'createLinearGradient').mockReturnValue(mockGradient as any);

    tool.render({ x: 0, y: 0 }, { x: 100, y: 0 }, layer, [
      { offset: 0, color: '#ff0000' },
      { offset: 1, color: '#0000ff' },
    ]);

    // Offset 0 becomes 1 - 0 = 1, Offset 1 becomes 1 - 1 = 0
    expect(mockGradient.addColorStop).toHaveBeenCalledWith(1, '#ff0000');
    expect(mockGradient.addColorStop).toHaveBeenCalledWith(0, '#0000ff');
  });

  it('should clip to selection mask when selection is active', () => {
    const layer = new Layer({ name: 'ClipGrad', width: 100, height: 100 });
    const tool = new GradientTool();

    const mask = new SelectionMask();
    mask.setRect(10, 10, 50, 50);
    tool.setSelectionMask(mask);

    const clipSpy = vi.spyOn(layer.ctx, 'clip');
    tool.render({ x: 0, y: 0 }, { x: 100, y: 100 }, layer);

    expect(clipSpy).toHaveBeenCalled();
  });

  it('should safely do nothing if layer is locked', () => {
    const layer = new Layer({ name: 'LockedGrad', width: 100, height: 100, locked: true });
    const tool = new GradientTool();

    const fillRectSpy = vi.spyOn(layer.ctx, 'fillRect');
    tool.render({ x: 0, y: 0 }, { x: 100, y: 100 }, layer);

    expect(fillRectSpy).not.toHaveBeenCalled();
  });

  it('should clone layer with fillOpacity preserved', () => {
    const layer = new Layer({ name: 'Source', width: 100, height: 100, fillOpacity: 0.45 });
    expect(layer.fillOpacity).toBe(0.45);

    const clone = layer.clone();
    expect(clone.fillOpacity).toBe(0.45);

    clone.setFillOpacity(0.8);
    expect(clone.fillOpacity).toBe(0.8);
    expect(layer.fillOpacity).toBe(0.45);
  });

  it('should apply layer fillOpacity in Compositor without muting dropShadow or stroke styles', () => {
    const layer = new Layer({
      name: 'StyledLayer',
      width: 100,
      height: 100,
      opacity: 1.0,
      fillOpacity: 0.5,
      styles: {
        dropShadow: {
          enabled: true,
          color: 'rgba(0,0,0,0.5)',
          blur: 10,
          offsetX: 5,
          offsetY: 5,
          opacity: 0.8,
        },
      },
    });

    const mockCtx: any = {
      save: vi.fn(),
      restore: vi.fn(),
      clearRect: vi.fn(),
      drawImage: vi.fn(),
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
    };

    Compositor.compositeLayers([layer], mockCtx, 100, 100);

    // Should draw drop shadow (1) + base layer (2) = 2 drawImage calls
    expect(mockCtx.drawImage).toHaveBeenCalledTimes(2);
  });
});
