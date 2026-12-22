import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { notify, notifyTrimResult } from '../common/ToastContainer';
import { runWithProgress } from '../../store/useProgressStore';
import { Search, Command, ArrowRight, Sparkles } from 'lucide-react';
import { parseAsk } from '../../core/ask/parseAsk';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import { runAsk } from './runAsk';
import { Convolution } from '../../core/filters/Convolution';
import { Adjustments } from '../../core/filters/Adjustments';
import { autoEnhance } from '../../core/filters/autoEnhance';
import { limitToSelection } from '../../core/filters/limitToSelection';
import { fitView, zoomViewTo } from '../viewport/viewAnimation';
import { IOS_INSTALL_HINT, usePwaInstall } from '../../hooks/usePwaInstall';

interface PaletteCommand {
  id: string;
  title: string;
  category: 'Tools' | 'File' | 'Edit' | 'Image & Filters' | 'Layers' | 'Select' | 'View' | 'Settings';
  shortcut?: string;
  action: () => void;
}

/**
 * Older or technical names for commands whose titles were reworded, so a search
 * for the familiar term still finds them. Lowercase.
 */
const SEARCH_ALIASES: Record<string, string> = {
  'tool-rect': 'marquee rectangular',
  'tool-ellipse': 'marquee elliptical',
  'tool-text': 'text typography',
  'edit-clear-sel': 'clear selection content',
  'sel-workpath': 'make work path',
  'filter-adjustments': 'camera raw',
  'filter-desaturate': 'grayscale greyscale',
  'layer-rasterize-type': 'rasterize type',
  'layer-styles': 'fx blending options stroke',
  'layer-viacopy': 'layer via copy',
  'layer-viacut': 'layer via cut',
  'image-trim': 'trim borders',
};

export const CommandPalette: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const store = useEditorStore();
  // Phones and tablets have no arrow keys or Esc to point at.
  const isTouch = useMemo(() => isMobileOrTouchDevice(), []);
  const { canInstall, showIosHint, promptInstall } = usePwaInstall();

  const commands: PaletteCommand[] = useMemo(() => [
    // Tools
    { id: 'tool-brush', title: 'Brush tool', category: 'Tools', shortcut: 'B', action: () => store.setActiveTool('brush') },
    { id: 'tool-eraser', title: 'Eraser tool', category: 'Tools', shortcut: 'E', action: () => store.setActiveTool('eraser') },
    { id: 'tool-rect', title: 'Rectangle select tool', category: 'Tools', shortcut: 'M', action: () => store.setActiveTool('marquee-rect') },
    { id: 'tool-ellipse', title: 'Ellipse select tool', category: 'Tools', shortcut: 'M', action: () => store.setActiveTool('marquee-ellipse') },
    { id: 'tool-lasso', title: 'Lasso tool', category: 'Tools', shortcut: 'L', action: () => store.setActiveTool('lasso') },
    { id: 'tool-object-select', title: 'Object select tool (AI click to select)', category: 'Tools', action: () => store.setActiveTool('object-select') },
    { id: 'tool-wand', title: 'Magic wand tool', category: 'Tools', shortcut: 'W', action: () => store.setActiveTool('magic-wand') },
    { id: 'tool-crop', title: 'Crop tool', category: 'Tools', shortcut: 'C', action: () => store.setActiveTool('crop') },
    { id: 'tool-eyedropper', title: 'Eyedropper tool', category: 'Tools', shortcut: 'I', action: () => store.setActiveTool('eyedropper') },
    { id: 'tool-healing', title: 'Spot healing tool', category: 'Tools', shortcut: 'J', action: () => store.setActiveTool('healing') },
    { id: 'tool-history-brush', title: 'History brush (paint an earlier version back)', category: 'Tools', shortcut: 'Y', action: () => store.setActiveTool('history-brush') },
    { id: 'tool-clone', title: 'Clone stamp tool', category: 'Tools', shortcut: 'S', action: () => store.setActiveTool('clone-stamp') },
    { id: 'tool-gradient', title: 'Gradient tool', category: 'Tools', shortcut: 'G', action: () => store.setActiveTool('gradient') },
    { id: 'tool-bucket', title: 'Paint bucket tool', category: 'Tools', shortcut: 'G', action: () => store.setActiveTool('paint-bucket') },
    { id: 'tool-dodge', title: 'Dodge tool (lighten)', category: 'Tools', shortcut: 'O', action: () => store.setActiveTool('dodge') },
    { id: 'tool-burn', title: 'Burn tool (darken)', category: 'Tools', shortcut: 'O', action: () => store.setActiveTool('burn') },
    { id: 'tool-sponge', title: 'Sponge tool (color strength)', category: 'Tools', shortcut: 'O', action: () => store.setActiveTool('sponge') },
    { id: 'tool-blur', title: 'Blur tool', category: 'Tools', shortcut: 'R', action: () => store.setActiveTool('blur') },
    { id: 'tool-sharpen', title: 'Sharpen tool', category: 'Tools', shortcut: 'R', action: () => store.setActiveTool('sharpen') },
    { id: 'tool-smudge', title: 'Smudge tool', category: 'Tools', shortcut: 'R', action: () => store.setActiveTool('smudge') },
    { id: 'tool-pen', title: 'Pen tool', category: 'Tools', shortcut: 'P', action: () => store.setActiveTool('pen') },
    { id: 'tool-text', title: 'Type tool', category: 'Tools', shortcut: 'T', action: () => store.setActiveTool('text') },
    { id: 'tool-hand', title: 'Hand tool', category: 'Tools', shortcut: 'H', action: () => store.setActiveTool('hand') },
    { id: 'tool-zoom', title: 'Zoom tool', category: 'Tools', shortcut: 'Z', action: () => store.setActiveTool('zoom') },

    // File
    { id: 'file-new', title: 'New project…', category: 'File', shortcut: 'Ctrl+N', action: () => store.openModal('new-doc') },
    { id: 'file-open-url', title: 'Open image from URL…', category: 'File', action: () => store.openModal('open-url') },
    { id: 'file-stock-photos', title: 'Browse stock photos…', category: 'File', action: () => store.openModal('stock-photos') },
    { id: 'file-canvas-size', title: 'Canvas size…', category: 'File', action: () => store.openModal('canvas-size') },
    { id: 'file-social-resizer', title: 'Resize for social media (Instagram, YouTube, WhatsApp, X, Pinterest and more)…', category: 'File', action: () => store.openModal('social-resizer') },

    // Edit
    { id: 'edit-remove-bg', title: 'Remove background', category: 'Edit', action: () => {
      void store.removeBackground().then((ok) => {
        if (ok) notify('Background removed', 'success');
        else notify('No clear subject found to cut out', 'warn');
      });
    } },
    { id: 'edit-undo', title: 'Undo', category: 'Edit', shortcut: 'Ctrl+Z', action: () => store.undo() },
    { id: 'edit-redo', title: 'Redo', category: 'Edit', shortcut: 'Ctrl+Y', action: () => store.redo() },
    { id: 'edit-free-transform', title: 'Free transform', category: 'Edit', shortcut: 'Ctrl+T', action: () => store.startTransform() },
    { id: 'edit-perspective', title: 'Perspective and distort', category: 'Edit', action: () => store.startTransform('layer', 'perspective') },
    { id: 'edit-puppet-warp', title: 'Puppet warp (pin and bend)…', category: 'Edit', action: () => store.openModal('puppet-warp') },
    { id: 'edit-warp', title: 'Warp grid transform', category: 'Edit', action: () => store.startTransform('layer', 'warp') },
    { id: 'edit-transform-selection', title: 'Transform selection', category: 'Edit', action: () => store.startTransformSelection() },
    { id: 'edit-clear-sel', title: 'Delete selected pixels', category: 'Edit', shortcut: 'Del', action: () => store.clearSelectionContent() },
    { id: 'edit-fill-fg', title: 'Fill with foreground color', category: 'Edit', shortcut: 'Alt+Backspace', action: () => store.fillSelectionContent(store.foregroundColor) },
    { id: 'edit-fill-bg', title: 'Fill with background color', category: 'Edit', shortcut: 'Ctrl+Backspace', action: () => store.fillSelectionContent(store.backgroundColor) },

    // Selection
    { id: 'sel-all', title: 'Select all', category: 'Select', shortcut: 'Ctrl+A', action: () => { store.selectionMask.selectAll(store.document.width, store.document.height); useEditorStore.setState({ selectionMask: store.selectionMask }); store.pushHistory('Select all'); } },
    { id: 'sel-desel', title: 'Deselect', category: 'Select', shortcut: 'Ctrl+D', action: () => store.deselect() },
    { id: 'sel-inv', title: 'Invert selection', category: 'Select', shortcut: 'Ctrl+Shift+I', action: () => { store.selectionMask.invert(store.document.width, store.document.height); useEditorStore.setState({ selectionMask: store.selectionMask }); store.pushHistory('Inverse selection'); } },
    { id: 'sel-workpath', title: 'Turn selection into a path', category: 'Select', action: () => store.makeWorkPathFromSelection() },
    { id: 'sel-subject-ai', title: 'Select subject', category: 'Select', action: () => {
      void store.selectSubject().then((ok) => {
        if (ok) notify('Subject selected', 'success');
        else notify('No clear subject found to select', 'warn');
      });
    } },
    { id: 'sel-sky-ai', title: 'Select sky', category: 'Select', action: () => {
      void store.selectSky('new').then((r) => {
        if (r === 'selected') notify('Sky selected', 'success');
        else notify(r === 'unavailable' ? 'The AI model could not load on this device' : 'No sky found in this layer', 'warn');
      });
    } },
    { id: 'sel-people-ai', title: 'Select people', category: 'Select', action: () => {
      void store.selectPeople('new').then((r) => {
        if (r === 'selected') notify('People selected', 'success');
        else notify(r === 'unavailable' ? 'The AI model could not load on this device' : 'No people found in this layer', 'warn');
      });
    } },

    // Image & Filters
    { id: 'filter-raw-develop', title: 'Develop RAW (camera raw)…', category: 'Image & Filters', action: () => store.openModal('raw-develop') },
    { id: 'filter-portrait-retouch', title: 'Portrait retouch (smooth skin)…', category: 'Image & Filters', action: () => store.openModal('portrait-retouch') },
    { id: 'filter-depth-blur', title: 'Depth blur (blur by distance)…', category: 'Image & Filters', action: () => store.openModal('depth-blur') },
    { id: 'filter-gallery', title: 'Filter gallery…', category: 'Image & Filters', shortcut: 'Alt+Ctrl+F', action: () => store.openModal('filter-gallery') },
    { id: 'filter-adjustments', title: 'Adjustments (exposure, temperature, tint, highlights, shadows, vibrance)…', category: 'Image & Filters', shortcut: 'Ctrl+U', action: () => store.openModal('adjustments') },
    { id: 'filter-levels', title: 'Levels…', category: 'Image & Filters', shortcut: 'Ctrl+L', action: () => store.openModal('levels') },
    { id: 'filter-curves', title: 'Curves…', category: 'Image & Filters', shortcut: 'Ctrl+M', action: () => store.openModal('curves') },
    { id: 'filter-looks', title: 'Looks…', category: 'Image & Filters', action: () => store.openModal('looks') },
    { id: 'filter-auto-enhance', title: 'Auto enhance (fix light and color)', category: 'Image & Filters', action: () => {
      const l = store.layers.find((lyr) => lyr.id === store.activeLayerId);
      if (!l || l.locked) return;
      void runWithProgress(
        { label: 'Auto enhance', detail: 'Measuring light and color…', percent: 30, completeDetail: 'Photo enhanced' },
        async ({ report }) => {
          const d = l.ctx.getImageData(0, 0, l.width, l.height);
          const { selectionMask, document: doc } = useEditorStore.getState();
          const before = selectionMask.hasSelection() ? d.data.slice() : null;
          autoEnhance(d);
          if (before) limitToSelection(before, d.data, l, selectionMask.getMaskData(doc.width, doc.height), doc.width, doc.height);
          report(90, 'Updating canvas…');
          l.ctx.putImageData(d, 0, 0);
          useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
          useEditorStore.getState().pushHistory('Auto enhance');
        }
      );
    } },
    { id: 'filter-invert', title: 'Invert colors', category: 'Image & Filters', shortcut: 'Ctrl+I', action: () => {
      const l = store.layers.find((lyr) => lyr.id === store.activeLayerId);
      if (l && !l.locked) {
        void runWithProgress(
          { label: 'Inverting Colors', detail: 'Processing layer pixels…', percent: 35, completeDetail: 'Colors inverted' },
          async ({ report }) => {
            const d = l.ctx.getImageData(0, 0, l.width, l.height);
            Adjustments.applyInvert(d);
            report(90, 'Updating canvas…');
            l.ctx.putImageData(d, 0, 0);
            useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
            useEditorStore.getState().pushHistory('Invert colors');
          }
        );
      }
    } },
    { id: 'filter-desaturate', title: 'Black and white (desaturate)', category: 'Image & Filters', shortcut: 'Ctrl+Shift+U', action: () => {
      const l = store.layers.find((lyr) => lyr.id === store.activeLayerId);
      if (l && !l.locked) {
        void runWithProgress(
          { label: 'Desaturating Layer', detail: 'Converting to grayscale…', percent: 35, completeDetail: 'Layer desaturated' },
          async ({ report }) => {
            const d = l.ctx.getImageData(0, 0, l.width, l.height);
            Adjustments.applyGrayscale(d);
            report(90, 'Updating canvas…');
            l.ctx.putImageData(d, 0, 0);
            useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
            useEditorStore.getState().pushHistory('Desaturate');
          }
        );
      }
    } },
    { id: 'filter-gauss', title: 'Gaussian blur', category: 'Image & Filters', action: () => {
      const l = store.layers.find((lyr) => lyr.id === store.activeLayerId);
      if (l && !l.locked) {
        void runWithProgress(
          { label: 'Applying Gaussian blur', detail: 'Blurring…', percent: 30, completeDetail: 'Gaussian blur applied' },
          async ({ report }) => {
            const d = l.ctx.getImageData(0, 0, l.width, l.height);
            Convolution.applyGaussianBlur(d);
            report(90, 'Updating canvas…');
            l.ctx.putImageData(d, 0, 0);
            useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
            useEditorStore.getState().pushHistory('Gaussian blur');
          }
        );
      }
    } },
    { id: 'filter-sharpen', title: 'Sharpen', category: 'Image & Filters', action: () => {
      const l = store.layers.find((lyr) => lyr.id === store.activeLayerId);
      if (l && !l.locked) {
        void runWithProgress(
          { label: 'Applying Sharpen', detail: 'Enhancing edge contrast…', percent: 30, completeDetail: 'Sharpen applied' },
          async ({ report }) => {
            const d = l.ctx.getImageData(0, 0, l.width, l.height);
            Convolution.applySharpen(d);
            report(90, 'Updating canvas…');
            l.ctx.putImageData(d, 0, 0);
            useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
            useEditorStore.getState().pushHistory('Sharpen');
          }
        );
      }
    } },

    // Layers
    { id: 'select-color-range', title: 'Select by color…', category: 'Select', action: () => store.openModal('color-range') },
    { id: 'select-quick-mask', title: 'Quick mask on or off', category: 'Select', shortcut: 'Q', action: () => store.toggleQuickMask() },
    { id: 'layer-new', title: 'New layer', category: 'Layers', shortcut: 'Shift+Ctrl+N', action: () => store.addLayer() },
    { id: 'layer-new-text', title: 'New text layer', category: 'Layers', action: () => store.openTextEditor() },
    { id: 'layer-rasterize-type', title: 'Convert text to pixels', category: 'Layers', action: () => {
      const aid = store.activeLayerId;
      if (aid) store.rasterizeLayer(aid);
    } },
    { id: 'layer-dup', title: 'Duplicate layers', category: 'Layers', shortcut: 'Ctrl+J', action: () => {
      if (store.selectedLayerIds.length > 1) {
        store.duplicateSelectedLayers();
      } else {
        const aid = store.activeLayerId;
        if (aid) store.duplicateLayer(aid);
      }
    } },
    { id: 'layer-delete', title: 'Delete layers', category: 'Layers', shortcut: 'Del', action: () => {
      if (store.selectedLayerIds.length > 1) {
        store.deleteSelectedLayers();
      } else {
        const aid = store.activeLayerId;
        if (aid) store.deleteLayer(aid);
      }
    } },
    { id: 'layer-vector-mask', title: 'Vector mask from the active path', category: 'Layers', action: () => {
      const r = store.addVectorMaskFromPath();
      if (r !== 'added') notify(r === 'not-closed' ? 'Close the path first' : r === 'no-layer' ? 'Pick an unlocked layer first' : 'Draw a closed path with the Pen first', 'warn');
    } },
    { id: 'layer-mask', title: 'Add layer mask', category: 'Layers', action: () => {
      const aid = store.activeLayerId;
      if (aid) store.addLayerMask(aid);
    } },
    { id: 'layer-clip', title: 'Clipping mask on or off', category: 'Layers', shortcut: 'Ctrl+Alt+G', action: () => {
      const aid = store.activeLayerId;
      if (aid) store.toggleClippingMask(aid);
    } },
    { id: 'layer-group', title: 'Group selected layers', category: 'Layers', shortcut: 'Ctrl+G', action: () => store.groupSelectedLayers() },
    { id: 'layer-styles', title: 'Layer style (shadow, outline)…', category: 'Layers', action: () => store.openModal('layer-styles') },
    { id: 'layer-viacopy', title: 'New layer from copied selection', category: 'Layers', shortcut: 'Ctrl+J', action: () => store.layerViaCopy() },
    { id: 'layer-viacut', title: 'New layer from cut selection', category: 'Layers', shortcut: 'Ctrl+Shift+J', action: () => store.layerViaCut() },

    // View
    { id: 'view-fit', title: 'Fit on screen', category: 'View', shortcut: 'Ctrl+0', action: () => fitView() },
    { id: 'view-100', title: 'Actual size (100%)', category: 'View', shortcut: 'Ctrl+1', action: () => zoomViewTo(1) },

    // Image & layer structure — kept here so every command is reachable on touch
    { id: 'image-size', title: 'Image size…', category: 'Image & Filters', action: () => store.openModal('image-size') },
    { id: 'image-straighten', title: 'Straighten (fix a tilted horizon)…', category: 'Image & Filters', action: () => store.openModal('straighten') },
    { id: 'image-trim', title: 'Trim transparent edges', category: 'Image & Filters', action: () => notifyTrimResult(store.trimDocument('transparent')) },
    { id: 'layer-flatten', title: 'Flatten image', category: 'Layers', action: () => store.flattenImage() },
    { id: 'layer-merge-visible', title: 'Merge visible layers', category: 'Layers', action: () => store.mergeVisibleLayers() },
    { id: 'layer-merge-selected', title: 'Merge selected layers', category: 'Layers', shortcut: 'Ctrl+E', action: () => store.mergeSelectedLayers() },
    { id: 'layer-merge-down', title: 'Merge down', category: 'Layers', shortcut: 'Ctrl+E', action: () => store.mergeDown(store.activeLayerId) },
    { id: 'layer-front', title: 'Bring to front', category: 'Layers', action: () => store.bringToFront() },
    { id: 'layer-forward', title: 'Bring forward', category: 'Layers', action: () => store.bringForward() },
    { id: 'layer-backward', title: 'Send backward', category: 'Layers', action: () => store.sendBackward() },
    { id: 'layer-back', title: 'Send to back', category: 'Layers', action: () => store.sendToBack() },
    { id: 'view-grid', title: 'Pixel grid on or off', category: 'View', action: () => store.toggleGrid() },
    { id: 'view-rulers', title: 'Rulers on or off', category: 'View', shortcut: 'Ctrl+R', action: () => store.toggleRuler() },

    // Settings & credits
    { id: 'app-settings', title: 'Settings (autosave, performance, privacy)…', category: 'Settings', shortcut: 'Ctrl+,', action: () => store.openModal('settings') },
    { id: 'app-about', title: 'About PhotoEditooo', category: 'Settings', action: () => store.openModal('about') },
    ...(canInstall || showIosHint
      ? [{ id: 'app-install', title: 'Install PhotoEditooo as an app (works offline)', category: 'Settings' as const, action: () => (canInstall ? void promptInstall() : notify(IOS_INSTALL_HINT, 'info', 7000)) }]
      : []),
  ], [store, canInstall, showIosHint, promptInstall]);

  const filteredCommands = useMemo(() => {
    if (!query.trim()) return commands;
    const q = query.toLowerCase().trim();
    return commands.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        (SEARCH_ALIASES[c.id] ?? '').includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.shortcut && c.shortcut.toLowerCase().includes(q))
    );
  }, [commands, query]);

  // Plain sentences ("make it brighter and crop to square") become one "Ask" row on top.
  const askActions = useMemo(
    () => parseAsk(query, { width: store.document.width, height: store.document.height }),
    [query, store.document.width, store.document.height]
  );
  const askOffset = askActions.length > 0 ? 1 : 0;
  const itemCount = askOffset + filteredCommands.length;

  const runAskRow = () => {
    setIsOpen(false);
    void runAsk(askActions, (id) => {
      const cmd = commands.find((c) => c.id === id);
      if (!cmd) return false;
      cmd.action();
      return true;
    });
  };

  // Open with Ctrl/Cmd+K, or from the mobile command button / More menu (F1 is reserved for Keyboard Shortcuts)
  useEffect(() => {
    const openPalette = () => {
      setIsOpen(true);
      setQuery('');
      setSelectedIndex(0);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.shiftKey && !e.altKey && (e.key === 'k' || e.key === 'K')) {
        e.preventDefault();
        setIsOpen((prev) => !prev);
        setQuery('');
        setSelectedIndex(0);
      } else if (e.key === 'Escape' && isOpen) {
        setIsOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('photoeditooo:open-command-palette', openPalette);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('photoeditooo:open-command-palette', openPalette);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      setTimeout(() => inputRef.current?.focus(), 50);
      setSelectedIndex(0);
    }
  }, [isOpen]);

  const handleSelect = (cmd: PaletteCommand) => {
    cmd.action();
    setIsOpen(false);
  };

  const handleInputKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((idx) => (idx + 1) % Math.max(1, itemCount));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((idx) => (idx - 1 + itemCount) % Math.max(1, itemCount));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (askOffset && selectedIndex === 0) runAskRow();
      else if (filteredCommands[selectedIndex - askOffset]) handleSelect(filteredCommands[selectedIndex - askOffset]);
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={() => setIsOpen(false)}
      className="fixed inset-0 z-modal bg-black/60 backdrop-blur-xs flex items-start justify-center pt-4 sm:pt-24 px-3 sm:px-4 select-none animate-backdrop-enter"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(e) => e.stopPropagation()}
        className="w-[580px] max-w-full max-h-[92dvh] bg-pea-panel border border-pea-border shadow-2xl rounded-sm overflow-hidden flex flex-col text-pea-text animate-modal-enter"
      >
        {/* Search Input Box */}
        <div className="flex items-center px-3.5 py-2.5 bg-pea-darkest border-b border-pea-border">
          <Search size={16} className="text-pea-accent mr-2.5 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Find a command, or just ask: make it brighter, resize to 1080x1080…"
            className="w-full bg-transparent text-sm text-pea-bright placeholder:text-pea-text/40 focus:outline-hidden"
          />
          {isTouch ? (
            <button
              type="button"
              onClick={() => setIsOpen(false)}
              className="text-ui-xs bg-pea-panel px-2 py-1 rounded border border-pea-border text-pea-text cursor-pointer"
            >
              Close
            </button>
          ) : (
            <kbd className="text-ui-xs font-mono bg-pea-panel px-1.5 py-0.5 rounded border border-pea-border text-pea-text/60">
              ESC
            </kbd>
          )}
        </div>

        {/* Results List */}
        <div ref={listRef} className="max-h-80 overflow-y-auto overscroll-contain divide-y divide-pea-border/20 py-1" style={{ maxHeight: 'min(20rem, calc(92dvh - 4.5rem))' }}>
          {askOffset > 0 && (
            <div
              onClick={runAskRow}
              onMouseEnter={() => setSelectedIndex(0)}
              className={`flex items-center gap-2 px-3.5 py-2.5 cursor-pointer text-xs transition-colors ${
                selectedIndex === 0
                  ? 'bg-pea-accent/20 border-l-2 border-l-pea-accent text-pea-bright font-medium'
                  : 'hover:bg-pea-hover text-pea-text'
              }`}
            >
              <Sparkles size={13} className="text-pea-accent shrink-0" aria-hidden="true" />
              <span className="text-ui-xs uppercase font-bold text-pea-accent tracking-wider shrink-0">Do</span>
              <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                {askActions.map((a, i) => (
                  <React.Fragment key={i}>
                    {i > 0 && <ArrowRight size={10} className="text-pea-muted" aria-hidden="true" />}
                    <span>{a.label}</span>
                  </React.Fragment>
                ))}
              </span>
            </div>
          )}
          {filteredCommands.length === 0 && askOffset === 0 ? (
            <div className="p-6 text-center text-xs text-pea-text/50 space-y-1">
              <div>No matching commands found</div>
              <div className="text-pea-text/40">Try a sentence: "make it brighter", "remove background and crop to square"</div>
            </div>
          ) : (
            filteredCommands.map((cmd, i) => {
              const idx = i + askOffset;
              const isSelected = idx === selectedIndex;
              return (
                <div
                  key={cmd.id}
                  onClick={() => handleSelect(cmd)}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex items-center justify-between px-3.5 py-2 cursor-pointer text-xs transition-colors ${
                    isSelected
                      ? 'bg-pea-accent/20 border-l-2 border-l-pea-accent text-pea-bright font-medium'
                      : 'hover:bg-pea-hover text-pea-text'
                  }`}
                >
                  <div className="flex items-center space-x-2">
                    <span className="text-ui-xs uppercase font-bold text-pea-text/50 tracking-wider">
                      {cmd.category}
                    </span>
                    <ArrowRight size={10} className="text-pea-border" />
                    <span>{cmd.title}</span>
                  </div>

                  {cmd.shortcut && (
                    <kbd className="text-ui-xs font-mono bg-pea-darkest px-1.5 py-0.5 rounded border border-pea-border text-pea-text/70">
                      {cmd.shortcut}
                    </kbd>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Footer info */}
        <div className="h-7 px-3 bg-pea-darker border-t border-pea-border flex items-center justify-between text-ui-xs text-pea-text/50">
          <div className={`items-center space-x-2 ${isTouch ? 'hidden' : 'flex'}`}>
            <span>↑↓ Navigate</span>
            <span>•</span>
            <span>↵ Select</span>
            <span>•</span>
            <span>ESC Close</span>
          </div>
          <div className="flex items-center space-x-1">
            <Command size={10} />
            <span>PhotoEditooo</span>
          </div>
        </div>
      </div>
    </div>
  );
};
