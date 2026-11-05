import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { Compositor } from '../../src/core/Compositor';
import { createCanvas } from '../../src/utils/canvasHelper';

describe('Layer Styles and Effects Engine', () => {
  it('should initialize with empty styles and allow setting Drop Shadow & Stroke', () => {
    const layer = new Layer({ name: 'Text Layer', width: 200, height: 100 });
    expect(layer.styles).toEqual({});

    layer.styles = {
      dropShadow: {
        enabled: true,
        color: '#000000',
        blur: 10,
        offsetX: 5,
        offsetY: 5,
        opacity: 0.8,
      },
      stroke: {
        enabled: true,
        color: '#ff0000',
        size: 4,
        opacity: 1.0,
      },
    };

    expect(layer.styles.dropShadow?.enabled).toBe(true);
    expect(layer.styles.stroke?.size).toBe(4);
  });

  it('should clone layer styles deeply when cloning layer', () => {
    const layer = new Layer({ name: 'Original', width: 100, height: 100 });
    layer.styles = {
      dropShadow: {
        enabled: true,
        color: '#123456',
        blur: 6,
        offsetX: 2,
        offsetY: 2,
        opacity: 0.5,
      },
    };

    const clone = layer.clone('Clone');
    expect(clone.styles.dropShadow?.color).toBe('#123456');

    // Mutating clone should not mutate original
    clone.styles.dropShadow!.blur = 99;
    expect(layer.styles.dropShadow?.blur).toBe(6);
  });

  it('should composite layers with Drop Shadow and Stroke styles without errors', () => {
    const targetCanvas = createCanvas(300, 300);
    const targetCtx = targetCanvas.getContext('2d')!;

    const bg = new Layer({ name: 'Background', width: 300, height: 300 });
    bg.ctx.fillStyle = '#ffffff';
    bg.ctx.fillRect(0, 0, 300, 300);

    const fg = new Layer({ name: 'Circle', width: 300, height: 300 });
    fg.ctx.fillStyle = '#3b82f6';
    fg.ctx.beginPath();
    fg.ctx.arc(150, 150, 50, 0, Math.PI * 2);
    fg.ctx.fill();

    fg.styles = {
      dropShadow: {
        enabled: true,
        color: 'rgba(0,0,0,0.6)',
        blur: 12,
        offsetX: 8,
        offsetY: 8,
        opacity: 0.7,
      },
      stroke: {
        enabled: true,
        color: '#000000',
        size: 3,
        opacity: 1.0,
      },
    };

    expect(() => {
      Compositor.compositeLayers([bg, fg], targetCtx, 300, 300);
    }).not.toThrow();
  });

  it('should composite layers with Inner Shadow and Gradient Overlay styles without errors', () => {
    const targetCanvas = createCanvas(300, 300);
    const targetCtx = targetCanvas.getContext('2d')!;

    const bg = new Layer({ name: 'Background', width: 300, height: 300 });
    bg.ctx.fillStyle = '#ffffff';
    bg.ctx.fillRect(0, 0, 300, 300);

    const fg = new Layer({ name: 'Button Shape', width: 300, height: 300 });
    fg.ctx.fillStyle = '#10b981';
    fg.ctx.fillRect(50, 50, 200, 100);

    fg.styles = {
      innerShadow: {
        enabled: true,
        color: '#000000',
        blur: 10,
        offsetX: 4,
        offsetY: 4,
        opacity: 0.8,
      },
      gradientOverlay: {
        enabled: true,
        colors: ['#3b82f6', '#9333ea'],
        angle: 90,
        opacity: 0.9,
      },
    };

    expect(() => {
      Compositor.compositeLayers([bg, fg], targetCtx, 300, 300);
    }).not.toThrow();
  });
});
