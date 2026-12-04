import { describe, expect, it } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

const s = () => useEditorStore.getState();
const steps = () => s().history.getEntries().map((e) => e.description);

describe('undo history across document tabs', () => {
  it('survives switching, opening and closing other tabs', () => {
    s().initDocument({ width: 40, height: 30, name: 'A' });
    const a = s().activeDocumentId!;
    s().addLayer('One');
    s().addLayer('Two');
    const before = steps();

    s().createNewDocumentTab({ width: 10, height: 10, name: 'B' });
    const b = s().activeDocumentId!;
    s().switchDocument(a);
    expect(steps()).toEqual(before);

    s().switchDocument(b);
    s().closeDocumentTab(b);
    expect(steps()).toEqual(before);
    s().undo();
    expect(s().layers.map((l) => l.name)).not.toContain('Two');
  });
});
