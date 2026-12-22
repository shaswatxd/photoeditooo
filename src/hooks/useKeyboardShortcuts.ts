import { useEffect, useRef } from 'react';
import { useEditorStore } from '../store/useEditorStore';
import { Adjustments } from '../core/filters/Adjustments';
import { notify } from '../components/common/ToastContainer';
import { fitView, zoomViewBy, zoomViewTo } from '../components/viewport/viewAnimation';
import { isDialogOpen, isTypingTarget } from '../utils/keyboardTargets';

export interface FileCommands {
  save: () => void;
  open: () => void;
}

/** In-place pixel edit of the active layer, as one history step. */
function filterActiveLayer(label: string, apply: (data: ImageData) => void): void {
  const store = useEditorStore.getState();
  const layer = store.layers.find((l) => l.id === store.activeLayerId);
  if (!layer || layer.locked) return;
  const data = layer.ctx.getImageData(0, 0, layer.width, layer.height);
  apply(data);
  layer.ctx.putImageData(data, 0, 0);
  useEditorStore.setState({ layers: [...store.layers] });
  useEditorStore.getState().pushHistory(`Filter: ${label}`);
}

export function useKeyboardShortcuts(fileCommands: FileCommands) {
  // The listener is bound once; the ref keeps it calling the latest handlers.
  const commands = useRef(fileCommands);
  commands.current = fileCommands;

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Ignore keys typed into a field, a dropdown or editable text.
      if (isTypingTarget(e.target)) return;

      const store = useEditorStore.getState();
      const isCtrl = e.ctrlKey || e.metaKey;

      // An open dialog owns the keyboard. Editor shortcuts used to keep running
      // behind it: Escape cleared the selection Select and Mask was refining,
      // Ctrl+Z undid steps the dialog was previewing on top of.
      // Some dialogs (session recovery, discard confirmation, the mobile panels
      // drawer) live outside store.modalOpen, so also respect any modal in the DOM.
      // Without this, Ctrl+N opened New project on top of the recovery prompt.
      if (isDialogOpen(store.modalOpen)) return;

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

      const key = e.key.toLowerCase();

      // Open (Ctrl+O)
      if (isCtrl && key === 'o') {
        e.preventDefault();
        commands.current.open();
        return;
      }

      // Save Project (Ctrl+S) & Export As (Ctrl+Shift+S). Always swallow the
      // browser's "save page" dialog.
      if (isCtrl && key === 's') {
        e.preventDefault();
        if (!store.hasDocument) return;
        if (e.shiftKey) store.openModal('export-as');
        else commands.current.save();
        return;
      }

      // Select All (Ctrl+A)
      if (isCtrl && key === 'a') {
        e.preventDefault();
        if (store.hasDocument) {
          store.selectionMask.selectAll(store.document.width, store.document.height);
          useEditorStore.setState({ selectionMask: store.selectionMask });
          store.pushHistory('Select all');
        }
        return;
      }

      // New Layer (Shift+Ctrl+N), checked before New Project
      if (isCtrl && e.shiftKey && key === 'n') {
        e.preventDefault();
        if (store.hasDocument) store.addLayer();
        return;
      }

      // Adjustments (Ctrl+U) & Desaturate (Ctrl+Shift+U)
      if (isCtrl && key === 'u') {
        e.preventDefault();
        if (!store.hasDocument) return;
        if (e.shiftKey) filterActiveLayer('Grayscale', (d) => Adjustments.applyGrayscale(d));
        else store.openModal('adjustments');
        return;
      }

      // Invert Colors (Ctrl+I)
      if (isCtrl && !e.shiftKey && !e.altKey && key === 'i') {
        e.preventDefault();
        filterActiveLayer('Invert', (d) => Adjustments.applyInvert(d));
        return;
      }

      // Select Subject (Alt+Shift+S)
      if (!isCtrl && e.altKey && e.shiftKey && e.code === 'KeyS') {
        e.preventDefault();
        if (store.hasDocument && !store.aiBusy) {
          void store.selectSubject().then((ok) => {
            if (ok) notify('Subject selected', 'success');
            else notify('No clear subject found to select', 'warn');
          });
        }
        return;
      }

      // Feather Selection (Shift+F6)
      if (e.shiftKey && e.key === 'F6') {
        e.preventDefault();
        if (!store.selectionMask.hasSelection()) return;
        store.openPromptModal({
          title: 'Feather Selection',
          label: 'Feather radius in pixels (1 - 50):',
          defaultValue: '5',
          confirmText: 'Feather',
          onConfirm: (val) => {
            const px = Math.max(1, Math.min(50, parseInt(val, 10) || 5));
            store.selectionMask.feather(px, store.document.width, store.document.height);
            useEditorStore.setState({ selectionMask: store.selectionMask, isDirty: true });
            store.pushHistory(`Feather selection (${px}px)`);
          },
        });
        return;
      }

      // Actual Pixels (Ctrl+1)
      if (isCtrl && e.key === '1') {
        e.preventDefault();
        zoomViewTo(1);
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
      if (isCtrl && !e.shiftKey && (e.key === 'g' || e.key === 'G')) {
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
          store.pushHistory('Inverse selection');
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
        const layer = store.layers.find((l) => l.id === store.activeLayerId);
        if (store.hasDocument && layer && !layer.locked) {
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
      if (isCtrl && !e.shiftKey && !e.altKey && (e.key === 'r' || e.key === 'R')) {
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
        zoomViewBy(1.25);
        return;
      }
      if (isCtrl && (e.key === '-' || e.key === '_')) {
        e.preventDefault();
        zoomViewBy(1 / 1.25);
        return;
      }
      if (isCtrl && e.key === '0') {
        e.preventDefault();
        fitView();
        return;
      }

      // Free Transform (Ctrl+T)
      if (isCtrl && !e.shiftKey && !e.altKey && (e.key === 't' || e.key === 'T')) {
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

      // Unhandled Ctrl/Alt combinations (Ctrl+C, Ctrl+V, ...) are not tool keys.
      if (isCtrl || e.altKey) return;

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
        case 'y':
          store.setActiveTool('history-brush');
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
