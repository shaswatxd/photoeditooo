import { afterEach, describe, expect, it, vi } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

describe('document ids', () => {
  afterEach(() => vi.restoreAllMocks());

  it('stay unique for tabs created within the same millisecond', () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000);
    useEditorStore.getState().createNewDocumentTab({ width: 10, height: 10, name: 'A' });
    const first = useEditorStore.getState().activeDocumentId;
    useEditorStore.getState().createNewDocumentTab({ width: 10, height: 10, name: 'B' });
    expect(useEditorStore.getState().activeDocumentId).not.toBe(first);
  });
});
