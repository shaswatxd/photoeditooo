import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { SvgExporter } from '../../src/core/io/SvgExporter';
import { layoutCurvedText } from '../../src/utils/textLayout';
import { useEditorStore } from '../../src/store/useEditorStore';

const FAKE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';

const originalEncodeCanvas = SvgExporter.encodeCanvas;

beforeEach(() => {
  SvgExporter.encodeCanvas = () => FAKE_PNG;
});

afterEach(() => {
  SvgExporter.encodeCanvas = originalEncodeCanvas;
});

function stubPixels(layer: Layer) {
  (layer.canvas as any).toDataURL = () => FAKE_PNG;
  if (layer.maskCanvas) (layer.maskCanvas as any).toDataURL = () => FAKE_PNG;
  return layer;
}

describe('Vector shape layers', () => {
  it('keeps shape geometry as editable data and re-renders on change', () => {
    const layer = new Layer({
      name: 'Rectangle 1',
      width: 120,
      height: 80,
      x: 10,
      y: 20,
      type: 'shape',
      shapeData: { kind: 'rect', fill: '#ff0000', stroke: 'transparent', strokeWidth: 0, cornerRadius: 0 },
    });

    expect(layer.type).toBe('shape');
    expect(layer.shapeData?.kind).toBe('rect');

    const versionBefore = layer.contentVersion;
    layer.setShapeData({ cornerRadius: 12, fill: '#00ff00' });

    expect(layer.shapeData).toMatchObject({ cornerRadius: 12, fill: '#00ff00' });
    expect(layer.contentVersion).toBeGreaterThan(versionBefore);
  });

  it('creates, updates and commits shape layers through the store', () => {
    useEditorStore.getState().initDocument({ width: 200, height: 200, fillWhite: true });

    const layer = useEditorStore.getState().addShapeLayer({
      kind: 'ellipse',
      x: 20,
      y: 30,
      width: 80,
      height: 60,
      fill: '#123456',
      stroke: '#ffffff',
      strokeWidth: 3,
    });

    expect(layer).not.toBeNull();
    expect(layer!.type).toBe('shape');
    expect(layer!.shapeData).toMatchObject({ kind: 'ellipse', fill: '#123456', strokeWidth: 3 });
    expect(useEditorStore.getState().activeLayerId).toBe(layer!.id);
    expect(useEditorStore.getState().layers.some((l) => l.id === layer!.id)).toBe(true);

    useEditorStore.getState().updateShapeLayer(layer!.id, { fill: '#abcdef' });
    expect(layer!.shapeData?.fill).toBe('#abcdef');

    const historyLength = useEditorStore.getState().historyEntries.length;
    useEditorStore.getState().commitShapeLayer(layer!.id);
    expect(useEditorStore.getState().historyEntries.length).toBe(historyLength + 1);
    const entries = useEditorStore.getState().historyEntries;
    expect(entries[entries.length - 1]?.description).toContain('Edit Shape');
  });

  it('normalises negative drag rectangles into a positive layer box', () => {
    useEditorStore.getState().initDocument({ width: 200, height: 200, fillWhite: true });

    const layer = useEditorStore.getState().addShapeLayer({
      kind: 'rect',
      x: 100,
      y: 120,
      width: -40,
      height: -30,
      fill: '#ff0000',
    });

    expect(layer!.x).toBe(60);
    expect(layer!.y).toBe(90);
    expect(layer!.width).toBe(40);
    expect(layer!.height).toBe(30);
  });
});

describe('Curved text layout', () => {
  it('arches text upward with a positive curve', () => {
    const glyphs = layoutCurvedText(['A', 'B', 'C'], [10, 10, 10], 50, 100, 50);

    expect(glyphs.length).toBe(3);
    expect(glyphs[1].x).toBeCloseTo(100, 5);
    expect(glyphs[1].y).toBeCloseTo(50, 5);
    expect(glyphs[1].rotation).toBeCloseTo(0, 5);

    // Edges sit lower than the centre for an upward arch
    expect(glyphs[0].y).toBeGreaterThan(50);
    expect(glyphs[2].y).toBeGreaterThan(50);
    expect(glyphs[0].x).toBeLessThan(100);
    expect(glyphs[2].x).toBeGreaterThan(100);
  });

  it('mirrors the arch for a negative curve', () => {
    const glyphs = layoutCurvedText(['A', 'B', 'C'], [10, 10, 10], -50, 100, 50);

    expect(glyphs[0].y).toBeLessThan(50);
    expect(glyphs[2].y).toBeLessThan(50);
    expect(glyphs[0].rotation).toBeGreaterThan(0);
  });

  it('returns nothing for straight text or empty input', () => {
    expect(layoutCurvedText(['A'], [10], 0, 0, 0)).toEqual([]);
    expect(layoutCurvedText([], [], 50, 0, 0)).toEqual([]);
  });
});

describe('SVG export', () => {
  it('exports shape layers as real vector elements and text as <text>', () => {
    const rect = new Layer({
      name: 'Rect',
      width: 100,
      height: 50,
      x: 10,
      y: 20,
      type: 'shape',
      shapeData: { kind: 'rect', fill: '#ff0000', stroke: '#000000', strokeWidth: 2, cornerRadius: 8 },
    });
    const ellipse = new Layer({
      name: 'Ellipse',
      width: 60,
      height: 60,
      x: 120,
      y: 20,
      type: 'shape',
      shapeData: { kind: 'ellipse', fill: 'transparent', stroke: '#00ff00', strokeWidth: 4 },
    });
    const text = new Layer({
      name: 'Title',
      width: 200,
      height: 80,
      x: 10,
      y: 100,
      type: 'text',
      textData: {
        text: 'Hi & <you>',
        fontSize: 24,
        fontFamily: 'Arial, sans-serif',
        color: '#ffffff',
        bold: true,
        align: 'center',
      },
    });

    const { svg, warnings } = SvgExporter.exportToSvg([rect, ellipse, text], 300, 200);

    expect(warnings).toEqual([]);
    expect(svg).toContain('<svg');
    expect(svg).toContain('<rect');
    expect(svg).toContain('fill="#ff0000"');
    expect(svg).toContain('rx="8"');
    expect(svg).toContain('<ellipse');
    expect(svg).toContain('fill="none"');
    expect(svg).toContain('stroke="#00ff00"');
    expect(svg).toContain('<text');
    expect(svg).toContain('Hi &amp; &lt;you&gt;');
    expect(svg).toContain('font-weight="700"');
    expect(svg).toContain('text-anchor="middle"');
    expect(svg).toContain('viewBox="0 0 300 200"');
  });

  it('embeds raster layers and layer masks, and warns about adjustment layers', () => {
    const raster = stubPixels(new Layer({ name: 'Photo', width: 80, height: 60, x: 5, y: 5 }));
    const masked = stubPixels(new Layer({ name: 'Masked', width: 40, height: 40, x: 90, y: 10 }));
    masked.addMask(true);
    (masked.maskCanvas as any).toDataURL = () => FAKE_PNG;

    const adjustment = new Layer({
      name: 'Levels 1',
      width: 100,
      height: 100,
      type: 'adjustment',
      adjustment: { type: 'levels', params: {} } as any,
    });

    const { svg, warnings } = SvgExporter.exportToSvg([raster, masked, adjustment], 200, 150);

    expect(svg).toContain('<image');
    expect(svg).toContain(FAKE_PNG);
    expect(svg).toContain('<mask id="mask-1"');
    expect(svg).toContain('mask="url(#mask-1)"');
    expect(warnings.some((w) => w.includes('Adjustment layer'))).toBe(true);
  });

  it('keeps clipping masks visually correct by pre-clipping the layer', () => {
    const base = stubPixels(new Layer({ name: 'Base', width: 50, height: 50, x: 0, y: 0 }));
    const clipped = stubPixels(
      new Layer({ name: 'Clipped', width: 50, height: 50, x: 0, y: 0, clippingMask: true })
    );

    const { svg } = SvgExporter.exportToSvg([base, clipped], 50, 50);

    // Two embedded images: base + pre-clipped result
    expect((svg.match(/<image/g) || []).length).toBe(2);
  });

  it('exports Hue, Saturation, Color, and Luminosity blend modes as CSS mix-blend-mode', () => {
    const modes = ['hue', 'saturation', 'color', 'luminosity'] as const;
    for (const mode of modes) {
      const layer = new Layer({
        name: `Blend-${mode}`,
        width: 40,
        height: 40,
        type: 'shape',
        blendMode: mode,
        shapeData: { kind: 'rect', fill: '#336699', stroke: 'none', strokeWidth: 0, cornerRadius: 0 },
      });
      const { svg } = SvgExporter.exportToSvg([layer], 40, 40);
      expect(svg).toContain(`mix-blend-mode:${mode}`);
    }
  });
});
