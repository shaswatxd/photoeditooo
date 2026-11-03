import { useEffect } from 'vitest';
// In browser runtime, React.useEffect will be used
import React from 'react';
import { useEditorStore } from '../store/useEditorStore';

export function useKeyboardShortcuts() {
  const store = useEditorStore();

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore if user is typing in an input or textarea
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }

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
  }, [store]);
}
