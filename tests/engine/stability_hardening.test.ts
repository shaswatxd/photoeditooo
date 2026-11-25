import { describe, it, expect, beforeEach } from 'vitest';
import { HistoryManager } from '../../src/core/HistoryManager';
import { Layer } from '../../src/core/Layer';
import { Compositor } from '../../src/core/Compositor';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';
import { AutosaveManager, MemoryAutosaveStorage } from '../../src/core/io/AutosaveManager';
import { createCanvas } from '../../src/utils/canvasHelper';
import { useEditorStore } from '../../src/store/useEditorStore';

function makeLayer(name = 'Base', width = 100, height = 100) {
  return new Layer({ name, width, height });
}

describe('Stability hardening: history memory model (F1/F9)', () => {
  it('keeps undo depth affordable by sharing unchanged layer pixels', () => {
    const history = new HistoryManager(25);
    const layers = [makeLayer('bottom', 64, 64), makeLayer('middle', 64, 64), makeLayer('top', 64, 64)];

    history.pushState('open', layers, layers[0].id);
    const baseline = history.getTotalMemoryBytes();

    // 10 property-only edits (visibility, opacity, blend mode …)
    for (let i = 0; i < 10; i++) {
      layers[0].setOpacity(0.9 - i / 20);
      layers[1].setVisible(i % 2 === 0);
      history.pushState(`prop-${i}`, layers, layers[0].id);
    }

    expect(history.getEntries().length).toBe(11);
    // Only the first snapshot allocated pixels.
    expect(history.getTotalMemoryBytes()).toBe(baseline);
    expect(baseline).toBe(3 * 64 * 64 * 4);
  });

  it('copies only the layer that was painted', () => {
    const history = new HistoryManager(25);
    const layers = [makeLayer('bottom', 64, 64), makeLayer('top', 64, 64)];
    history.pushState('open', layers, layers[1].id);

    layers[1].ctx.fillRect(0, 0, 8, 8);
    layers[1].invalidateRenderCache();
    history.pushState('paint top', layers, layers[1].id);

    const [first, second] = history.getEntries();
    expect(second.layers[0].canvas).toBe(first.layers[0].canvas); // untouched → shared
    expect(second.layers[1].canvas).not.toBe(first.layers[1].canvas); // painted → copied
    expect(history.getTotalMemoryBytes()).toBe(3 * 64 * 64 * 4);
  });

  it('keeps shared snapshots independent from later painting', () => {
    const history = new HistoryManager(10);
    const live = makeLayer('live', 16, 16);

    history.pushState('empty', [live], live.id);
    history.pushState('empty-again', [live], live.id); // shares pixels with the first entry
    expect(history.getEntries()[1].layers[0].canvas).toBe(history.getEntries()[0].layers[0].canvas);

    live.ctx.fillRect(0, 0, 16, 16);
    live.invalidateRenderCache();
    history.pushState('filled', [live], live.id);

    const restored = history.undo();
    expect(restored).not.toBeNull();
    expect(restored!.layers[0].ctx.getImageData(0, 0, 1, 1).data[3]).toBe(0);

    const restoredFilled = history.redo();
    expect(restoredFilled!.layers[0].ctx.getImageData(0, 0, 1, 1).data[3]).toBe(255);
  });

  it('enforces the memory budget even when minEntries asks for more', () => {
    const history = new HistoryManager({
      maxEntries: 50,
      maxMemoryBytes: 100 * 1024, // one 100x100 snapshot is 40 KB
      minEntries: 3,
    });

    const layer = makeLayer('l', 100, 100);
    for (let i = 0; i < 6; i++) {
      layer.invalidateRenderCache();
      history.pushState(`s${i}`, [layer], layer.id);
    }

    expect(history.getTotalMemoryBytes()).toBeLessThanOrEqual(history.getMaxMemoryBytes());
    expect(history.getEntries().length).toBeGreaterThanOrEqual(2);
    expect(history.isOverBudget()).toBe(false);
  });

  it('reports when even two entries cannot fit the budget', () => {
    const history = new HistoryManager({ maxEntries: 50, maxMemoryBytes: 1024, minEntries: 3 });
    const layer = makeLayer('l', 100, 100);

    layer.invalidateRenderCache();
    history.pushState('a', [layer], layer.id);
    layer.invalidateRenderCache();
    history.pushState('b', [layer], layer.id);

    expect(history.getEntries().length).toBe(2);
    expect(history.isOverBudget()).toBe(true);
  });

  it('does not free pixel buffers that a surviving entry still shares', () => {
    const history = new HistoryManager({ maxEntries: 2, maxMemoryBytes: 1024 * 1024 });
    const layer = makeLayer('l', 16, 16);

    history.pushState('a', [layer], layer.id);
    history.pushState('b', [layer], layer.id); // shares a's canvas
    history.pushState('c', [layer], layer.id); // forces eviction of 'a'

    const entries = history.getEntries();
    expect(entries.length).toBe(2);
    expect(entries[0].layers[0].canvas.width).toBe(16);
    expect(entries[0].layers[0].canvas.getContext('2d')).not.toBeNull();
  });
});

describe('Stability hardening: composite buffers (F2)', () => {
  it('reuses one render target instead of allocating per composite', () => {
    const layer = makeLayer('masked', 32, 32);
    layer.addMask(true);

    const first = layer.getRenderCanvas();
    const second = layer.getRenderCanvas();
    expect(first).toBe(second);

    // A mask edit must not change the buffer identity, only its contents.
    layer.invalidateRenderCache();
    const third = layer.getRenderCanvas();
    expect(third).toBe(first);
  });

  it('releases cached composite buffers without touching layer pixels', () => {
    const layer = makeLayer('masked', 16, 16);
    layer.addMask(true);
    layer.ctx.fillRect(0, 0, 4, 4);
    const canvas = layer.canvas;

    layer.getRenderCanvas();
    layer.releaseRenderCaches();

    expect(layer.canvas).toBe(canvas);
    expect(layer.canvas.width).toBe(16);
    expect(layer.ctx.getImageData(0, 0, 1, 1).data[3]).toBe(255);
  });

  it('keeps compositing two clipped layers into one reusable buffer', () => {
    const base = makeLayer('base', 24, 24);
    base.ctx.fillRect(0, 0, 12, 12);
    base.invalidateRenderCache();

    const clippedA = makeLayer('clipA', 24, 24);
    clippedA.setClippingMask(true);
    clippedA.ctx.fillRect(0, 0, 8, 8);
    clippedA.invalidateRenderCache();

    const clippedB = makeLayer('clipB', 24, 24);
    clippedB.setClippingMask(true);
    clippedB.ctx.fillRect(4, 4, 8, 8);
    clippedB.invalidateRenderCache();

    const target = createCanvas(24, 24);
    const ctx = target.getContext('2d')!;
    Compositor.compositeLayers([base, clippedA, clippedB], ctx, 24, 24);

    // The clip buffer must be cleared between layers: clippedB may not inherit
    // clippedA's pixels outside its own bounding box.
    const pixel = ctx.getImageData(0, 0, 1, 1).data[3];
    expect(pixel).toBe(255);
  });
});

describe('Stability hardening: undo releases live canvases (F8)', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  it('frees the replaced document canvases when undoing', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 48, height: 48, name: 'ReleaseTest' });

    const live = useEditorStore.getState().layers[0];
    store.pushHistory('Open');
    // A real pixel change: the test canvas mock paints fillRect white on the
    // white background, which history now correctly treats as no change.
    const dab = live.ctx.getImageData(0, 0, 8, 8);
    dab.data.fill(0);
    live.ctx.putImageData(dab, 0, 0);
    live.invalidateRenderCache();
    store.pushHistory('Paint');

    store.undo();

    expect(live.canvas.width).toBe(0);
    const restored = useEditorStore.getState().layers[0];
    expect(restored).not.toBe(live);
    expect(restored.canvas.width).toBe(48);
  });
});

describe('Stability hardening: incremental autosave (F3)', () => {
  function instrument(layer: Layer) {
    let encodes = 0;
    (layer.canvas as unknown as { toDataURL: () => string }).toDataURL = () => {
      encodes++;
      return 'data:image/png;base64,AAAA';
    };
    return () => encodes;
  }

  const project = (layer: Layer) => ({
    name: 'incremental',
    width: layer.width,
    height: layer.height,
    layers: [layer],
    activeLayerId: layer.id,
  });

  it('re-encodes only layers whose pixels changed', async () => {
    const layer = makeLayer('base', 32, 32);
    const encodes = instrument(layer);

    await ProjectSerializer.serializeAsync(project(layer), { yieldToUi: false });
    expect(encodes()).toBe(1);

    // Nothing changed: the cached data URL is reused.
    await ProjectSerializer.serializeAsync(project(layer), { yieldToUi: false });
    expect(encodes()).toBe(1);

    layer.invalidateRenderCache();
    await ProjectSerializer.serializeAsync(project(layer), { yieldToUi: false });
    expect(encodes()).toBe(2);
  });

  it('refuses oversized documents before encoding anything', async () => {
    const layer = makeLayer('big', 64, 64);
    const encodes = instrument(layer);

    await expect(
      ProjectSerializer.serializeAsync(project(layer), { maxPixels: 1000, yieldToUi: true })
    ).rejects.toThrow(/too large to autosave/);
    expect(encodes()).toBe(0);
  });

  it('surfaces the size refusal through the manager instead of logging silently', async () => {
    const layer = makeLayer('big', 64, 64);
    const manager = new AutosaveManager(new MemoryAutosaveStorage(), { maxPixels: 1000 });
    manager.start(() => ({
      name: 'big',
      width: 64,
      height: 64,
      layers: [layer],
      activeLayerId: layer.id,
    }));

    const saved = await manager.saveIfDirty();

    expect(saved).toBe(false);
    expect(manager.getLastError()?.name).toBe('ProjectSizeError');
    expect(await manager.readSnapshot()).toBeNull();
    // A document that is simply too large must not retry on every tick.
    expect(manager.isDirty()).toBe(false);
  });

  it('writes a snapshot that restores the same layer structure', async () => {
    const layer = makeLayer('base', 24, 24);
    layer.invalidateRenderCache();
    const manager = new AutosaveManager(new MemoryAutosaveStorage(), { now: () => 42 });
    manager.start(() => ({
      name: 'roundtrip',
      width: 24,
      height: 24,
      layers: [layer],
      activeLayerId: layer.id,
    }));

    expect(await manager.saveIfDirty()).toBe(true);
    const snapshot = await manager.readSnapshot();
    const restored = await ProjectSerializer.deserialize(snapshot!.projectJson);

    expect(restored.name).toBe('roundtrip');
    expect(restored.layers.length).toBe(1);
    expect(restored.layers[0].id).toBe(layer.id);
    expect(manager.getLastError()).toBeNull();
  });
});
