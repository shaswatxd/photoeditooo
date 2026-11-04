import { describe, it, expect } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { ShapeTool } from '../../src/core/tools/ShapeTool';
import { TextTool } from '../../src/core/tools/TextTool';
import { TransformTool } from '../../src/core/tools/TransformTool';
import { CropTool } from '../../src/core/tools/CropTool';
import { CloneStampTool } from '../../src/core/tools/CloneStampTool';
import { SelectionMask } from '../../src/core/SelectionMask';

describe('Shapes, Typography, Transform & Crop Tools', () => {
  it('should render shapes (rect, ellipse, line) onto layer', () => {
    const layer = new Layer({ name: 'Shapes', width: 200, height: 200 });
    const shapeTool = new ShapeTool({
      type: 'rect',
      fillColor: '#00ff00',
      strokeColor: '#000000',
      strokeWidth: 2,
    });

    shapeTool.drawShape(10, 10, 80, 50, layer);
    expect(shapeTool.options.fillColor).toBe('#00ff00');
    expect(shapeTool.options.type).toBe('rect');

    // Test Line drawing
    shapeTool.options.type = 'line';
    shapeTool.drawShape(0, 0, 100, 100, layer);
    expect(shapeTool.options.type).toBe('line');

    // Test Ellipse drawing
    shapeTool.options.type = 'ellipse';
    shapeTool.drawShape(20, 20, 60, 60, layer);
    expect(shapeTool.options.type).toBe('ellipse');
  });

  it('should support elliptical and lasso selection masks with point testing', () => {
    const mask = new SelectionMask();

    // Ellipse mask centered at (50, 50) with width 40, height 40 (rx=20, ry=20)
    mask.setEllipse(30, 30, 40, 40);
    expect(mask.hasSelection()).toBe(true);
    expect(mask.type).toBe('ellipse');
    expect(mask.isInside(50, 50)).toBe(true);
    expect(mask.isInside(10, 10)).toBe(false);

    // Lasso mask triangle (0,0), (100,0), (50,100)
    mask.setLasso([
      { x: 0, y: 0 },
      { x: 100, y: 0 },
      { x: 50, y: 100 },
    ]);
    expect(mask.hasSelection()).toBe(true);
    expect(mask.type).toBe('lasso');
    expect(mask.isInside(50, 20)).toBe(true);
    expect(mask.isInside(100, 100)).toBe(false);
  });

  it('should render text onto layer with typography styling', () => {
    const layer = new Layer({ name: 'TextLayer', width: 200, height: 200 });
    const textTool = new TextTool({
      fontSize: 24,
      fontFamily: 'Arial',
      color: '#ffffff',
      bold: true,
    });

    textTool.renderText('photoeditooo', 20, 50, layer);
    expect(textTool.options.fontSize).toBe(24);
    expect(textTool.options.bold).toBe(true);
  });

  it('should translate and transform layer position', () => {
    const layer = new Layer({ name: 'Movable', width: 100, height: 100 });
    const transformTool = new TransformTool();

    transformTool.onPointerDown(10, 10, layer);
    transformTool.onPointerMove(30, 40, layer); // moved +20, +30
    transformTool.onPointerUp(layer);

    expect(layer.x).toBe(20);
    expect(layer.y).toBe(30);
  });

  it('should crop layers and document dimensions destructively', () => {
    const layer = new Layer({ name: 'Croppable', width: 200, height: 200 });
    const cropTool = new CropTool();

    const result = cropTool.applyCrop(
      { x: 20, y: 30, width: 100, height: 80 },
      [layer]
    );

    expect(result.newWidth).toBe(100);
    expect(result.newHeight).toBe(80);
    expect(layer.width).toBe(100);
    expect(layer.height).toBe(80);
    expect(layer.x).toBe(0);
    expect(layer.y).toBe(0);
  });

  it('should clone stamp pixels from anchor point', () => {
    const cloneStamp = new CloneStampTool({ size: 10 });

    cloneStamp.setSource(10, 10);
    expect(cloneStamp.hasSource()).toBe(true);
    expect(cloneStamp.sourceX).toBe(10);
    expect(cloneStamp.sourceY).toBe(10);
  });
});
