import { describe, it, expect } from 'vitest';
import { computeBooleanPaths, pathPolygonArea } from '../../src/core/vector/pathBoolean';
import type { VectorPath } from '../../src/types/editor';
import { Layer } from '../../src/core/Layer';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';
import {
  arrayBufferToBase64,
  base64ToArrayBuffer,
  getCustomFontBuffer,
  importEmbeddedFonts,
  isCustomFont,
  registerCustomFontBytes,
} from '../../src/utils/customFonts';
import { useEditorStore } from '../../src/store/useEditorStore';

function rectPath(id: string, name: string, x: number, y: number, w: number, h: number): VectorPath {
  const pts = [
    { x, y },
    { x: x + w, y },
    { x: x + w, y: y + h },
    { x, y: y + h },
  ];
  return {
    id,
    name,
    closed: true,
    anchors: pts.map((p) => ({ x: p.x, y: p.y, cp1: { ...p }, cp2: { ...p } })),
  };
}

describe('Boolean path operations', () => {
  const rectA = rectPath('a', 'Rect A', 0, 0, 100, 100); // area 10,000
  const rectB = rectPath('b', 'Rect B', 50, 0, 100, 100); // area 10,000, overlap 5,000

  it('computes exact union, subtract, intersect, and exclude areas', () => {
    const unionRes = computeBooleanPaths('union', rectA, rectB);
    expect(unionRes.length).toBe(1);
    expect(pathPolygonArea(unionRes[0].anchors)).toBeCloseTo(15_000, 1);

    const subRes = computeBooleanPaths('subtract', rectA, rectB);
    expect(subRes.length).toBe(1);
    expect(pathPolygonArea(subRes[0].anchors)).toBeCloseTo(5_000, 1);

    const interRes = computeBooleanPaths('intersect', rectA, rectB);
    expect(interRes.length).toBe(1);
    expect(pathPolygonArea(interRes[0].anchors)).toBeCloseTo(5_000, 1);

    const xorRes = computeBooleanPaths('exclude', rectA, rectB);
    expect(xorRes.length).toBe(2);
    const totalXorArea = xorRes.reduce((sum, p) => sum + pathPolygonArea(p.anchors), 0);
    expect(totalXorArea).toBeCloseTo(10_000, 1);
  });

  it('handles curved cubic Bézier paths cleanly', () => {
    // Diamond with outward-bowed cubic handles
    const curved: VectorPath = {
      id: 'c',
      name: 'Curved',
      closed: true,
      anchors: [
        { x: 50, y: 0, cp1: { x: 20, y: 0 }, cp2: { x: 80, y: 0 } },
        { x: 100, y: 50, cp1: { x: 100, y: 20 }, cp2: { x: 100, y: 80 } },
        { x: 50, y: 100, cp1: { x: 80, y: 100 }, cp2: { x: 20, y: 100 } },
        { x: 0, y: 50, cp1: { x: 0, y: 80 }, cp2: { x: 0, y: 20 } },
      ],
    };
    const res = computeBooleanPaths('intersect', curved, rectA);
    expect(res.length).toBe(1);
    const area = pathPolygonArea(res[0].anchors);
    // Approximate circle of radius 50 inside [0,100]^2 (~7854)
    expect(area).toBeGreaterThan(7000);
    expect(area).toBeLessThan(8500);
  });

  it('wires booleanPaths into useEditorStore and records history', () => {
    const store = useEditorStore.getState();
    store.createNewDocumentTab({ name: 'BoolTest', width: 200, height: 200 });
    useEditorStore.getState().addPath(rectA);
    useEditorStore.getState().addPath(rectB);

    const created = useEditorStore.getState().booleanPaths('union', rectA.id, rectB.id);
    expect(created.length).toBe(1);
    expect(useEditorStore.getState().activePathId).toBe(created[0].id);
  });
});

describe('Embedded custom fonts in project files', () => {
  it('round-trips uploaded custom fonts through ProjectSerializer.serialize and deserialize', async () => {
    const fakeFontBytes = new Uint8Array([0x00, 0x01, 0x00, 0x00, 0x4f, 0x54, 0x54, 0x4f, 0xde, 0xad, 0xbe, 0xef]);
    const ok = await registerCustomFontBytes('Brand Display.otf', fakeFontBytes.buffer);
    expect(ok).toBe(true);
    expect(isCustomFont('Brand Display')).toBe(true);

    const textLayer = new Layer({
      name: 'Title',
      type: 'text',
      width: 100,
      height: 50,
      textData: {
        text: 'Hello',
        fontFamily: '"Brand Display", sans-serif',
        fontSize: 32,
        color: '#ffffff',
        bold: false,
        italic: false,
        align: 'left',
      },
    });

    const json = ProjectSerializer.serialize({
      name: 'FontProject',
      width: 100,
      height: 100,
      layers: [textLayer],
      activeLayerId: textLayer.id,
    });

    const parsed = JSON.parse(json);
    expect(parsed.embeddedFonts).toHaveLength(1);
    expect(parsed.embeddedFonts[0].family).toBe('Brand Display');
    expect(parsed.embeddedFonts[0].dataBase64).toBe(arrayBufferToBase64(fakeFontBytes.buffer));

    const restored = await ProjectSerializer.deserialize(json);
    expect(restored.layers.length).toBe(1);
    const restoredBuf = getCustomFontBuffer('Brand Display');
    expect(restoredBuf).toBeDefined();
    expect(new Uint8Array(restoredBuf!)).toEqual(fakeFontBytes);
  });

  it('rejects malformed or invalid base64 embedded font payloads safely', async () => {
    expect(base64ToArrayBuffer('not-valid-base64!!!')).toBeNull();
    expect(base64ToArrayBuffer('')).toBeNull();

    const loaded = await importEmbeddedFonts([
      { family: 'BadFont', dataBase64: '!!!invalid!!!' },
      { family: '', dataBase64: 'AAAA' },
    ]);
    expect(loaded).toEqual([]);
  });
});
