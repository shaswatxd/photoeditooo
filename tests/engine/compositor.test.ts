import { describe, it, expect, beforeEach } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { Compositor } from '../../src/core/Compositor';

describe('Layer and Compositor Engine', () => {
  beforeEach(() => {
    // Ensure test canvas environment works
  });

  it('should initialize layer with default properties and offscreen canvas', () => {
    const layer = new Layer({
      name: 'Background',
      width: 400,
      height: 300,
    });

    expect(layer.name).toBe('Background');
    expect(layer.width).toBe(400);
    expect(layer.height).toBe(300);
    expect(layer.visible).toBe(true);
    expect(layer.opacity).toBe(1.0);
    expect(layer.blendMode).toBe('source-over');
    expect(layer.locked).toBe(false);
  });

  it('should allow modifying opacity, blendMode, and visibility', () => {
    const layer = new Layer({ name: 'Layer 1', width: 200, height: 200 });
    layer.setOpacity(0.75);
    layer.setBlendMode('multiply');
    layer.setVisible(false);

    expect(layer.opacity).toBe(0.75);
    expect(layer.blendMode).toBe('multiply');
    expect(layer.visible).toBe(false);
  });

  it('should clone layer contents accurately', () => {
    const layer1 = new Layer({ name: 'Source', width: 100, height: 100 });
    const clone = layer1.clone('Source Copy');

    expect(clone.name).toBe('Source Copy');
    expect(clone.width).toBe(100);
    expect(clone.height).toBe(100);
    expect(clone.id).not.toBe(layer1.id);
  });

  it('should composite visible layers in order and skip hidden layers', () => {
    const layer1 = new Layer({ name: 'Bottom', width: 100, height: 100 });
    const layer2 = new Layer({ name: 'Hidden', width: 100, height: 100 });
    layer2.setVisible(false);
    const layer3 = new Layer({ name: 'Top', width: 100, height: 100 });

    const drawCalls: any[] = [];
    const mockCtx: any = {
      save: () => {},
      restore: () => {},
      clearRect: () => {},
      drawImage: (img: any, x: number, y: number) => {
        drawCalls.push({ img, x, y, alpha: mockCtx.globalAlpha, blend: mockCtx.globalCompositeOperation });
      },
      globalAlpha: 1,
      globalCompositeOperation: 'source-over',
    };

    Compositor.compositeLayers([layer1, layer2, layer3], mockCtx, 100, 100);

    expect(drawCalls.length).toBe(2);
    expect(drawCalls[0].img).toBe(layer1.canvas);
    expect(drawCalls[1].img).toBe(layer3.canvas);
  });

  it('should support all 12 Photoshop blend modes', () => {
    const layer = new Layer({ name: 'BlendTest', width: 50, height: 50 });
    const modes = [
      'source-over',
      'multiply',
      'screen',
      'overlay',
      'darken',
      'lighten',
      'color-dodge',
      'color-burn',
      'hard-light',
      'soft-light',
      'difference',
      'exclusion',
    ] as const;

    for (const mode of modes) {
      layer.setBlendMode(mode);
      expect(layer.blendMode).toBe(mode);
    }
  });
});
