import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { notify, notifyTrimResult } from '../common/ToastContainer';
import { runWithProgress } from '../../store/useProgressStore';
import { Search, Command, ArrowRight } from 'lucide-react';
import { Convolution } from '../../core/filters/Convolution';
import { Adjustments } from '../../core/filters/Adjustments';

interface PaletteCommand {
  id: string;
  title: string;
  category: 'Tools' | 'File' | 'Edit' | 'Image & Filters' | 'Layers' | 'Select' | 'View' | 'Settings';
  shortcut?: string;
  action: () => void;
}

export const CommandPalette: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const store = useEditorStore();

  const commands: PaletteCommand[] = useMemo(() => [
    // Tools
    { id: 'tool-brush', title: 'Brush Tool', category: 'Tools', shortcut: 'B', action: () => store.setActiveTool('brush') },
    { id: 'tool-eraser', title: 'Eraser Tool', category: 'Tools', shortcut: 'E', action: () => store.setActiveTool('eraser') },
    { id: 'tool-rect', title: 'Rectangular Marquee', category: 'Tools', shortcut: 'M', action: () => store.setActiveTool('marquee-rect') },
    { id: 'tool-ellipse', title: 'Elliptical Marquee', category: 'Tools', shortcut: 'M', action: () => store.setActiveTool('marquee-ellipse') },
    { id: 'tool-lasso', title: 'Lasso Selection', category: 'Tools', shortcut: 'L', action: () => store.setActiveTool('lasso') },
    { id: 'tool-wand', title: 'Magic Wand Tool', category: 'Tools', shortcut: 'W', action: () => store.setActiveTool('magic-wand') },
    { id: 'tool-crop', title: 'Crop Tool', category: 'Tools', shortcut: 'C', action: () => store.setActiveTool('crop') },
    { id: 'tool-eyedropper', title: 'Eyedropper Tool', category: 'Tools', shortcut: 'I', action: () => store.setActiveTool('eyedropper') },
    { id: 'tool-healing', title: 'Spot Healing Brush', category: 'Tools', shortcut: 'J', action: () => store.setActiveTool('healing') },
    { id: 'tool-clone', title: 'Clone Stamp Tool', category: 'Tools', shortcut: 'S', action: () => store.setActiveTool('clone-stamp') },
    { id: 'tool-gradient', title: 'Gradient Tool', category: 'Tools', shortcut: 'G', action: () => store.setActiveTool('gradient') },
    { id: 'tool-bucket', title: 'Paint Bucket Tool', category: 'Tools', shortcut: 'G', action: () => store.setActiveTool('paint-bucket') },
    { id: 'tool-dodge', title: 'Dodge Tool (Lighten)', category: 'Tools', shortcut: 'O', action: () => store.setActiveTool('dodge') },
    { id: 'tool-burn', title: 'Burn Tool (Darken)', category: 'Tools', shortcut: 'O', action: () => store.setActiveTool('burn') },
    { id: 'tool-sponge', title: 'Sponge Tool (Saturation)', category: 'Tools', shortcut: 'O', action: () => store.setActiveTool('sponge') },
    { id: 'tool-blur', title: 'Blur Tool', category: 'Tools', shortcut: 'R', action: () => store.setActiveTool('blur') },
    { id: 'tool-sharpen', title: 'Sharpen Tool', category: 'Tools', shortcut: 'R', action: () => store.setActiveTool('sharpen') },
    { id: 'tool-smudge', title: 'Smudge Tool', category: 'Tools', shortcut: 'R', action: () => store.setActiveTool('smudge') },
    { id: 'tool-pen', title: 'Pen Tool', category: 'Tools', shortcut: 'P', action: () => store.setActiveTool('pen') },
    { id: 'tool-text', title: 'Text Tool', category: 'Tools', shortcut: 'T', action: () => store.setActiveTool('text') },
    { id: 'tool-hand', title: 'Hand Tool', category: 'Tools', shortcut: 'H', action: () => store.setActiveTool('hand') },
    { id: 'tool-zoom', title: 'Zoom Tool', category: 'Tools', shortcut: 'Z', action: () => store.setActiveTool('zoom') },

    // File
    { id: 'file-new', title: 'New Project...', category: 'File', shortcut: 'Ctrl+N', action: () => store.openModal('new-doc') },
    { id: 'file-open-url', title: 'Open Image from URL...', category: 'File', action: () => store.openModal('open-url') },
    { id: 'file-stock-photos', title: 'Search Free Stock Photos...', category: 'File', action: () => store.openModal('stock-photos') },
    { id: 'file-elements', title: 'Stickers, Badges & Creator Graphics...', category: 'File', action: () => store.openModal('elements') },
    { id: 'file-canvas-size', title: 'Canvas Size...', category: 'File', action: () => store.openModal('canvas-size') },
    { id: 'file-social-resizer', title: 'Social Media Smart Resizer (Instagram, YouTube, X, TikTok, LinkedIn)...', category: 'File', action: () => store.openModal('social-resizer') },

    // Edit
    { id: 'edit-remove-bg', title: 'Remove Background (AI)', category: 'Edit', action: () => {
      void store.removeBackground().then((ok) => {
        if (ok) notify('Background removed', 'success');
        else notify('Could not remove background on active layer', 'warn');
      });
    } },
    { id: 'edit-undo', title: 'Undo', category: 'Edit', shortcut: 'Ctrl+Z', action: () => store.undo() },
    { id: 'edit-redo', title: 'Redo', category: 'Edit', shortcut: 'Ctrl+Y', action: () => store.redo() },
    { id: 'edit-free-transform', title: 'Free Transform', category: 'Edit', shortcut: 'Ctrl+T', action: () => store.startTransform() },
    { id: 'edit-perspective', title: 'Perspective / Distort', category: 'Edit', action: () => store.openModal('perspective') },
    { id: 'edit-transform-selection', title: 'Transform Selection', category: 'Edit', action: () => store.startTransformSelection() },
    { id: 'edit-clear-sel', title: 'Clear Selection Content', category: 'Edit', shortcut: 'Del', action: () => store.clearSelectionContent() },
    { id: 'edit-fill-fg', title: 'Fill with Foreground Color', category: 'Edit', shortcut: 'Alt+Backspace', action: () => store.fillSelectionContent(store.foregroundColor) },
    { id: 'edit-fill-bg', title: 'Fill with Background Color', category: 'Edit', shortcut: 'Ctrl+Backspace', action: () => store.fillSelectionContent(store.backgroundColor) },

    // Selection
    { id: 'sel-all', title: 'Select All', category: 'Select', shortcut: 'Ctrl+A', action: () => { store.selectionMask.selectAll(store.document.width, store.document.height); useEditorStore.setState({ selectionMask: store.selectionMask }); store.pushHistory('Select All'); } },
    { id: 'sel-desel', title: 'Deselect', category: 'Select', shortcut: 'Ctrl+D', action: () => store.deselect() },
    { id: 'sel-inv', title: 'Inverse Selection', category: 'Select', shortcut: 'Ctrl+Shift+I', action: () => { store.selectionMask.invert(store.document.width, store.document.height); useEditorStore.setState({ selectionMask: store.selectionMask }); store.pushHistory('Inverse Selection'); } },
    { id: 'sel-workpath', title: 'Make Work Path from Selection', category: 'Select', action: () => store.makeWorkPathFromSelection() },
    { id: 'sel-subject-ai', title: 'Select Subject (AI)', category: 'Select', action: () => {
      void store.selectSubject().then((ok) => {
        if (ok) notify('Subject selected', 'success');
        else notify('Could not clearly isolate subject', 'warn');
      });
    } },

    // Image & Filters
    { id: 'filter-gallery', title: 'Filter Gallery...', category: 'Image & Filters', shortcut: 'Alt+Ctrl+F', action: () => store.openModal('filter-gallery') },
    { id: 'filter-adjustments', title: 'Camera Raw & Adjustments (Exposure, Temp, Tint, Highlights, Shadows, Vibrance)...', category: 'Image & Filters', shortcut: 'Ctrl+U', action: () => store.openModal('adjustments') },
    { id: 'filter-levels', title: 'Levels...', category: 'Image & Filters', shortcut: 'Ctrl+L', action: () => store.openModal('levels') },
    { id: 'filter-curves', title: 'Curves...', category: 'Image & Filters', shortcut: 'Ctrl+M', action: () => store.openModal('curves') },
    { id: 'filter-looks', title: 'Looks Presets...', category: 'Image & Filters', action: () => store.openModal('looks') },
    { id: 'filter-invert', title: 'Invert Colors', category: 'Image & Filters', shortcut: 'Ctrl+I', action: () => {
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
            useEditorStore.getState().pushHistory('Invert Colors');
          }
        );
      }
    } },
    { id: 'filter-desaturate', title: 'Desaturate (Grayscale)', category: 'Image & Filters', shortcut: 'Ctrl+Shift+U', action: () => {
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
    { id: 'filter-gauss', title: 'Gaussian Blur', category: 'Image & Filters', action: () => {
      const l = store.layers.find((lyr) => lyr.id === store.activeLayerId);
      if (l && !l.locked) {
        void runWithProgress(
          { label: 'Applying Gaussian Blur', detail: 'Processing blur kernel…', percent: 30, completeDetail: 'Gaussian Blur applied' },
          async ({ report }) => {
            const d = l.ctx.getImageData(0, 0, l.width, l.height);
            Convolution.applyGaussianBlur(d);
            report(90, 'Updating canvas…');
            l.ctx.putImageData(d, 0, 0);
            useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
            useEditorStore.getState().pushHistory('Gaussian Blur');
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
    { id: 'select-color-range', title: 'Color Range Selection...', category: 'Select', action: () => store.openModal('color-range') },
    { id: 'select-quick-mask', title: 'Toggle Quick Mask Mode', category: 'Select', shortcut: 'Q', action: () => store.toggleQuickMask() },
    { id: 'layer-new', title: 'New Layer', category: 'Layers', shortcut: 'Shift+Ctrl+N', action: () => store.addLayer() },
    { id: 'layer-new-text', title: 'New Text / Typography Layer', category: 'Layers', action: () => store.openTextEditor() },
    { id: 'layer-new-element', title: 'New Sticker or Creator Badge Layer...', category: 'Layers', action: () => store.openModal('elements') },
    { id: 'layer-rasterize-type', title: 'Rasterize Type Layer', category: 'Layers', action: () => {
      const aid = store.activeLayerId;
      if (aid) store.rasterizeLayer(aid);
    } },
    { id: 'layer-dup', title: 'Duplicate Layer(s)', category: 'Layers', shortcut: 'Ctrl+J', action: () => {
      if (store.selectedLayerIds.length > 1) {
        store.duplicateSelectedLayers();
      } else {
        const aid = store.activeLayerId;
        if (aid) store.duplicateLayer(aid);
      }
    } },
    { id: 'layer-delete', title: 'Delete Layer(s)', category: 'Layers', shortcut: 'Del', action: () => {
      if (store.selectedLayerIds.length > 1) {
        store.deleteSelectedLayers();
      } else {
        const aid = store.activeLayerId;
        if (aid) store.deleteLayer(aid);
      }
    } },
    { id: 'layer-mask', title: 'Add Layer Mask', category: 'Layers', action: () => {
      const aid = store.activeLayerId;
      if (aid) store.addLayerMask(aid);
    } },
    { id: 'layer-clip', title: 'Toggle Clipping Mask', category: 'Layers', shortcut: 'Ctrl+Alt+G', action: () => {
      const aid = store.activeLayerId;
      if (aid) store.toggleClippingMask(aid);
    } },
    { id: 'layer-group', title: 'Group Selected Layers', category: 'Layers', shortcut: 'Ctrl+G', action: () => store.groupSelectedLayers() },
    { id: 'layer-styles', title: 'Layer Styles (fx)...', category: 'Layers', action: () => store.openModal('layer-styles') },
    { id: 'layer-viacopy', title: 'Layer Via Copy', category: 'Layers', shortcut: 'Ctrl+J', action: () => store.layerViaCopy() },
    { id: 'layer-viacut', title: 'Layer Via Cut', category: 'Layers', shortcut: 'Ctrl+Shift+J', action: () => store.layerViaCut() },

    // View
    { id: 'view-fit', title: 'Fit on Screen', category: 'View', shortcut: 'Ctrl+0', action: () => store.fitToScreen() },
    { id: 'view-100', title: 'Actual Pixels (100%)', category: 'View', shortcut: 'Ctrl+1', action: () => store.setZoom(1.0) },

    // Image & layer structure — kept here so every command is reachable on touch
    { id: 'image-size', title: 'Image Size...', category: 'Image & Filters', action: () => store.openModal('image-size') },
    { id: 'image-trim', title: 'Trim Transparent Borders', category: 'Image & Filters', action: () => notifyTrimResult(store.trimDocument('transparent')) },
    { id: 'layer-flatten', title: 'Flatten Image', category: 'Layers', action: () => store.flattenImage() },
    { id: 'layer-merge-visible', title: 'Merge Visible', category: 'Layers', action: () => store.mergeVisibleLayers() },
    { id: 'layer-merge-selected', title: 'Merge Selected Layers', category: 'Layers', shortcut: 'Ctrl+E', action: () => store.mergeSelectedLayers() },
    { id: 'layer-merge-down', title: 'Merge Down', category: 'Layers', shortcut: 'Ctrl+E', action: () => store.mergeDown(store.activeLayerId) },
    { id: 'layer-front', title: 'Bring to Front', category: 'Layers', action: () => store.bringToFront() },
    { id: 'layer-forward', title: 'Bring Forward', category: 'Layers', action: () => store.bringForward() },
    { id: 'layer-backward', title: 'Send Backward', category: 'Layers', action: () => store.sendBackward() },
    { id: 'layer-back', title: 'Send to Back', category: 'Layers', action: () => store.sendToBack() },
    { id: 'view-grid', title: 'Toggle Pixel Grid', category: 'View', action: () => store.toggleGrid() },
    { id: 'view-rulers', title: 'Toggle Rulers', category: 'View', shortcut: 'Ctrl+R', action: () => store.toggleRuler() },

    // Settings & credits
    { id: 'app-settings', title: 'Settings (autosave, performance, privacy)...', category: 'Settings', shortcut: 'Ctrl+,', action: () => store.openModal('settings') },
    { id: 'app-about', title: 'About PhotoEditooo', category: 'Settings', action: () => store.openModal('about') },
  ], [store]);

  const filteredCommands = useMemo(() => {
    if (!query.trim()) return commands;
    const q = query.toLowerCase().trim();
    return commands.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q) ||
        (c.shortcut && c.shortcut.toLowerCase().includes(q))
    );
  }, [commands, query]);

  // Open with Ctrl+K or F1, or from the mobile command button / More menu
  useEffect(() => {
    const openPalette = () => {
      setIsOpen(true);
      setQuery('');
      setSelectedIndex(0);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey && (e.key === 'k' || e.key === 'K')) || e.key === 'F1') {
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
      setSelectedIndex((idx) => (idx + 1) % Math.max(1, filteredCommands.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((idx) => (idx - 1 + filteredCommands.length) % Math.max(1, filteredCommands.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filteredCommands[selectedIndex]) {
        handleSelect(filteredCommands[selectedIndex]);
      }
    }
  };

  if (!isOpen) return null;

  return (
    <div
      onClick={() => setIsOpen(false)}
      className="fixed inset-0 z-[120] bg-black/60 backdrop-blur-xs flex items-start justify-center pt-4 sm:pt-24 px-3 sm:px-4 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-[580px] max-w-full max-h-[92dvh] bg-pea-panel border border-pea-border shadow-2xl rounded-sm overflow-hidden flex flex-col text-pea-text"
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
            placeholder="Type a command or tool... (e.g. Brush, Filter, Levels, Mask)"
            className="w-full bg-transparent text-sm text-pea-bright placeholder:text-pea-text/40 focus:outline-none"
          />
          <kbd className="text-ui-xs font-mono bg-pea-panel px-1.5 py-0.5 rounded border border-pea-border text-pea-text/60">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div ref={listRef} className="max-h-80 overflow-y-auto overscroll-contain divide-y divide-pea-border/20 py-1" style={{ maxHeight: 'min(20rem, calc(92dvh - 4.5rem))' }}>
          {filteredCommands.length === 0 ? (
            <div className="p-6 text-center text-xs text-pea-text/50">
              No matching commands found
            </div>
          ) : (
            filteredCommands.map((cmd, idx) => {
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
          <div className="flex items-center space-x-2">
            <span>↑↓ Navigate</span>
            <span>•</span>
            <span>↵ Select</span>
            <span>•</span>
            <span>ESC Close</span>
          </div>
          <div className="flex items-center space-x-1">
            <Command size={10} />
            <span>PhotoEditooo Studio</span>
          </div>
        </div>
      </div>
    </div>
  );
};
