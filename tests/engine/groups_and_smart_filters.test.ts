import { describe, it, expect, beforeEach } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { Compositor } from '../../src/core/Compositor';
import { useEditorStore } from '../../src/store/useEditorStore';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';
import { createCanvas } from '../../src/utils/canvasHelper';

/** Fills a layer with one solid RGBA colour through real ImageData. */
function paintSolid(layer: Layer, r: number, g: number, b: number, a = 255) {
  const img = layer.ctx.createImageData(layer.width, layer.height);
  for (let i = 0; i < img.data.length; i += 4) {
    img.data[i] = r;
    img.data[i + 1] = g;
    img.data[i + 2] = b;
    img.data[i + 3] = a;
  }
  layer.ctx.putImageData(img, 0, 0);
  layer.invalidateRenderCache();
}

function composite(layers: Layer[], width: number, height: number) {
  const target = createCanvas(width, height);
  const ctx = target.getContext('2d')!;
  Compositor.compositeLayers(layers, ctx, width, height);
  return ctx.getImageData(0, 0, width, height).data;
}

const px = (data: Uint8ClampedArray, x = 1, y = 1, width = 4) => {
  const i = (y * width + x) * 4;
  return [data[i], data[i + 1], data[i + 2], data[i + 3]];
};

describe('Group compositing (offscreen group buffer)', () => {
  it('renders a group at the group node position, not at the children positions', () => {
    const bottom = new Layer({ name: 'bottom', width: 4, height: 4 });
    paintSolid(bottom, 255, 0, 0);
    const top = new Layer({ name: 'top', width: 4, height: 4 });
    paintSolid(top, 0, 255, 0);

    const child = new Layer({ name: 'child', width: 4, height: 4 });
    paintSolid(child, 0, 0, 255);

    const group = new Layer({ name: 'group', width: 4, height: 4, isGroup: true, type: 'group' });
    child.groupId = group.id;

    // Array order is bottom → top; the group node sits between the two layers.
    const data = composite([bottom, group, child, top], 4, 4);
    // `top` is drawn last, so the visible pixel is still its colour…
    expect(px(data)).toEqual([0, 255, 0, 255]);

    // …but without `top`, the group's child must be visible above `bottom`.
    const withoutTop = composite([bottom, group, child], 4, 4);
    expect(px(withoutTop)).toEqual([0, 0, 255, 255]);
  });

  it('hides every child when the group is hidden', () => {
    const bottom = new Layer({ name: 'bottom', width: 4, height: 4 });
    paintSolid(bottom, 255, 0, 0);
    const child = new Layer({ name: 'child', width: 4, height: 4 });
    paintSolid(child, 0, 0, 255);
    const group = new Layer({ name: 'group', width: 4, height: 4, isGroup: true, type: 'group' });
    child.groupId = group.id;
    group.visible = false;

    expect(px(composite([bottom, group, child], 4, 4))).toEqual([255, 0, 0, 255]);
  });

  it('keeps nested groups working', () => {
    const bottom = new Layer({ name: 'bottom', width: 4, height: 4 });
    paintSolid(bottom, 255, 0, 0);

    const inner = new Layer({ name: 'inner', width: 4, height: 4, isGroup: true, type: 'group' });
    const leaf = new Layer({ name: 'leaf', width: 4, height: 4 });
    paintSolid(leaf, 10, 20, 30);
    leaf.groupId = inner.id;

    const outer = new Layer({ name: 'outer', width: 4, height: 4, isGroup: true, type: 'group' });
    inner.groupId = outer.id;

    const data = composite([bottom, outer, inner, leaf], 4, 4);
    expect(px(data)).toEqual([10, 20, 30, 255]);
  });

  it('ignores an orphan group reference instead of losing the layer', () => {
    const orphan = new Layer({ name: 'orphan', width: 4, height: 4 });
    paintSolid(orphan, 40, 50, 60);
    orphan.groupId = 'does-not-exist';

    expect(px(composite([orphan], 4, 4))).toEqual([40, 50, 60, 255]);
  });
});

describe('Smart filters (non-destructive stack)', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  function makePosterizedLayer() {
    const layer = new Layer({ name: 'photo', width: 4, height: 4 });
    paintSolid(layer, 200, 40, 128);
    const versionBefore = layer.contentVersion;
    layer.addFilter({
      id: 'fx_1',
      filter: 'posterize',
      params: { posterizeLevels: 2 },
      enabled: true,
      name: 'Posterize',
    });
    return { layer, versionBefore };
  }

  it('applies the stack at composite time without touching the stored pixels', () => {
    const { layer, versionBefore } = makePosterizedLayer();

    // The stack change must not invalidate the pixel buffer (history can share it).
    expect(layer.contentVersion).toBe(versionBefore);
    // Stored pixels are untouched…
    expect(Array.from(layer.ctx.getImageData(0, 0, 1, 1).data)).toEqual([200, 40, 128, 255]);
    // …while the composited result is posterized to 0 or 255 per channel.
    expect(px(composite([layer], 4, 4))).toEqual([255, 0, 255, 255]);
  });

  it('restores the original pixels when the filter is disabled or removed', () => {
    const { layer } = makePosterizedLayer();

    layer.setFilterEnabled('fx_1', false);
    expect(px(composite([layer], 4, 4))).toEqual([200, 40, 128, 255]);

    layer.setFilterEnabled('fx_1', true);
    layer.clearFilters();
    expect(px(composite([layer], 4, 4))).toEqual([200, 40, 128, 255]);
  });

  it('is exposed as store actions and undoable', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 64, height: 64, name: 'Smart' });
    const layer = useEditorStore.getState().layers[0];
    paintSolid(layer, 200, 40, 128);
    // Baseline entry so undo returns to the painted pixels.
    store.pushHistory('Paint');

    expect(useEditorStore.getState().addSmartFilter(layer.id, 'posterize', { posterizeLevels: 2 })).toBe(
      true
    );
    expect(useEditorStore.getState().layers[0].filters.length).toBe(1);
    expect(px(composite(useEditorStore.getState().layers, 64, 64), 1, 1, 64)).toEqual([255, 0, 255, 255]);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().layers[0].filters.length).toBe(0);
    expect(px(composite(useEditorStore.getState().layers, 64, 64), 1, 1, 64)).toEqual([200, 40, 128, 255]);
  });

  it('refuses to add a filter to a locked layer', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 32, height: 32, name: 'Locked' });
    const layer = useEditorStore.getState().layers[0];
    layer.setLocked(true);

    expect(useEditorStore.getState().addSmartFilter(layer.id, 'posterize')).toBe(false);
    expect(useEditorStore.getState().layers[0].filters.length).toBe(0);
  });

  it('survives a project round-trip and drops unknown filters', async () => {
    const layer = new Layer({ name: 'photo', width: 4, height: 4 });
    paintSolid(layer, 200, 40, 128);
    layer.addFilter({
      id: 'fx_keep',
      filter: 'posterize',
      params: { posterizeLevels: 2 },
      enabled: true,
      name: 'Posterize',
    });

    const json = ProjectSerializer.serialize({
      name: 'smart',
      width: 4,
      height: 4,
      layers: [layer],
      activeLayerId: layer.id,
    });
    const parsed = JSON.parse(json);
    expect(parsed.version).toBe('1.5.0');
    expect(parsed.layers[0].filters.length).toBe(1);

    const restored = await ProjectSerializer.deserialize(json);
    expect(restored.layers[0].filters.length).toBe(1);
    expect(restored.layers[0].filters[0].filter).toBe('posterize');
    expect(restored.layers[0].filters[0].params.posterizeLevels).toBe(2);

    // The pixel payload cannot round-trip through the headless canvas mock, so
    // paint the restored layer and check the restored stack still applies.
    paintSolid(restored.layers[0], 200, 40, 128);
    expect(px(composite(restored.layers, 4, 4))).toEqual([255, 0, 255, 255]);

    // An id outside the supported list must be ignored, not executed.
    const hostile = JSON.parse(json);
    hostile.layers[0].filters = [{ filter: 'definitely-not-a-filter', enabled: true }];
    const cleaned = await ProjectSerializer.deserialize(JSON.stringify(hostile));
    expect(cleaned.layers[0].filters.length).toBe(0);
  });
});
