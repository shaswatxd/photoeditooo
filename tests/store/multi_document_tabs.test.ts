import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';

describe('Multi-Document Tabs System', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  it('adds new documents into documents array and activates the newest document', () => {
    const store = useEditorStore.getState();
    store.initDocument({ name: 'Doc 1', width: 800, height: 600 });

    let state = useEditorStore.getState();
    expect(state.documents.length).toBe(1);
    expect(state.documents[0].name).toBe('Doc 1');
    expect(state.document.name).toBe('Doc 1');
    expect(state.hasDocument).toBe(true);

    // Open second document
    store.initDocument({ name: 'Doc 2', width: 1024, height: 768 });
    state = useEditorStore.getState();
    expect(state.documents.length).toBe(2);
    expect(state.document.name).toBe('Doc 2');
    expect(state.document.width).toBe(1024);
  });

  it('switches between open documents preserving layer and dimension state', () => {
    const store = useEditorStore.getState();
    store.initDocument({ name: 'First', width: 500, height: 400 });
    const firstDocId = useEditorStore.getState().document.id;

    store.initDocument({ name: 'Second', width: 900, height: 700 });
    const secondDocId = useEditorStore.getState().document.id;

    expect(firstDocId).not.toBe(secondDocId);
    expect(useEditorStore.getState().document.name).toBe('Second');

    // Switch back to First
    store.switchDocument(firstDocId);
    let state = useEditorStore.getState();
    expect(state.document.id).toBe(firstDocId);
    expect(state.document.name).toBe('First');
    expect(state.document.width).toBe(500);

    // Switch back to Second
    store.switchDocument(secondDocId);
    state = useEditorStore.getState();
    expect(state.document.id).toBe(secondDocId);
    expect(state.document.name).toBe('Second');
    expect(state.document.width).toBe(900);
  });

  it('closes a background tab without closing or interrupting the active document', () => {
    const store = useEditorStore.getState();
    store.initDocument({ name: 'Tab A', width: 400, height: 300 });
    const tabAId = useEditorStore.getState().document.id;

    store.initDocument({ name: 'Tab B', width: 600, height: 500 });
    const tabBId = useEditorStore.getState().document.id;

    // Close Tab A (which is currently background)
    store.closeDocumentTab(tabAId);
    const state = useEditorStore.getState();
    expect(state.documents.length).toBe(1);
    expect(state.documents[0].id).toBe(tabBId);
    expect(state.document.id).toBe(tabBId);
    expect(state.hasDocument).toBe(true);
  });

  it('closing the active tab activates adjacent document, or resets when all closed', () => {
    const store = useEditorStore.getState();
    store.initDocument({ name: 'Doc 1', width: 400, height: 400 });
    const doc1Id = useEditorStore.getState().document.id;

    store.initDocument({ name: 'Doc 2', width: 500, height: 500 });
    const doc2Id = useEditorStore.getState().document.id;

    // Close Doc 2 (active) -> should activate Doc 1
    store.closeDocumentTab(doc2Id);
    let state = useEditorStore.getState();
    expect(state.documents.length).toBe(1);
    expect(state.document.id).toBe(doc1Id);
    expect(state.hasDocument).toBe(true);

    // Close remaining Doc 1 -> should return to Welcome Screen
    store.closeDocumentTab(doc1Id);
    state = useEditorStore.getState();
    expect(state.documents.length).toBe(0);
    expect(state.hasDocument).toBe(false);
    expect(state.isWelcomeScreen).toBe(true);
  });

  it('duplicates an open document tab with cloned layers and copy suffix', () => {
    const store = useEditorStore.getState();
    store.initDocument({ name: 'Artwork', width: 640, height: 480 });
    const originalDocId = useEditorStore.getState().document.id;

    store.duplicateDocumentTab(originalDocId);
    const state = useEditorStore.getState();
    expect(state.documents.length).toBe(2);
    expect(state.document.name).toBe('Artwork copy');
    expect(state.document.width).toBe(640);
    expect(state.document.height).toBe(480);
    expect(state.isDirty).toBe(true);
  });
});
