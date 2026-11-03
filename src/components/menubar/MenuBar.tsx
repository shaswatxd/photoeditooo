import React, { useState, useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { MenuDropdown, MenuItem } from './MenuDropdown';
import { Adjustments } from '../../core/filters/Adjustments';
import { Convolution } from '../../core/filters/Convolution';
import { Layers } from 'lucide-react';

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
      label: 'Open...',
      shortcut: 'Ctrl+O',
      onClick: () => {
        if (onOpenFile) onOpenFile();
        else fileInputRef.current?.click();
      },
    },
    { divider: true },
    {
      label: 'Export as PNG',
      onClick: () => onSaveFile?.('png'),
    },
    {
      label: 'Export as JPEG',
      onClick: () => onSaveFile?.('jpeg'),
    },
    {
      label: 'Export as WEBP',
      onClick: () => onSaveFile?.('webp'),
    },
    {
      label: 'Export as PSD',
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
      label: 'Fill with Foreground',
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
      label: 'Adjustments...',
      onClick: () => store.openModal('adjustments'),
    },
    {
      label: 'Canvas Size...',
      onClick: () => store.openModal('canvas-size'),
    },
    { divider: true },
    {
      label: 'Invert',
      shortcut: 'Ctrl+I',
      onClick: () => applyActiveLayerFilter('Invert', (d) => Adjustments.applyInvert(d)),
    },
    {
      label: 'Desaturate',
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
      label: 'Find Edges',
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
      label: 'Fit to 100%',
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
    <div className="h-7 bg-pea-darkest border-b border-pea-border flex items-center px-2 select-none relative z-40 overflow-x-auto">
      {/* Clean, minimalist brand mark */}
      <div className="flex items-center space-x-1.5 mr-3 pr-3 border-r border-pea-border shrink-0">
        <div className="w-4 h-4 rounded-xs bg-pea-accent flex items-center justify-center text-white">
          <div className="w-1.5 h-1.5 rounded-full bg-white" />
        </div>
        <span className="font-semibold text-pea-bright text-xs tracking-tight">photoeditooo</span>
      </div>

      <div className="flex items-center space-x-0.5">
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

      {/* Mobile Right Sidebar Toggle Button */}
      <div className="ml-auto flex items-center md:hidden pl-2">
        <button
          onClick={store.toggleSidebar}
          title="Toggle Layers & Panels"
          className="flex items-center space-x-1 px-2 py-0.5 bg-pea-darker hover:bg-pea-hover text-pea-bright border border-pea-border rounded-xs text-[11px] cursor-pointer"
        >
          <Layers size={12} />
          <span>Panels</span>
        </button>
      </div>
    </div>
  );
};
