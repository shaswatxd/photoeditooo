import React, { useState, useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { MenuDropdown, MenuItem } from './MenuDropdown';
import { Adjustments } from '../../core/filters/Adjustments';
import { Convolution } from '../../core/filters/Convolution';
import { Sparkles } from 'lucide-react';

interface MenuBarProps {
  onOpenFile?: () => void;
  onSaveFile?: (format: 'png' | 'jpeg' | 'webp' | 'psd' | 'json') => void;
}

export const MenuBar: React.FC<MenuBarProps> = ({ onOpenFile, onSaveFile }) => {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const store = useEditorStore();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const activeLayer = store.layers.find((l) => l.id === store.activeLayerId);

  const applyActiveLayerFilter = (name: string, filterFn: (imgData: ImageData) => void) => {
    if (!activeLayer || activeLayer.locked) return;
    const imgData = activeLayer.ctx.getImageData(0, 0, activeLayer.width, activeLayer.height);
    filterFn(imgData);
    activeLayer.ctx.putImageData(imgData, 0, 0);
    useEditorStore.setState({ layers: [...store.layers] });
    store.pushHistory(`Filter: ${name}`);
  };

  const fileItems: MenuItem[] = [
    {
      label: 'New Project...',
      shortcut: 'Alt+N',
      onClick: () => store.openModal('new-doc'),
    },
    {
      label: 'Open Image / PSD...',
      shortcut: 'Ctrl+O',
      onClick: () => {
        if (onOpenFile) onOpenFile();
        else fileInputRef.current?.click();
      },
    },
    { divider: true },
    {
      label: 'Quick Export as PNG',
      onClick: () => onSaveFile?.('png'),
    },
    {
      label: 'Save as JPEG',
      onClick: () => onSaveFile?.('jpeg'),
    },
    {
      label: 'Save as WEBP',
      onClick: () => onSaveFile?.('webp'),
    },
    {
      label: 'Save as PSD',
      onClick: () => onSaveFile?.('psd'),
    },
    { divider: true },
    {
      label: 'Save Project (.photoeditooo)',
      shortcut: 'Ctrl+S',
      onClick: () => onSaveFile?.('json'),
    },
  ];

  const editItems: MenuItem[] = [
    {
      label: 'Undo',
      shortcut: 'Ctrl+Z',
      disabled: !store.history.canUndo(),
      onClick: () => store.undo(),
    },
    {
      label: 'Redo',
      shortcut: 'Ctrl+Y',
      disabled: !store.history.canRedo(),
      onClick: () => store.redo(),
    },
    { divider: true },
    {
      label: 'Deselect',
      shortcut: 'Ctrl+D',
      onClick: () => store.selectionMask.clear(),
    },
    {
      label: 'Clear Layer',
      onClick: () => {
        if (activeLayer && !activeLayer.locked) {
          activeLayer.clear();
          useEditorStore.setState({ layers: [...store.layers] });
          store.pushHistory('Clear Layer');
        }
      },
    },
    {
      label: 'Fill with Foreground Color',
      shortcut: 'Alt+Backspace',
      onClick: () => {
        if (activeLayer && !activeLayer.locked) {
          activeLayer.ctx.fillStyle = store.foregroundColor;
          activeLayer.ctx.fillRect(0, 0, activeLayer.width, activeLayer.height);
          useEditorStore.setState({ layers: [...store.layers] });
          store.pushHistory('Fill Foreground');
        }
      },
    },
  ];

  const imageItems: MenuItem[] = [
    {
      label: 'Brightness / Contrast & Hue...',
      onClick: () => store.openModal('adjustments'),
    },
    {
      label: 'Canvas Size...',
      onClick: () => store.openModal('canvas-size'),
    },
    { divider: true },
    {
      label: 'Invert Colors',
      shortcut: 'Ctrl+I',
      onClick: () => applyActiveLayerFilter('Invert', (d) => Adjustments.applyInvert(d)),
    },
    {
      label: 'Desaturate / Grayscale',
      shortcut: 'Ctrl+Shift+U',
      onClick: () => applyActiveLayerFilter('Grayscale', (d) => Adjustments.applyGrayscale(d)),
    },
  ];

  const layerItems: MenuItem[] = [
    {
      label: 'New Layer',
      shortcut: 'Shift+Ctrl+N',
      onClick: () => store.addLayer(),
    },
    {
      label: 'Duplicate Layer',
      shortcut: 'Ctrl+J',
      disabled: !activeLayer,
      onClick: () => activeLayer && store.duplicateLayer(activeLayer.id),
    },
    {
      label: 'Delete Layer',
      shortcut: 'Delete',
      disabled: store.layers.length <= 1,
      onClick: () => activeLayer && store.deleteLayer(activeLayer.id),
    },
    { divider: true },
    {
      label: 'Merge Down',
      shortcut: 'Ctrl+E',
      disabled: store.layers.findIndex((l) => l.id === store.activeLayerId) <= 0,
      onClick: () => activeLayer && store.mergeDown(activeLayer.id),
    },
    {
      label: activeLayer?.locked ? 'Unlock Layer' : 'Lock Layer',
      disabled: !activeLayer,
      onClick: () => activeLayer && store.setLayerLocked(activeLayer.id, !activeLayer.locked),
    },
  ];

  const filterItems: MenuItem[] = [
    {
      label: 'Gaussian Blur',
      onClick: () => applyActiveLayerFilter('Gaussian Blur', (d) => Convolution.applyGaussianBlur(d)),
    },
    {
      label: 'Sharpen',
      onClick: () => applyActiveLayerFilter('Sharpen', (d) => Convolution.applySharpen(d)),
    },
    {
      label: 'Find Edges / Edge Detect',
      onClick: () => applyActiveLayerFilter('Edge Detect', (d) => Convolution.applyEdgeDetect(d)),
    },
    {
      label: 'Emboss',
      onClick: () => applyActiveLayerFilter('Emboss', (d) => Convolution.applyEmboss(d)),
    },
  ];

  const viewItems: MenuItem[] = [
    {
      label: 'Zoom In',
      shortcut: 'Ctrl +',
      onClick: () => store.setZoom(store.zoom * 1.25),
    },
    {
      label: 'Zoom Out',
      shortcut: 'Ctrl -',
      onClick: () => store.setZoom(store.zoom / 1.25),
    },
    {
      label: 'Actual Pixels (100%)',
      shortcut: 'Ctrl 1',
      onClick: () => {
        store.setZoom(1.0);
        store.setPan({ x: 0, y: 0 });
      },
    },
    { divider: true },
    {
      label: store.rulerVisible ? 'Hide Rulers' : 'Show Rulers',
      shortcut: 'Ctrl R',
      onClick: () => store.toggleRuler(),
    },
    {
      label: store.gridVisible ? 'Hide Grid' : 'Show Grid',
      onClick: () => store.toggleGrid(),
    },
  ];

  const menus = [
    { title: 'File', items: fileItems },
    { title: 'Edit', items: editItems },
    { title: 'Image', items: imageItems },
    { title: 'Layer', items: layerItems },
    { title: 'Filter', items: filterItems },
    { title: 'View', items: viewItems },
  ];

  return (
    <div className="h-8 bg-pea-darkest border-b border-pea-border flex items-center px-2 select-none relative z-40 shadow-xs">
      {/* photoeditooo modern brand badge */}
      <div className="flex items-center space-x-2 mr-3 pr-3 border-r border-pea-border/80">
        <div className="w-5 h-5 rounded-md bg-gradient-to-tr from-indigo-500 via-purple-500 to-pink-500 flex items-center justify-center shadow-brand text-white">
          <Sparkles size={11} className="animate-pulse" />
        </div>
        <div className="flex items-center space-x-1">
          <span className="font-bold text-pea-bright text-xs tracking-tight">photo</span>
          <span className="font-extrabold bg-gradient-to-r from-indigo-400 via-purple-300 to-pink-400 bg-clip-text text-transparent text-xs tracking-tight">
            editooo
          </span>
        </div>
        <span className="text-[9px] font-semibold uppercase tracking-wider px-1.5 py-0.2 bg-indigo-500/15 border border-indigo-500/30 text-indigo-400 rounded-sm">
          Studio
        </span>
      </div>

      {menus.map((menu) => (
        <MenuDropdown
          key={menu.title}
          title={menu.title}
          items={menu.items}
          isOpen={activeMenu === menu.title}
          onToggle={() => setActiveMenu(activeMenu === menu.title ? null : menu.title)}
          onClose={() => setActiveMenu(null)}
        />
      ))}
    </div>
  );
};
