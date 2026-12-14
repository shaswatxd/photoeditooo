import { beforeEach, describe, expect, it, vi } from 'vitest';

// The real model needs a browser worker: return a plain green fill instead.
vi.mock('../../src/core/ai/AiInpaint', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/core/ai/AiInpaint')>();
  return {
    ...real,
    aiInpaint: vi.fn(async (source: HTMLCanvasElement) => {
      const pixels = source.getContext('2d')!.createImageData(source.width, source.height);
      for (let i = 0; i < pixels.data.length; i += 4) pixels.data.set([0, 200, 0, 255], i);
      return { box: { x: 0, y: 0, width: source.width, height: source.height }, pixels };
    }),
  };
});

import { useEditorStore } from '../../src/store/useEditorStore';

const square = (x: number, y: number, s: number) => [
  { x, y },
  { x: x + s, y },
  { x: x + s, y: y + s },
  { x, y: y + s },
];
/** The test canvas only fills white, so pixels are written directly. */
function paint(layer: { ctx: CanvasRenderingContext2D; invalidateRenderCache(): void }, x: number, y: number, s: number, rgb: number[]) {
  const img = layer.ctx.getImageData(x, y, s, s);
  for (let i = 0; i < img.data.length; i += 4) img.data.set([...rgb, 255], i);
  layer.ctx.putImageData(img, x, y);
  layer.invalidateRenderCache();
}
const labels = () => useEditorStore.getState().historyEntries.map((e) => e.description);

describe('object removal history', () => {
  beforeEach(() => {
    useEditorStore.getState().createNewDocumentTab({ name: 't', width: 80, height: 60, fillWhite: true });
    const st = useEditorStore.getState();
    const layer = st.layers.find((l) => l.id === st.activeLayerId)!;
    paint(layer, 10, 10, 10, [224, 0, 0]);
    paint(layer, 50, 30, 10, [224, 0, 0]);
    st.pushHistory('paint');
  });

  it('records one step for a removal that AI redoes', async () => {
    const st = useEditorStore.getState();
    expect(st.removeObjectArea(square(5, 5, 20), { deferHistory: true })).toBe(true);
    expect(labels().slice(-1)[0]).toBe('paint');
    expect(await st.retryRemovalWithAi()).toBe(true);
    expect(labels().slice(-2)).toEqual(['paint', 'Remove object with AI']);
  });

  it('records the texture fill when AI does not run', () => {
    const st = useEditorStore.getState();
    st.removeObjectArea(square(5, 5, 20), { deferHistory: true });
    st.commitRemovalHistory(useEditorStore.getState().lastRemoval!);
    expect(labels().slice(-1)[0]).toBe('Remove object');
  });

  it('records nothing for a removal that was painted over', () => {
    const st = useEditorStore.getState();
    st.removeObjectArea(square(5, 5, 20), { deferHistory: true });
    const removal = useEditorStore.getState().lastRemoval!;
    const layer = st.layers.find((l) => l.id === st.activeLayerId)!;
    paint(layer, 12, 12, 4, [0, 0, 255]);
    st.commitRemovalHistory(removal);
    expect(labels().slice(-1)[0]).toBe('paint');
  });

  it('keeps a newer removal retryable when an older AI fill finishes', async () => {
    const st = useEditorStore.getState();
    st.removeObjectArea(square(5, 5, 20));
    const first = useEditorStore.getState().lastRemoval!;
    const running = st.retryRemovalWithAi(first);
    st.removeObjectArea(square(45, 25, 20));
    const second = useEditorStore.getState().lastRemoval!;
    expect(await running).toBe(true);
    expect(useEditorStore.getState().lastRemoval).toBe(second);
  });
});
