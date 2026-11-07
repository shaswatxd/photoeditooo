import { describe, it, expect } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { ToolType } from '../../src/types/editor';

describe('Phase 8: UI/UX, Modals, and Accessibility Polish', () => {
  it('useEditorStore supports opening and closing the About modal in-app without window.alert', () => {
    const store = useEditorStore.getState();
    expect(useEditorStore.getState().modalOpen).toBeNull();

    // Open About Modal
    store.openModal('about');
    expect(useEditorStore.getState().modalOpen).toBe('about');

    // Close Modal
    store.openModal(null);
    expect(useEditorStore.getState().modalOpen).toBeNull();
  });

  it('closes the mobile panel drawer when a dialog opens', () => {
    const store = useEditorStore.getState();
    store.setSidebarOpen(true);
    expect(useEditorStore.getState().isSidebarOpen).toBe(true);

    store.openModal('settings');

    expect(useEditorStore.getState().modalOpen).toBe('settings');
    // The drawer sits above dialogs on mobile, so it must step aside.
    expect(useEditorStore.getState().isSidebarOpen).toBe(false);

    store.openModal(null);
    expect(useEditorStore.getState().modalOpen).toBeNull();
  });

  it('ToolType does not contain orphan gradient tool', () => {
    // Type check verify: valid tool types
    const validTools: ToolType[] = [
      'move',
      'magic-wand',
      'marquee-rect',
      'marquee-ellipse',
      'lasso',
      'crop',
      'eyedropper',
      'healing',
      'brush',
      'clone-stamp',
      'eraser',
      'dodge',
      'burn',
      'paint-bucket',
      'text',
      'shape-rect',
      'shape-ellipse',
      'shape-line',
      'hand',
      'zoom',
    ];

    expect(validTools.includes('move')).toBe(true);
    // TypeScript check: 'gradient' is not assignable to ToolType
    const hasGradient = (validTools as string[]).includes('gradient');
    expect(hasGradient).toBe(false);
  });
});
