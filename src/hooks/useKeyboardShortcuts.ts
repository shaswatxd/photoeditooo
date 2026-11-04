import { useEffect } from 'react';
import { useEditorStore } from '../store/useEditorStore';

export function useKeyboardShortcuts() {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input or textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

      const store = useEditorStore.getState();
      const isCtrl = e.ctrlKey || e.metaKey;

      // Undo / Redo
      if (isCtrl && (e.key === 'z' || e.key === 'Z')) {
        e.preventDefault();
        if (e.shiftKey) {
          store.redo();
        } else {
          store.undo();
        }
        return;
      }

      // New Project (Ctrl+N)
      if (isCtrl && (e.key === 'n' || e.key === 'N')) {
        e.preventDefault();
        store.openModal('new-doc');
        return;
      }

      // Close Document (Ctrl+W)
      if (isCtrl && (e.key === 'w' || e.key === 'W')) {
        if (store.hasDocument) {
          e.preventDefault();
          store.closeDocument();
        }
        return;
      }

      // Home / Start Screen (Alt+H)
      if (e.altKey && (e.key === 'h' || e.key === 'H')) {
        e.preventDefault();
        store.setWelcomeScreen(!store.isWelcomeScreen);
        return;
      }

      if (isCtrl && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        store.redo();
        return;
      }

      // Duplicate layer (Ctrl+J)
      if (isCtrl && (e.key === 'j' || e.key === 'J')) {
        e.preventDefault();
        if (store.activeLayerId) {
          store.duplicateLayer(store.activeLayerId);
        }
        return;
      }

      // Deselect (Ctrl+D)
      if (isCtrl && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        store.selectionMask.clear();
        return;
      }

      // Toggle Rulers (Ctrl+R) - prevent native browser page reload!
      if (isCtrl && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        store.toggleRuler();
        return;
      }

      // Toggle Panels (F7)
      if (e.key === 'F7') {
        e.preventDefault();
        store.toggleSidebar();
        return;
      }

      // Zoom In / Out / Reset
      if (isCtrl && (e.key === '=' || e.key === '+')) {
        e.preventDefault();
        store.setZoom(store.zoom * 1.2);
        return;
      }
      if (isCtrl && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        store.setZoom(store.zoom / 1.2);
        return;
      }
      if (isCtrl && e.key === '0') {
        e.preventDefault();
        store.setZoom(1.0);
        store.setPan({ x: 0, y: 0 });
        return;
      }

      // Tool Hotkeys
      switch (e.key.toLowerCase()) {
        case 'v':
          store.setActiveTool('move');
          break;
        case 'm':
          store.setActiveTool('marquee-rect');
          break;
        case 'l':
          store.setActiveTool('lasso');
          break;
        case 'c':
          store.setActiveTool('crop');
          break;
        case 'i':
          store.setActiveTool('eyedropper');
          break;
        case 'b':
          store.setActiveTool('brush');
          break;
        case 's':
          store.setActiveTool('clone-stamp');
          break;
        case 'e':
          store.setActiveTool('eraser');
          break;
        case 'g':
          store.setActiveTool('paint-bucket');
          break;
        case 't':
          store.setActiveTool('text');
          break;
        case 'u':
          store.setActiveTool('shape-rect');
          break;
        case 'h':
          store.setActiveTool('hand');
          break;
        case 'z':
          store.setActiveTool('zoom');
          break;
        case 'x':
          store.swapColors();
          break;
        case 'd':
          store.resetColors();
          break;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);
}
