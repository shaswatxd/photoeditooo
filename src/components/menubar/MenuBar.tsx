import React, { useState, useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { MenuDropdown, MenuItem } from './MenuDropdown';
import { Adjustments } from '../../core/filters/Adjustments';
import { Convolution } from '../../core/filters/Convolution';
import { PhotoeditoooLogo } from '../brand/PhotoeditoooLogo';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import { Layers } from 'lucide-react';

interface MenuBarProps {
  onOpenFile?: () => void;
  onSaveFile?: (format: 'png' | 'jpeg' | 'webp' | 'psd' | 'json') => void;
}

export const MenuBar: React.FC<MenuBarProps> = ({ onOpenFile, onSaveFile }) => {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const menuBarRef = useRef<HTMLDivElement>(null);
  const store = useEditorStore();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const handleResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Close menus when clicking outside or pressing Escape
  useEffect(() => {
    if (activeMenu === null) return;

    const handleClickOutside = (e: MouseEvent) => {
      if (menuBarRef.current && !menuBarRef.current.contains(e.target as Node)) {
        setActiveMenu(null);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveMenu(null);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [activeMenu]);

  const activeLayer = store.layers.find((l) => l.id === store.activeLayerId);

  const applyActiveLayerFilter = (name: string, filterFn: (imgData: ImageData) => void) => {
    if (!activeLayer || activeLayer.locked) return;
    const imgData = activeLayer.ctx.getImageData(0, 0, activeLayer.width, activeLayer.height);
    filterFn(imgData);
    activeLayer.ctx.putImageData(imgData, 0, 0);
    useEditorStore.setState({ layers: [...store.layers] });
    store.pushHistory(`Filter: ${name}`);
  };

  const flipActiveLayer = (direction: 'horizontal' | 'vertical') => {
    if (!activeLayer || activeLayer.locked) return;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = activeLayer.width;
    tempCanvas.height = activeLayer.height;
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) return;
    tempCtx.drawImage(activeLayer.canvas, 0, 0);

    activeLayer.ctx.save();
    activeLayer.ctx.clearRect(0, 0, activeLayer.width, activeLayer.height);
    if (direction === 'horizontal') {
      activeLayer.ctx.translate(activeLayer.width, 0);
      activeLayer.ctx.scale(-1, 1);
    } else {
      activeLayer.ctx.translate(0, activeLayer.height);
      activeLayer.ctx.scale(1, -1);
    }
    activeLayer.ctx.drawImage(tempCanvas, 0, 0);
    activeLayer.ctx.restore();

    useEditorStore.setState({ layers: [...store.layers] });
    store.pushHistory(`Flip ${direction === 'horizontal' ? 'Horizontal' : 'Vertical'}`);
  };

  const rotateActiveLayer90 = () => {
    if (!activeLayer || activeLayer.locked) return;
    const origW = activeLayer.width;
    const origH = activeLayer.height;
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = origW;
    tempCanvas.height = origH;
    const tempCtx = tempCanvas.getContext('2d');
    if (!tempCtx) return;
    tempCtx.drawImage(activeLayer.canvas, 0, 0);

    activeLayer.canvas.width = origH;
    activeLayer.canvas.height = origW;
    activeLayer.width = origH;
    activeLayer.height = origW;

    activeLayer.ctx.save();
    activeLayer.ctx.translate(origH, 0);
    activeLayer.ctx.rotate(Math.PI / 2);
    activeLayer.ctx.drawImage(tempCanvas, 0, 0);
    activeLayer.ctx.restore();

    useEditorStore.setState({ layers: [...store.layers] });
    store.pushHistory('Rotate 90° CW');
  };

  // 1. File Menu
  const isMobile = isMobileOrTouchDevice();
  const fileItems: MenuItem[] = [
    {
      label: 'Home / Start Screen',
      shortcut: isMobile ? undefined : 'Alt+H',
      onClick: () => store.setWelcomeScreen(true),
    },
    { divider: true },
    {
      label: 'New Project...',
      shortcut: isMobile ? undefined : 'Ctrl+N',
      onClick: () => store.openModal('new-doc'),
    },
    {
      label: 'Open...',
      shortcut: isMobile ? undefined : 'Ctrl+O',
      onClick: () => {
        onOpenFile?.();
      },
    },
    {
      label: 'Sample Artwork Template',
      onClick: () => {
        store.loadSampleProject();
      },
    },
    {
      label: 'Close Document',
      shortcut: 'Ctrl+W',
      disabled: !store.hasDocument,
      onClick: () => {
        store.closeDocument();
      },
    },
    { divider: true },
    {
      label: 'Export as PNG',
      disabled: !store.hasDocument,
      onClick: () => onSaveFile?.('png'),
    },
    {
      label: 'Export as JPEG',
      disabled: !store.hasDocument,
      onClick: () => onSaveFile?.('jpeg'),
    },
    {
      label: 'Export as WEBP',
      disabled: !store.hasDocument,
      onClick: () => onSaveFile?.('webp'),
    },
    {
      label: 'Export as PSD',
      disabled: !store.hasDocument,
      onClick: () => onSaveFile?.('psd'),
    },
    { divider: true },
    {
      label: 'Save Project (.photoeditooo)',
      shortcut: 'Ctrl+S',
      disabled: !store.hasDocument,
      onClick: () => onSaveFile?.('json'),
    },
  ];

  const isLayerLocked = !activeLayer || activeLayer.locked;

  // 2. Edit Menu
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
      label: 'Free Transform',
      shortcut: 'Ctrl+T',
      disabled: isLayerLocked,
      onClick: () => store.startTransform(),
    },
    {
      label: 'Clear Selection Content',
      shortcut: 'Del',
      disabled: isLayerLocked,
      onClick: () => store.clearSelectionContent(),
    },
    {
      label: 'Deselect',
      shortcut: 'Ctrl+D',
      disabled: !store.selectionMask.hasSelection(),
      onClick: () => store.selectionMask.clear(),
    },
    {
      label: 'Clear Layer',
      disabled: isLayerLocked,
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
      disabled: isLayerLocked,
      onClick: () => {
        store.fillSelectionContent(store.foregroundColor);
      },
    },
    {
      label: 'Fill with Background',
      shortcut: 'Ctrl+Backspace',
      disabled: isLayerLocked,
      onClick: () => {
        store.fillSelectionContent(store.backgroundColor);
      },
    },
  ];

  // 3. Image Menu
  const imageItems: MenuItem[] = [
    {
      label: 'Adjustments...',
      disabled: isLayerLocked,
      onClick: () => store.openModal('adjustments'),
    },
    {
      label: 'Levels...',
      shortcut: 'Ctrl+L',
      disabled: isLayerLocked,
      onClick: () => store.openModal('levels'),
    },
    {
      label: 'Curves...',
      shortcut: 'Ctrl+M',
      disabled: isLayerLocked,
      onClick: () => store.openModal('curves'),
    },
    {
      label: 'Canvas Size...',
      onClick: () => store.openModal('canvas-size'),
    },
    { divider: true },
    {
      label: 'Invert Colors',
      shortcut: 'Ctrl+I',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Invert', (d) => Adjustments.applyInvert(d)),
    },
    {
      label: 'Desaturate (Grayscale)',
      shortcut: 'Ctrl+Shift+U',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Grayscale', (d) => Adjustments.applyGrayscale(d)),
    },
    {
      label: 'Sepia Tone',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Sepia', (d) => Adjustments.applySepia(d)),
    },
    {
      label: 'Auto Contrast',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Auto Contrast', (d) => Adjustments.applyAutoContrast(d)),
    },
    {
      label: 'Threshold (128)...',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Threshold', (d) => Adjustments.applyThreshold(d, 128)),
    },
    {
      label: 'Posterize (4 levels)...',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Posterize', (d) => Adjustments.applyPosterize(d, 4)),
    },
    { divider: true },
    {
      label: 'Flip Horizontal',
      disabled: isLayerLocked,
      onClick: () => flipActiveLayer('horizontal'),
    },
    {
      label: 'Flip Vertical',
      disabled: isLayerLocked,
      onClick: () => flipActiveLayer('vertical'),
    },
    {
      label: 'Rotate 90° CW',
      disabled: isLayerLocked,
      onClick: () => rotateActiveLayer90(),
    },
  ];

  // 4. Layer Menu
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
    { divider: true },
    {
      label: 'Layer Styles (Drop Shadow, Stroke)...',
      disabled: !activeLayer,
      onClick: () => store.openModal('layer-styles'),
    },
  ];

  // 5. Select Menu
  const selectItems: MenuItem[] = [
    {
      label: 'Select All',
      shortcut: 'Ctrl+A',
      onClick: () => store.selectionMask.selectAll(store.document.width, store.document.height),
    },
    {
      label: 'Deselect',
      shortcut: 'Ctrl+D',
      onClick: () => store.selectionMask.clear(),
    },
  ];

  // 6. Filter Menu
  const filterItems: MenuItem[] = [
    {
      label: 'Gaussian Blur',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Gaussian Blur', (d) => Convolution.applyGaussianBlur(d)),
    },
    {
      label: 'Sharpen',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Sharpen', (d) => Convolution.applySharpen(d)),
    },
    {
      label: 'High Pass',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('High Pass', (d) => Convolution.applyHighPass(d)),
    },
    {
      label: 'Find Edges',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Edge Detect', (d) => Convolution.applyEdgeDetect(d)),
    },
    {
      label: 'Emboss',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Emboss', (d) => Convolution.applyEmboss(d)),
    },
    {
      label: 'Add Noise',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Add Noise', (d) => Convolution.applyNoise(d, 25)),
    },
    {
      label: 'Pixelate (Mosaic 12px)',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Mosaic', (d) => Convolution.applyMosaic(d, 12)),
    },
    {
      label: 'Solarize',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Solarize', (d) => Adjustments.applySolarize(d, 128)),
    },
  ];

  // 7. View Menu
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
      label: 'Fit on Screen',
      shortcut: 'Ctrl 0',
      onClick: () => store.fitToScreen(),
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
    { divider: true },
    {
      label: store.snapToGuides ? '✓ Snap to Guides' : 'Snap to Guides',
      onClick: () => store.setSnapToGuides(!store.snapToGuides),
    },
    {
      label: 'Clear Guides',
      disabled: store.guides.length === 0,
      onClick: () => store.clearGuides(),
    },
  ];

  // 8. Window Menu
  const windowItems: MenuItem[] = [
    {
      label: 'Layers & Panels',
      shortcut: 'F7',
      onClick: () => store.toggleSidebar(),
    },
    {
      label: 'Reset Workspace',
      onClick: () => {
        store.setZoom(1.0);
        store.setPan({ x: 40, y: 30 });
      },
    },
  ];

  // 9. More Menu
  const moreItems: MenuItem[] = [
    {
      label: 'About photoeditooo',
      onClick: () => {
        store.openModal('about');
      },
    },
    {
      label: 'GitHub Repository',
      onClick: () => {
        window.open('https://github.com/shaswatxd/photoeditooo', '_blank', 'noopener,noreferrer');
      },
    },
    {
      label: 'Toggle Fullscreen',
      shortcut: 'F11',
      onClick: () => {
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      },
    },
  ];

  // On mobile screens (<768px), combine secondary menus into More so top bar never overflows or collides with Panels button
  const mobileMoreItems: MenuItem[] = [
    // 1. Image Actions (for < 520px screens where Image is collapsed)
    ...(viewportWidth < 520
      ? [
          { label: 'Brightness / Contrast...', onClick: () => store.openModal('adjustments') },
          { label: 'Levels...', onClick: () => store.openModal('levels') },
          { label: 'Curves...', onClick: () => store.openModal('curves') },
          { label: 'Canvas Size...', onClick: () => store.openModal('canvas-size') },
          { divider: true },
        ]
      : []),

    // 2. Layer Actions (for < 520px screens where Layer is collapsed)
    ...(viewportWidth < 520
      ? [
          { label: 'New Layer', shortcut: 'Ctrl+Shift+N', onClick: () => store.addLayer() },
          { label: 'Duplicate Layer', shortcut: 'Ctrl+J', onClick: () => store.duplicateLayer(store.activeLayerId) },
          { label: 'Delete Layer', onClick: () => store.deleteLayer(store.activeLayerId) },
          { label: 'Merge Down', shortcut: 'Ctrl+E', onClick: () => store.mergeDown(store.activeLayerId) },
          { label: 'Layer Styles...', onClick: () => store.openModal('layer-styles') },
          { divider: true },
        ]
      : []),

    // 3. Selection
    { label: 'Select All', shortcut: 'Ctrl+A', onClick: () => selectItems[0]?.onClick?.() },
    { label: 'Deselect', shortcut: 'Ctrl+D', onClick: () => selectItems[1]?.onClick?.() },
    { label: 'Inverse Selection', shortcut: 'Ctrl+Shift+I', onClick: () => selectItems[2]?.onClick?.() },
    { divider: true },

    // 4. View & Navigation
    { label: 'Zoom In', shortcut: 'Ctrl +', onClick: () => store.setZoom(store.zoom * 1.25) },
    { label: 'Zoom Out', shortcut: 'Ctrl -', onClick: () => store.setZoom(store.zoom / 1.25) },
    { label: 'Fit on Screen', shortcut: 'Ctrl 0', onClick: () => store.fitToScreen() },
    { label: 'Actual Pixels (100%)', shortcut: 'Ctrl 1', onClick: () => { store.setZoom(1.0); store.setPan({ x: 0, y: 0 }); } },
    { label: store.rulerVisible ? 'Hide Rulers' : 'Show Rulers', onClick: () => store.toggleRuler() },
    { label: store.gridVisible ? 'Hide Grid' : 'Show Grid', onClick: () => store.toggleGrid() },
    { label: store.snapToGuides ? '✓ Snap to Guides' : 'Snap to Guides', onClick: () => store.setSnapToGuides(!store.snapToGuides) },
    { label: 'Clear Guides', disabled: store.guides.length === 0, onClick: () => store.clearGuides() },
    { divider: true },

    // 5. Workspace
    { label: 'Reset Workspace', onClick: () => { store.setZoom(1.0); store.setPan({ x: 40, y: 30 }); } },
    { divider: true },

    // 6. System / App
    ...moreItems,
  ];

  const menus =
    viewportWidth < 520
      ? [
          { title: 'File', items: fileItems },
          { title: 'Edit', items: editItems },
          { title: 'Filter', items: filterItems },
          { title: 'More', items: mobileMoreItems },
        ]
      : viewportWidth < 768
      ? [
          { title: 'File', items: fileItems },
          { title: 'Edit', items: editItems },
          { title: 'Image', items: imageItems },
          { title: 'Layer', items: layerItems },
          { title: 'Filter', items: filterItems },
          { title: 'More', items: mobileMoreItems },
        ]
      : [
          { title: 'File', items: fileItems },
          { title: 'Edit', items: editItems },
          { title: 'Image', items: imageItems },
          { title: 'Layer', items: layerItems },
          { title: 'Select', items: selectItems },
          { title: 'Filter', items: filterItems },
          { title: 'View', items: viewItems },
          { title: 'Window', items: windowItems },
          { title: 'More', items: moreItems },
        ];

  return (
    <div
      ref={menuBarRef}
      className="h-7 bg-pea-darkest border-b border-pea-border flex items-center px-1.5 sm:px-2 select-none relative z-50 overflow-visible justify-between"
    >
      {/* 1. Permanently Fixed Brand Logo */}
      <div className="flex items-center space-x-1 mr-1.5 sm:mr-3 pr-1.5 sm:pr-3 border-r border-pea-border shrink-0 select-none">
        <PhotoeditoooLogo />
      </div>

      {/* 2. Menu Items - overflow-visible so dropdowns pop down cleanly */}
      <div className="flex items-center space-x-0.5 overflow-visible flex-1 min-w-0 py-0.5">
        {menus.map((menu) => (
          <MenuDropdown
            key={menu.title}
            title={menu.title}
            items={isMobile ? menu.items.map((item) => ({ ...item, shortcut: undefined })) : menu.items}
            isOpen={activeMenu === menu.title}
            onToggle={() => setActiveMenu(activeMenu === menu.title ? null : menu.title)}
            onClose={() => setActiveMenu(null)}
            onMouseEnter={() => {
              if (activeMenu !== null && activeMenu !== menu.title) {
                setActiveMenu(menu.title);
              }
            }}
          />
        ))}
      </div>

      {/* 3. Mobile Right Sidebar Toggle Button */}
      <div className="flex items-center md:hidden ml-auto pl-1 shrink-0 z-10 bg-pea-darkest">
        <button
          onClick={store.toggleSidebar}
          title="Toggle Layers & Panels"
          aria-label="Toggle Layers & Panels"
          className={`flex items-center space-x-1 px-2 py-0.5 border rounded-xs text-[11px] cursor-pointer transition-colors ${
            store.isSidebarOpen
              ? 'bg-pea-accent text-white border-pea-accent font-medium shadow-xs'
              : 'bg-pea-darker hover:bg-pea-hover text-pea-bright border-pea-border'
          }`}
        >
          <Layers size={12} />
          <span>Panels</span>
        </button>
      </div>
    </div>
  );
};
