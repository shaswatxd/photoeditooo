import { describe, it, expect } from 'vitest';
import { readPsd, writePsd } from 'ag-psd';
import { PsdHandler } from '../../src/core/io/PsdHandler';
import { Layer } from '../../src/core/Layer';

const roundTrip = (layers: Layer[]) => {
  const { children, warnings } = PsdHandler.buildPsdLayerTree(layers);
  const buffer = writePsd({ width: 400, height: 200, children });
  const psd = readPsd(buffer, { skipLayerImageData: true, skipThumbnail: true });
  return { nodes: psd.children!, warnings };
};

const textLayer = (extra: Record<string, unknown> = {}) =>
  new Layer({
    name: 'Title',
    width: 300,
    height: 80,
    x: 20,
    y: 30,
    type: 'text',
    textData: {
      text: 'Hello\nWorld',
      fontSize: 40,
      fontFamily: 'Open Sans',
      color: '#ff8800',
      bold: true,
      align: 'center',
      ...extra,
    },
  });

describe('PSD export: editable text and live layer effects', () => {
  it('writes text as a Photoshop text layer', () => {
    const { nodes, warnings } = roundTrip([textLayer()]);
    const text = nodes[0].text!;
    expect(text.text.replace(/\r/g, '\n')).toBe('Hello\nWorld');
    expect(text.style?.font?.name).toBe('OpenSans');
    expect(text.style?.fontSize).toBe(40);
    expect(text.style?.fauxBold).toBe(true);
    expect(text.paragraphStyle?.justification).toBe('center');
    expect(text.transform?.[4]).toBe(170);
    expect(warnings.join(' ')).not.toContain('as pixels');
  });

  it('keeps curved text as pixels and says so', () => {
    const { nodes, warnings } = roundTrip([textLayer({ curve: 40 })]);
    expect(nodes[0].text).toBeUndefined();
    expect(warnings.join(' ')).toContain('exported as pixels');
  });

  it('writes layer styles as live effects', () => {
    const layer = new Layer({
      name: 'Card',
      width: 100,
      height: 60,
      styles: {
        dropShadow: { enabled: true, color: '#000000', blur: 8, offsetX: 0, offsetY: 10, opacity: 0.5 },
        innerShadow: { enabled: true, color: '#111111', blur: 4, offsetX: 2, offsetY: 2, opacity: 0.4 },
        outerGlow: { enabled: true, color: '#ffff00', blur: 12, opacity: 0.8 },
        stroke: { enabled: true, color: '#00ff00', size: 3, opacity: 1 },
        colorOverlay: { enabled: true, color: '#0000ff', opacity: 0.25 },
        gradientOverlay: { enabled: true, colors: ['#ff0000', '#0000ff'], angle: 90, opacity: 1 },
      },
    });
    const fx = roundTrip([layer]).nodes[0].effects!;
    expect(fx.dropShadow?.[0].angle).toBe(90);
    expect(fx.dropShadow?.[0].distance?.value).toBe(10);
    expect(fx.innerShadow).toHaveLength(1);
    expect(fx.outerGlow?.size?.value).toBe(12);
    expect(fx.stroke?.[0].position).toBe('outside');
    expect(fx.solidFill).toHaveLength(1);
    expect(fx.gradientOverlay?.[0].angle).toBe(-90);
    const all = [fx.dropShadow![0], fx.innerShadow![0], fx.outerGlow!, fx.stroke![0], fx.solidFill![0], fx.gradientOverlay![0]];
    for (const effect of all) expect(effect.present).toBe(true);
  });

  it('turns text outline and shadow into effects', () => {
    const fx = roundTrip([
      textLayer({ strokeWidth: 6, strokeColor: '#000000', shadowColor: '#000000', shadowBlur: 5 }),
    ]).nodes[0].effects!;
    expect(fx.stroke?.[0].size?.value).toBe(3);
    expect(fx.dropShadow).toHaveLength(1);
  });
});
