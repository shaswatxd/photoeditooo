import { describe, it, expect } from 'vitest';
import { ProjectSerializer, PROJECT_FORMAT_VERSION } from '../../src/core/io/ProjectSerializer';
import { Layer } from '../../src/core/Layer';

const FAKE_PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUg==';

function withFakePixels(layer: Layer) {
  (layer.canvas as any).toDataURL = () => FAKE_PNG;
  return layer;
}

describe('Project file fidelity', () => {
  it('writes the current format version and layer metadata', () => {
    const layer = withFakePixels(
      new Layer({
        name: 'Masked',
        width: 40,
        height: 30,
        opacity: 0.4,
        fillOpacity: 0.6,
        blendMode: 'screen',
        lockPixels: true,
        lockPosition: true,
        lockTransparent: true,
        clippingMask: true,
        colorLabel: 'blue',
        x: 12,
        y: -8,
      })
    );
    layer.addMask(true);
    layer.maskEnabled = false;
    (layer.maskCanvas as any).toDataURL = () => FAKE_PNG;

    const json = JSON.parse(
      ProjectSerializer.serialize({
        name: 'fidelity',
        width: 100,
        height: 100,
        layers: [layer],
        activeLayerId: layer.id,
      })
    );

    expect(json.version).toBe(PROJECT_FORMAT_VERSION);
    expect(json.activeLayerId).toBe(layer.id);
    expect(json.layers[0]).toMatchObject({
      name: 'Masked',
      width: 40,
      height: 30,
      opacity: 0.4,
      fillOpacity: 0.6,
      blendMode: 'screen',
      lockPixels: true,
      lockPosition: true,
      lockTransparent: true,
      clippingMask: true,
      colorLabel: 'blue',
      x: 12,
      y: -8,
      maskEnabled: false,
      dataUrl: FAKE_PNG,
      maskDataUrl: FAKE_PNG,
    });
  });

  it('restores groups, masks, locks and adjustment layers from a project file', async () => {
    const group = new Layer({
      name: 'Folder',
      width: 64,
      height: 64,
      type: 'group',
      isGroup: true,
      expanded: false,
    });
    const child = withFakePixels(
      new Layer({
        name: 'Masked Child',
        width: 64,
        height: 64,
        groupId: group.id,
        lockPixels: true,
        fillOpacity: 0.25,
      })
    );
    child.addMask(true);
    (child.maskCanvas as any).toDataURL = () => FAKE_PNG;

    const adjustment = new Layer({
      name: 'Levels 1',
      width: 64,
      height: 64,
      type: 'adjustment',
      adjustment: { type: 'levels', params: { inputBlack: 10 } } as any,
    });

    const json = ProjectSerializer.serialize({
      name: 'grouped',
      width: 64,
      height: 64,
      layers: [group, child, adjustment],
      activeLayerId: child.id,
    });

    const restored = await ProjectSerializer.deserialize(json);

    expect(restored.layers.length).toBe(3);
    const [restoredGroup, restoredChild, restoredAdjustment] = restored.layers;

    expect(restoredGroup.isGroup).toBe(true);
    expect(restoredGroup.type).toBe('group');
    expect(restoredGroup.expanded).toBe(false);

    expect(restoredChild.groupId).toBe(restoredGroup.id);
    expect(restoredChild.lockPixels).toBe(true);
    expect(restoredChild.fillOpacity).toBeCloseTo(0.25, 2);
    expect(restoredChild.maskCanvas).not.toBeNull();
    expect(restoredChild.maskEnabled).toBe(true);

    expect(restoredAdjustment.type).toBe('adjustment');
    expect(restoredAdjustment.adjustment).toEqual({ type: 'levels', params: { inputBlack: 10 } });

    expect(restored.activeLayerId).toBe(restoredChild.id);
  });

  it('drops dangling group references instead of hiding layers', async () => {
    const orphan = withFakePixels(
      new Layer({ name: 'Orphan', width: 16, height: 16, groupId: 'missing-group' })
    );

    const json = ProjectSerializer.serialize({
      name: 'dangling',
      width: 16,
      height: 16,
      layers: [orphan],
    });

    const restored = await ProjectSerializer.deserialize(json);
    expect(restored.layers[0].groupId).toBeNull();
  });

  it('rejects malformed mask payloads and session blob URLs', async () => {
    const layer = new Layer({ name: 'Bad Mask', width: 8, height: 8 });
    const json = JSON.parse(
      ProjectSerializer.serialize({ name: 'bad', width: 8, height: 8, layers: [layer] })
    );

    json.layers[0].maskDataUrl = 'data:image/png;base64,not-valid-@@';
    await expect(ProjectSerializer.deserialize(JSON.stringify(json))).rejects.toThrow(
      'malformed mask data URL'
    );

    json.layers[0].maskDataUrl = 'blob:https://example.com/1234';
    await expect(ProjectSerializer.deserialize(JSON.stringify(json))).rejects.toThrow(
      'malformed mask data URL'
    );
  });

  it('sanitizes text layer metadata on load', async () => {
    const layer = new Layer({ name: 'Text', width: 40, height: 40 });
    const json = JSON.parse(
      ProjectSerializer.serialize({ name: 'text', width: 40, height: 40, layers: [layer] })
    );

    json.layers[0].type = 'text';
    json.layers[0].textData = {
      text: 'A'.repeat(50_000),
      fontSize: 10_000,
      fontFamily: 'X'.repeat(500),
      color: '#fff',
      align: 'center',
    };

    const restored = await ProjectSerializer.deserialize(JSON.stringify(json));
    const textData = restored.layers[0].textData!;

    expect(textData.text.length).toBe(20_000);
    expect(textData.fontSize).toBe(1000);
    expect(textData.fontFamily.length).toBe(120);
  });

  it('persists editable vector shapes and curved text', async () => {
    const shape = new Layer({
      name: 'Rect',
      width: 50,
      height: 40,
      x: 5,
      y: 6,
      type: 'shape',
      shapeData: {
        kind: 'rect',
        fill: '#112233',
        stroke: '#445566',
        strokeWidth: 2,
        cornerRadius: 4,
      },
    });
    const curved = new Layer({
      name: 'Curve',
      width: 120,
      height: 60,
      type: 'text',
      textData: {
        text: 'CURVED',
        fontSize: 22,
        fontFamily: 'Arial, sans-serif',
        color: '#ffffff',
        curve: 40,
      },
    });

    const json = ProjectSerializer.serialize({
      name: 'vector',
      width: 120,
      height: 80,
      layers: [shape, curved],
    });
    const restored = await ProjectSerializer.deserialize(json);

    expect(restored.layers[0].type).toBe('shape');
    expect(restored.layers[0].shapeData).toEqual({
      kind: 'rect',
      fill: '#112233',
      stroke: '#445566',
      strokeWidth: 2,
      cornerRadius: 4,
    });
    expect(restored.layers[1].textData?.curve).toBe(40);
  });

  it('preserves text letterSpacing, lineHeight, warpStyle, shadow and disabled masks', async () => {
    const text = new Layer({
      name: 'StyledText',
      width: 120,
      height: 60,
      type: 'text',
      textData: {
        text: 'TRACKED',
        fontSize: 28,
        fontFamily: 'Inter, sans-serif',
        color: '#ffcc00',
        letterSpacing: 6,
        lineHeight: 36,
        warpStyle: 'none',
        strokeColor: '#000000',
        strokeWidth: 2,
        shadowColor: 'rgba(0,0,0,0.5)',
        shadowBlur: 4,
      },
    });
    text.addMask(true);
    text.setMaskEnabled(false);
    (text.maskCanvas as any).toDataURL = () => FAKE_PNG;

    const json = ProjectSerializer.serialize({
      name: 'text-mask',
      width: 120,
      height: 60,
      layers: [text],
    });
    const restored = await ProjectSerializer.deserialize(json);

    expect(restored.layers[0].textData).toMatchObject({
      text: 'TRACKED',
      letterSpacing: 6,
      lineHeight: 36,
      warpStyle: 'none',
      strokeWidth: 2,
      shadowBlur: 4,
    });
    expect(restored.layers[0].maskCanvas).not.toBeNull();
    expect(restored.layers[0].maskEnabled).toBe(false);
    expect(restored.layers[0].editingTarget).toBe('layer');
  });

  it('downgrades a shape layer with invalid geometry instead of leaving it empty', async () => {
    const shape = new Layer({
      name: 'Broken',
      width: 30,
      height: 30,
      type: 'shape',
      shapeData: { kind: 'rect', fill: '#ff0000', stroke: 'transparent', strokeWidth: 0 },
    });

    const json = JSON.parse(
      ProjectSerializer.serialize({ name: 'broken', width: 30, height: 30, layers: [shape] })
    );
    json.layers[0].shapeData = { kind: 'star', fill: '#ff0000' };

    const restored = await ProjectSerializer.deserialize(JSON.stringify(json));
    expect(restored.layers[0].type).toBe('raster');
    expect(restored.layers[0].shapeData).toBeUndefined();
  });
});
