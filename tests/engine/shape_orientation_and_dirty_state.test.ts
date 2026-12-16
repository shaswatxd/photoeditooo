import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { SvgExporter } from '../../src/core/io/SvgExporter';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';
import { useEditorStore } from '../../src/store/useEditorStore';
import {
  orientPoint,
  orientationAfterFlip,
  orientationAfterTurns,
  renameForShape,
  traceShapePath,
  type ShapeOrientation,
} from '../../src/core/shapeGeometry';
import type { ShapeData } from '../../src/types/editor';
import { flipLayerPixels, rotateLayerPixelsCW } from '../../src/core/layerGeometry';

const FAKE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';
const originalEncodeCanvas = SvgExporter.encodeCanvas;

beforeEach(() => {
  SvgExporter.encodeCanvas = () => FAKE_PNG;
  useEditorStore.getState().initDocument({ width: 300, height: 300, fillWhite: true });
});

afterEach(() => {
  SvgExporter.encodeCanvas = originalEncodeCanvas;
});

type Step = 'h' | 'v' | 'cw' | 'ccw';

/** What the pixel operations do to one point of the layer and to its box. */
function movePixel(step: Step, p: { x: number; y: number }, box: { w: number; h: number }) {
  if (step === 'h') return { p: { x: box.w - p.x, y: p.y }, box };
  if (step === 'v') return { p: { x: p.x, y: box.h - p.y }, box };
  const cw = (q: { x: number; y: number }, b: { w: number; h: number }) => ({
    p: { x: b.h - q.y, y: q.x },
    box: { w: b.h, h: b.w },
  });
  if (step === 'cw') return cw(p, box);
  let r = { p, box };
  for (let i = 0; i < 3; i++) r = cw(r.p, r.box);
  return r;
}

function track(o: ShapeOrientation, step: Step): ShapeOrientation {
  if (step === 'h') return orientationAfterFlip(o, 'horizontal');
  if (step === 'v') return orientationAfterFlip(o, 'vertical');
  return orientationAfterTurns(o, step === 'cw' ? 1 : 3);
}

describe('Custom shape orientation follows flips and quarter turns', () => {
  it('puts every point where the pixel operations moved it, for any sequence', () => {
    const steps: Step[] = ['h', 'v', 'cw', 'ccw'];
    const W = 7;
    const H = 4;
    const probe = { x: 1, y: 3 };
    // Every sequence of up to four steps.
    const sequences: Step[][] = [[]];
    for (let len = 0; len < 4; len++) {
      for (const seq of sequences.filter((s) => s.length === len)) {
        for (const s of steps) sequences.push([...seq, s]);
      }
    }
    for (const seq of sequences) {
      let o: ShapeOrientation = { mirrored: false, quarterTurns: 0 };
      let moved = { p: probe, box: { w: W, h: H } };
      for (const step of seq) {
        o = track(o, step);
        moved = movePixel(step, moved.p, moved.box);
      }
      expect(orientPoint(o, W, H, probe.x, probe.y), seq.join(',')).toEqual(moved.p);
    }
  });

  it('draws a turned outline inside the layer box and leaves the caller transform alone', () => {
    const calls: string[] = [];
    const ctx = new Proxy({} as Record<string, unknown>, {
      get: (_t, key: string) => (...args: number[]) => {
        calls.push(`${key}(${args.map((a) => Math.round(a * 100) / 100).join(',')})`);
      },
    }) as unknown as CanvasRenderingContext2D;
    const data: ShapeData = {
      kind: 'custom', customShapeId: 'heart', fill: '#ff0000', stroke: 'transparent',
      strokeWidth: 0, cornerRadius: 0, mirrored: false, quarterTurns: 1,
    };
    expect(traceShapePath(ctx, data, 40, 100)).toBe(true);
    // One clockwise quarter turn of a 100 × 40 upright box: x' = 40 - y, y' = x.
    expect(calls).toContain('transform(0,1,-1,0,40,0)');
    expect(calls[0]).toBe('save()');
    expect(calls[calls.length - 1]).toBe('restore()');
  });

  it('keeps a flip when the shape is edited afterwards', () => {
    const store = useEditorStore.getState();
    const layer = store.addShapeLayer({
      kind: 'custom', x: 10, y: 10, width: 80, height: 50, fill: '#ff00ff', customShapeId: 'arrow-right',
    })!;
    store.flipLayer('horizontal', layer.id);
    expect(layer.shapeData).toMatchObject({ mirrored: true, quarterTurns: 0 });
    store.updateShapeLayer(layer.id, { fill: '#00ff00' });
    expect(layer.shapeData).toMatchObject({ mirrored: true, quarterTurns: 0, fill: '#00ff00' });

    store.rotateLayer90(true, layer.id);
    expect(layer.shapeData).toMatchObject({ mirrored: true, quarterTurns: 1 });
    store.rotateLayer90(false, layer.id);
    store.flipLayer('horizontal', layer.id);
    expect(layer.shapeData).toMatchObject({ mirrored: false, quarterTurns: 0 });
  });

  it('keeps the outline in step when the whole canvas is flipped or turned', () => {
    // Image > Rotate image and Flip canvas use the pixel operations directly.
    const layer = useEditorStore.getState().addShapeLayer({
      kind: 'custom', x: 0, y: 0, width: 60, height: 30, customShapeId: 'moon',
    })!;
    rotateLayerPixelsCW(layer);
    expect(layer.shapeData).toMatchObject({ mirrored: false, quarterTurns: 1 });
    flipLayerPixels(layer, 'vertical');
    expect(layer.shapeData).toMatchObject({ mirrored: true, quarterTurns: 1 });
  });

  it('leaves rectangles and ellipses alone', () => {
    const store = useEditorStore.getState();
    const layer = store.addShapeLayer({ kind: 'rect', x: 0, y: 0, width: 40, height: 20 })!;
    store.flipLayer('vertical', layer.id);
    store.rotateLayer90(true, layer.id);
    expect(layer.shapeData?.mirrored).toBeUndefined();
    expect(layer.shapeData?.quarterTurns).toBeUndefined();
  });

  it('saves the orientation in project files and ignores bad values', async () => {
    const store = useEditorStore.getState();
    const layer = store.addShapeLayer({
      kind: 'custom', x: 0, y: 0, width: 50, height: 30, customShapeId: 'lightning',
    })!;
    store.flipLayer('vertical', layer.id);
    (layer.canvas as unknown as { toDataURL: () => string }).toDataURL = () => FAKE_PNG;
    const json = ProjectSerializer.serialize({
      name: 'turned', width: 300, height: 300, layers: [layer], activeLayerId: layer.id,
    });
    const restored = await ProjectSerializer.deserialize(json);
    expect(restored.layers[0].shapeData).toMatchObject({ mirrored: true, quarterTurns: 2 });

    const tampered = JSON.parse(json);
    tampered.layers[0].shapeData.mirrored = 'yes';
    tampered.layers[0].shapeData.quarterTurns = 2.5;
    const safe = await ProjectSerializer.deserialize(JSON.stringify(tampered));
    expect(safe.layers[0].shapeData?.mirrored).toBeUndefined();
    expect(safe.layers[0].shapeData?.quarterTurns).toBeUndefined();
  });
});

describe('Custom shape layer names follow the outline', () => {
  it('renames only a default name', () => {
    expect(renameForShape('Heart 2', 'Heart', '5-Point Star')).toBe('5-Point Star 2');
    expect(renameForShape('Heart', 'Heart', 'Moon')).toBe('Moon');
    expect(renameForShape('My logo', 'Heart', 'Moon')).toBe('My logo');
    expect(renameForShape('Heart 2 copy', 'Heart', 'Moon')).toBe('Heart 2 copy');
  });

  it('renames the layer when another outline is picked', () => {
    const store = useEditorStore.getState();
    const layer = store.addShapeLayer({
      kind: 'custom', x: 0, y: 0, width: 40, height: 40, customShapeId: 'heart',
    })!;
    expect(layer.name).toBe('Heart 1');
    store.updateShapeLayer(layer.id, { customShapeId: 'star-5' });
    expect(layer.name).toBe('5-Point Star 1');
    layer.name = 'Badge';
    store.updateShapeLayer(layer.id, { customShapeId: 'moon' });
    expect(layer.name).toBe('Badge');
  });
});

describe('Layer edits mark the document unsaved', () => {
  const clean = () => useEditorStore.getState().setDirty(false);
  const dirty = () => useEditorStore.getState().isDirty;

  it('covers adding, duplicating, deleting and reordering layers', () => {
    const store = useEditorStore.getState();
    clean();
    const added = store.addLayer('Empty');
    expect(dirty()).toBe(true);

    clean();
    useEditorStore.getState().duplicateLayer(added.id);
    expect(dirty()).toBe(true);

    clean();
    useEditorStore.getState().reorderLayers(0, 1);
    expect(dirty()).toBe(true);

    clean();
    useEditorStore.getState().deleteLayer(added.id);
    expect(dirty()).toBe(true);
  });

  it('covers layer styles', () => {
    const layer = useEditorStore.getState().layers[0];
    clean();
    useEditorStore.getState().setLayerStyles(layer.id, {
      stroke: { enabled: true, color: '#000000', size: 3, opacity: 1 },
    });
    expect(dirty()).toBe(true);
  });
});
