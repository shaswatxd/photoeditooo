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

      // An open dialog owns the keyboard. Editor shortcuts used to keep running
      // behind it: Escape cleared the selection Select and Mask was refining,
      // Ctrl+Z undid steps the dialog was previewing on top of.
      if (store.modalOpen) return;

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

      // Settings (Ctrl+,) — same convention as most desktop editors
      if (isCtrl && e.key === ',') {
        e.preventDefault();
        store.openModal('settings');
        return;
      }

      // Export As (Alt+Shift+Ctrl+W)
      if (e.altKey && e.shiftKey && isCtrl && (e.key === 'w' || e.key === 'W')) {
        if (store.hasDocument) {
          e.preventDefault();
          store.openModal('export-as');
        }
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

      // Channel Selection (Ctrl+2 RGB, Ctrl+3 Red, Ctrl+4 Green, Ctrl+5 Blue)
      if (isCtrl && ['2', '3', '4', '5'].includes(e.key)) {
        e.preventDefault();
        if (e.key === '2') store.setActiveChannel('rgb');
        else if (e.key === '3') store.setActiveChannel('red');
        else if (e.key === '4') store.setActiveChannel('green');
        else if (e.key === '5') store.setActiveChannel('blue');
        return;
      }

      if (isCtrl && (e.key === 'y' || e.key === 'Y')) {
        e.preventDefault();
        store.redo();
        return;
      }

      // Group Layers (Ctrl+G) & Clipping Mask (Ctrl+Alt+G)
      if (isCtrl && (e.key === 'g' || e.key === 'G')) {
        e.preventDefault();
        if (e.altKey) {
          store.toggleClippingMask();
        } else {
          store.groupSelectedLayers();
        }
        return;
      }

      // Layer Via Copy (Ctrl+J) & Layer Via Cut (Ctrl+Shift+J)
      if (isCtrl && (e.key === 'j' || e.key === 'J')) {
        e.preventDefault();
        if (e.shiftKey) {
          store.layerViaCut();
        } else {
          store.layerViaCopy();
        }
        return;
      }

      // Image Size (Alt+Ctrl+I)
      if (isCtrl && e.altKey && (e.key === 'i' || e.key === 'I')) {
        e.preventDefault();
        if (store.hasDocument) {
          store.openModal('image-size');
        }
        return;
      }

      // Inverse Selection (Ctrl+Shift+I)
      if (isCtrl && e.shiftKey && (e.key === 'i' || e.key === 'I')) {
        e.preventDefault();
        if (store.hasDocument) {
          store.selectionMask.invert(store.document.width, store.document.height);
          useEditorStore.setState({ selectionMask: store.selectionMask });
          store.pushHistory('Inverse Selection');
        }
        return;
      }

      // Merge Visible (Shift+Ctrl+E) vs Merge Selected / Merge Down (Ctrl+E)
      if (isCtrl && (e.key === 'e' || e.key === 'E')) {
        e.preventDefault();
        if (e.shiftKey) {
          store.mergeVisibleLayers();
        } else if (store.selectedLayerIds.length > 1) {
          store.mergeSelectedLayers();
        } else if (store.activeLayerId) {
          store.mergeDown(store.activeLayerId);
        }
        return;
      }

      // Copy Merged (Ctrl+Shift+C)
      if (isCtrl && e.shiftKey && (e.key === 'c' || e.key === 'C')) {
        e.preventDefault();
        store.copyMerged();
        return;
      }

      // Paste in Place (Ctrl+Shift+V)
      if (isCtrl && e.shiftKey && (e.key === 'v' || e.key === 'V')) {
        e.preventDefault();
        store.pasteInPlace();
        return;
      }

      // Fill Dialog (Shift+F5)
      if (e.shiftKey && e.key === 'F5') {
        e.preventDefault();
        store.openModal('fill');
        return;
      }

      // Shortcuts Reference (F1)
      if (e.key === 'F1') {
        e.preventDefault();
        store.openModal('shortcuts');
        return;
      }

      // Layer Arrange (Ctrl+[ / Ctrl+] / Ctrl+Shift+[ / Ctrl+Shift+])
      if (isCtrl && e.key === '[') {
        e.preventDefault();
        if (e.shiftKey) {
          store.sendToBack();
        } else {
          store.sendBackward();
        }
        return;
      }
      if (isCtrl && e.key === ']') {
        e.preventDefault();
        if (e.shiftKey) {
          store.bringToFront();
        } else {
          store.bringForward();
        }
        return;
      }

      // Deselect (Ctrl+D)
      if (isCtrl && (e.key === 'd' || e.key === 'D')) {
        e.preventDefault();
        store.deselect();
        return;
      }

      // Levels Adjustment (Ctrl+L)
      if (isCtrl && (e.key === 'l' || e.key === 'L')) {
        e.preventDefault();
        if (store.hasDocument && store.activeLayerId) {
          store.openModal('levels');
        }
        return;
      }

      // Curves Adjustment (Ctrl+M)
      if (isCtrl && (e.key === 'm' || e.key === 'M')) {
        e.preventDefault();
        if (store.hasDocument && store.activeLayerId) {
          store.openModal('curves');
        }
        return;
      }

      // Color Balance & Grading (Ctrl+B)
      if (isCtrl && (e.key === 'b' || e.key === 'B')) {
        e.preventDefault();
        if (store.hasDocument && store.activeLayerId) {
          store.openModal('color-grading');
        }
        return;
      }

      // Liquify & Warp (Shift+Ctrl+X)
      if (isCtrl && e.shiftKey && (e.key === 'x' || e.key === 'X')) {
        e.preventDefault();
        if (store.hasDocument && store.activeLayerId) {
          store.openModal('liquify');
        }
        return;
      }

      // Brush Size '[' and ']'
      if (e.key === '[') {
        e.preventDefault();
        const cur = store.toolOptions.brushSize || 20;
        const next = Math.max(1, cur <= 10 ? cur - 1 : cur <= 30 ? cur - 2 : cur - 5);
        store.setToolOptions({ brushSize: next, eraserSize: next, healingSize: next });
        return;
      }
      if (e.key === ']') {
        e.preventDefault();
        const cur = store.toolOptions.brushSize || 20;
        const next = Math.min(500, cur < 10 ? cur + 1 : cur < 30 ? cur + 2 : cur + 5);
        store.setToolOptions({ brushSize: next, eraserSize: next, healingSize: next });
        return;
      }

      // Select and Mask (Alt+Ctrl+R)
      if (isCtrl && e.altKey && (e.key === 'r' || e.key === 'R')) {
        e.preventDefault();
        if (store.hasDocument) {
          store.openModal('select-and-mask');
        }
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

      // Toggle Before / After Split View (\ - backslash)
      if (e.key === '\\' && !isCtrl && !e.altKey && !e.metaKey) {
        if (store.hasDocument) {
          e.preventDefault();
          store.toggleBeforeAfter();
        }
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
        store.fitToScreen();
        return;
      }

      // Free Transform (Ctrl+T)
      if (isCtrl && (e.key === 't' || e.key === 'T')) {
        e.preventDefault();
        store.startTransform();
        return;
      }

      // Filter Gallery (Alt+Ctrl+F)
      if (isCtrl && e.altKey && (e.key === 'f' || e.key === 'F')) {
        e.preventDefault();
        store.openModal('filter-gallery');
        return;
      }

      // Commit / Cancel Transform
      if (e.key === 'Enter') {
        if (store.transformState.active) {
          e.preventDefault();
          store.commitTransform();
          return;
        }
      }

      if (e.key === 'Escape') {
        if (store.transformState.active) {
          e.preventDefault();
          store.cancelTransform();
          return;
        }
        if (store.selectionMask.hasSelection()) {
          e.preventDefault();
          store.deselect();
          return;
        }
      }

      // Fill Foreground (Alt+Backspace / Alt+Delete) & Fill Background (Ctrl+Backspace / Ctrl+Delete)
      if (e.altKey && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        store.fillSelectionContent(store.foregroundColor);
        return;
      }
      if (isCtrl && (e.key === 'Delete' || e.key === 'Backspace')) {
        e.preventDefault();
        store.fillSelectionContent(store.backgroundColor);
        return;
      }

      // Delete / Backspace (Delete Selected Layers when multi-selected without a pixel selection, else Clear)
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (!store.selectionMask.hasSelection() && store.selectedLayerIds.length > 1) {
          store.deleteSelectedLayers();
        } else {
          store.clearSelectionContent();
        }
        return;
      }

      // Tool Hotkeys
      switch (e.key.toLowerCase()) {
        case 'q':
          store.toggleQuickMask();
          break;
        case 'w':
          store.setActiveTool('magic-wand');
          break;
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
        case 'j':
          store.setActiveTool('healing');
          break;
        case 'b':
          store.setActiveTool('brush');
          break;
        case 'o':
          if (store.activeTool === 'dodge') {
            store.setActiveTool('burn');
          } else if (store.activeTool === 'burn') {
            store.setActiveTool('sponge');
          } else {
            store.setActiveTool('dodge');
          }
          break;
        case 's':
          store.setActiveTool('clone-stamp');
          break;
        case 'e':
          store.setActiveTool('eraser');
          break;
        case 'r':
          if (store.activeTool === 'blur') {
            store.setActiveTool('sharpen');
          } else if (store.activeTool === 'sharpen') {
            store.setActiveTool('smudge');
          } else {
            store.setActiveTool('blur');
          }
          break;
        case 'g':
          if (store.activeTool === 'gradient') {
            store.setActiveTool('paint-bucket');
          } else {
            store.setActiveTool('gradient');
          }
          break;
        case 't':
          store.setActiveTool('text');
          break;
        case 'p':
          store.setActiveTool('pen');
          break;
        case 'u':
          if (store.activeTool === 'shape-rect') {
            store.setActiveTool('shape-ellipse');
          } else if (store.activeTool === 'shape-ellipse') {
            store.setActiveTool('shape-line');
          } else if (store.activeTool === 'shape-line') {
            store.setActiveTool('shape-custom');
          } else {
            store.setActiveTool('shape-rect');
          }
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
