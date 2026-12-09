import { describe, expect, it } from 'vitest';
import { decodeMask, encodeMask } from '../../src/core/io/selectionCodec';
import { ProjectSerializer } from '../../src/core/io/ProjectSerializer';
import { useEditorStore } from '../../src/store/useEditorStore';
import { fontFamilyFromFileName } from '../../src/utils/customFonts';

const sample = () => {
  const mask = new Uint8Array(40 * 30);
  mask.fill(255, 100, 900);
  mask[5] = 128;
  return mask;
};

describe('selection persistence', () => {
  it('round-trips a mask and rejects the wrong size or garbage', () => {
    const encoded = encodeMask(sample());
    expect(decodeMask(encoded, 1200)).toEqual(sample());
    expect(decodeMask(encoded, 1199)).toBeNull();
    expect(decodeMask('!!!', 1200)).toBeNull();
    expect(decodeMask(btoa('\u0001\u00ff'), 1200)).toBeNull();
  });

  it('restores the active and named selections from a project', async () => {
    const json = ProjectSerializer.serialize({
      name: 'sel',
      width: 40,
      height: 30,
      layers: [],
      selection: sample(),
      savedSelections: [
        { name: 'Sky', mask: sample(), width: 40, height: 30 },
        { name: 'Stale size', mask: new Uint8Array(4), width: 2, height: 2 },
      ],
    });
    const project = await ProjectSerializer.deserialize(json);
    expect(project.savedSelections?.map((s) => s.name)).toEqual(['Sky']);

    useEditorStore.getState().openDocumentSafe(project);
    const state = useEditorStore.getState();
    expect(state.selectionMask.hasSelection()).toBe(true);
    expect(state.selectionMask.getMaskData(40, 30)).toEqual(sample());
    expect(state.savedSelections).toHaveLength(1);
  });

  it('keeps named selections with their own tab', () => {
    const first = useEditorStore.getState().activeDocumentId!;
    useEditorStore.getState().createNewDocumentTab({ width: 10, height: 10, name: 'Other' });
    expect(useEditorStore.getState().savedSelections).toHaveLength(0);
    useEditorStore.getState().switchDocument(first);
    expect(useEditorStore.getState().savedSelections.map((s) => s.name)).toEqual(['Sky']);
  });
});

describe('custom font names', () => {
  it('strips the extension and unsafe characters', () => {
    expect(fontFamilyFromFileName('My_Font-Bold.TTF')).toBe('My_Font-Bold');
    expect(fontFamilyFromFileName('a";}body{.otf')).toBe('a body');
    expect(fontFamilyFromFileName('....woff2')).toBe('Custom Font');
  });
});
