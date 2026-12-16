import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { SvgExporter } from '../../src/core/io/SvgExporter';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';
import { useEditorStore } from '../../src/store/useEditorStore';
import { lineEndpoints, lineLayerBox } from '../../src/core/shapeGeometry';

const FAKE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
const originalEncodeCanvas = SvgExporter.encodeCanvas;

beforeEach(() => {
  SvgExporter.encodeCanvas = () => FAKE_PNG;
  useEditorStore.getState().initDocument({ width: 300, height: 300, fillWhite: true });
});

afterEach(() => {
  SvgExporter.encodeCanvas = originalEncodeCanvas;
});

const docEnds = (layer: Layer) => {
  const e = lineEndpoints(layer.shapeData!, layer.width, layer.height);
  return [layer.x + e.x1, layer.y + e.y1, layer.x + e.x2, layer.y + e.y2];
};

describe('Editable line shapes', () => {
  it('pads the layer box around both ends and remembers the direction', () => {
    expect(lineLayerBox(10, 10, 110, 60, 6)).toEqual({
      x: 7,
      y: 7,
      width: 106,
      height: 56,
      lineDirection: 'down',
    });
    expect(lineLayerBox(10, 60, 110, 10, 6).lineDirection).toBe('up');
    // A flat line still gets a box tall enough for its stroke.
    expect(lineLayerBox(0, 50, 100, 50, 8).height).toBe(8);
  });

  it('is created from the drag vector as a stroke-only vector layer', () => {
    const layer = useEditorStore.getState().addShapeLayer({
      kind: 'line',
      x: 200,
      y: 40,
      width: -150,
      height: 100,
      stroke: '#ff0000',
      strokeWidth: 4,
    })!;
    expect(layer.type).toBe('shape');
    expect(layer.name).toBe('Line 1');
    expect(layer.shapeData).toMatchObject({ kind: 'line', fill: 'transparent', stroke: '#ff0000', lineDirection: 'up' });
    // Starts at (200,40), ends at (50,140): the 'up' diagonal of the box.
    expect(docEnds(layer).sort((a, b) => a - b)).toEqual([40, 50, 140, 200]);
  });

  it('keeps its end points when the stroke gets thicker', () => {
    const layer = useEditorStore.getState().addShapeLayer({
      kind: 'line', x: 20, y: 30, width: 100, height: 0, stroke: '#000000', strokeWidth: 2,
    })!;
    const before = docEnds(layer);
    useEditorStore.getState().updateShapeLayer(layer.id, { strokeWidth: 20 });
    expect(layer.height).toBeGreaterThanOrEqual(20);
    expect(docEnds(layer)).toEqual(before);
  });

  it('exports to SVG as a real <line>', () => {
    const layer = useEditorStore.getState().addShapeLayer({
      kind: 'line', x: 10, y: 10, width: 80, height: 40, stroke: '#00ff00', strokeWidth: 3,
    })!;
    const { svg } = SvgExporter.exportToSvg([layer], 300, 300);
    expect(svg).toContain('<line x1="10" y1="10" x2="90" y2="50" stroke="#00ff00" stroke-width="3"');
  });
});

describe('Editable custom shapes', () => {
  it('stores the chosen outline and can switch to another one', () => {
    const layer = useEditorStore.getState().addShapeLayer({
      kind: 'custom', x: 10, y: 10, width: 80, height: 80, fill: '#ff00ff', customShapeId: 'star-5',
    })!;
    expect(layer.name).toBe('5-Point Star 1');
    expect(layer.shapeData).toMatchObject({ kind: 'custom', customShapeId: 'star-5', fill: '#ff00ff' });
    const version = layer.contentVersion;
    useEditorStore.getState().updateShapeLayer(layer.id, { customShapeId: 'heart' });
    expect(layer.shapeData?.customShapeId).toBe('heart');
    expect(layer.contentVersion).toBeGreaterThan(version);
  });

  it('falls back to a known outline for an unknown id', () => {
    const layer = useEditorStore.getState().addShapeLayer({
      kind: 'custom', x: 0, y: 0, width: 40, height: 40, customShapeId: 'nope',
    })!;
    expect(layer.shapeData?.customShapeId).toBe('heart');
  });
});

describe('Project files keep line and custom shapes editable', () => {
  it('round-trips both kinds and sanitises bad values', async () => {
    const line = useEditorStore.getState().addShapeLayer({
      kind: 'line', x: 10, y: 90, width: 100, height: -60, stroke: '#123456', strokeWidth: 5,
    })!;
    const custom = useEditorStore.getState().addShapeLayer({
      kind: 'custom', x: 0, y: 0, width: 50, height: 50, customShapeId: 'gear',
    })!;
    for (const l of [line, custom]) (l.canvas as any).toDataURL = () => FAKE_PNG;

    const json = ProjectSerializer.serialize({
      name: 'shapes', width: 300, height: 300, layers: [line, custom], activeLayerId: line.id,
    });
    const restored = await ProjectSerializer.deserialize(json);
    const [rLine, rCustom] = restored.layers;
    expect(rLine.type).toBe('shape');
    expect(rLine.shapeData).toMatchObject({ kind: 'line', lineDirection: 'up', strokeWidth: 5 });
    expect(rCustom.shapeData).toMatchObject({ kind: 'custom', customShapeId: 'gear' });

    const tampered = JSON.parse(json);
    tampered.layers[1].shapeData.customShapeId = '<script>';
    const safe = await ProjectSerializer.deserialize(JSON.stringify(tampered));
    expect(safe.layers[1].shapeData?.customShapeId).toBe('heart');
  });
});

describe('Line shapes follow flips and quarter turns', () => {
  it('switches diagonal on a flip and on an odd number of quarter turns', () => {
    const layer = useEditorStore.getState().addShapeLayer({
      kind: 'line', x: 10, y: 10, width: 80, height: 40, stroke: '#000000', strokeWidth: 2,
    })!;
    expect(layer.shapeData?.lineDirection).toBe('down');
    useEditorStore.getState().flipLayer('horizontal', layer.id);
    expect(layer.shapeData?.lineDirection).toBe('up');
    useEditorStore.getState().rotateLayer90(true, layer.id);
    expect(layer.shapeData?.lineDirection).toBe('down');
    useEditorStore.getState().rotateLayer90(false, layer.id);
    expect(layer.shapeData?.lineDirection).toBe('up');
  });
});
