import { describe, expect, it } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';
import { makeVectorMask, renderVectorMask } from '../../src/core/vectorMask';

const square = [
  { x: 10, y: 10 },
  { x: 40, y: 10, cp1: { x: 30, y: 5 } },
  { x: 40, y: 40 },
  { x: 10, y: 40 },
];

describe('vector masks', () => {
  it('copies the vector mask into clones and history snapshots, deeply', () => {
    const layer = new Layer({ name: 'Photo', width: 50, height: 50 });
    layer.vectorMask = makeVectorMask(square, 'path_1');
    const copy = layer.clone('Copy', layer.id);
    expect(copy.vectorMask).toEqual(layer.vectorMask);
    copy.vectorMask!.anchors[0].x = 99;
    copy.vectorMask!.anchors[1].cp1!.x = 99;
    expect(layer.vectorMask.anchors[0].x).toBe(10);
    expect(layer.vectorMask.anchors[1].cp1!.x).toBe(30);
  });

  it('draws into a layer mask and needs at least a triangle', () => {
    const layer = new Layer({ name: 'Photo', width: 50, height: 50 });
    expect(renderVectorMask(layer)).toBe(false);
    layer.vectorMask = makeVectorMask(square, null);
    expect(renderVectorMask(layer)).toBe(true);
    expect(layer.maskCanvas).not.toBeNull();
    expect(layer.maskEnabled).toBe(true);
    expect(layer.editingTarget).toBe('layer');
  });

  it('round-trips through a project file and drops broken data', async () => {
    const layer = new Layer({ name: 'Photo', width: 50, height: 50 });
    layer.vectorMask = { ...makeVectorMask(square, 'path_1'), feather: 5, invert: true };
    const json = ProjectSerializer.serialize({ name: 'P', width: 50, height: 50, layers: [layer], activeLayerId: layer.id });
    const restored = await ProjectSerializer.deserialize(json);
    expect(restored.layers[0].vectorMask).toEqual(layer.vectorMask);

    const broken = JSON.parse(json);
    broken.layers[0].vectorMask = { anchors: [{ x: 'a', y: 1 }, { x: 1, y: 1 }, { x: 2, y: 2 }], feather: 9999 };
    const fixed = await ProjectSerializer.deserialize(JSON.stringify(broken));
    expect(fixed.layers[0].vectorMask).toBeNull();
  });
});
