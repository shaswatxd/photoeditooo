import React, { useState, useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { MenuDropdown, MenuItem } from './MenuDropdown';
import { Adjustments } from '../../core/filters/Adjustments';
import { Convolution } from '../../core/filters/Convolution';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import { ImageExporter } from '../../core/io/ImageExporter';
import { SOCIAL_PRESETS } from '../../core/io/exportPresets';
import { notify } from '../common/ToastContainer';
import { runWithProgress } from '../../store/useProgressStore';
import { Layers, Settings, Search } from 'lucide-react';

interface MenuBarProps {
  onOpenFile?: () => void;
  onOpenUrl?: (url: string) => void;
  onSaveFile?: (
    format: 'png' | 'jpeg' | 'webp' | 'svg' | 'psd' | 'json' | 'tiff' | 'pdf'
  ) => void;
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
    void runWithProgress(
      {
        label: `Applying ${name}`,
        detail: 'Reading layer pixels…',
        percent: 18,
        completeDetail: `${name} applied`,
      },
      async ({ report, reportAndYield }) => {
        const imgData = activeLayer.ctx.getImageData(0, 0, activeLayer.width, activeLayer.height);
        await reportAndYield(52, `Processing ${name}…`);
        filterFn(imgData);
        report(88, 'Updating canvas…');
        activeLayer.ctx.putImageData(imgData, 0, 0);
        useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
        useEditorStore.getState().pushHistory(`Filter: ${name}`);
      }
    );
  };

  /** Red-eye fix for the active layer, limited to the selection when there is one. */
  const applyRedEyeRemoval = () => {
    if (!activeLayer || activeLayer.locked) return;

    void runWithProgress(
      {
        label: 'Red Eye Removal',
        detail: 'Scanning layer for red-eye pixels…',
        percent: 20,
        completeDetail: 'Red-eye scan complete',
      },
      async ({ report, reportAndYield }) => {
        const imgData = activeLayer.ctx.getImageData(0, 0, activeLayer.width, activeLayer.height);
        const mask = store.selectionMask;
        const useMask = Boolean(mask && mask.hasSelection());
        await reportAndYield(58, 'Correcting red-eye regions…');
        const fixed = Adjustments.applyRedEye(
          imgData,
          useMask ? (x, y) => mask.isInside(x + activeLayer.x, y + activeLayer.y) : undefined,
          activeLayer.width
        );

        if (fixed === 0) {
          notify('No red-eye pixels found on this layer', 'info');
          return;
        }

        report(90, 'Updating layer…');
        activeLayer.ctx.putImageData(imgData, 0, 0);
        activeLayer.invalidateRenderCache();
        useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
        useEditorStore.getState().pushHistory(`Filter: Red Eye Removal (${fixed} px)`);
        notify(`Red-eye removed from ${fixed.toLocaleString()} pixels`, 'success');
      }
    );
  };

  /** Scales the document into a social preset and downloads it. */
  const exportPreset = async (preset: (typeof SOCIAL_PRESETS)[number]) => {
    if (!store.hasDocument) return;
    const ok = await runWithProgress(
      {
        label: `Exporting ${preset.label}`,
        detail: `Rendering ${preset.width}×${preset.height} PNG…`,
        percent: 30,
        completeDetail: 'Export complete',
      },
      async ({ report }) => {
        const exported = await ImageExporter.downloadPreset(
          store.layers,
          store.document.width,
          store.document.height,
          preset,
          store.document.name.replace(/\.[^/.]+$/, ''),
          'png'
        );
        report(95, 'Starting download…');
        return exported;
      }
    );
    if (ok) {
      notify(`Exported ${preset.label} (${preset.width}×${preset.height})`, 'success');
    } else {
      notify(`Could not export ${preset.label}`, 'error');
    }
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

  const flipCanvas = (direction: 'horizontal' | 'vertical') => {
    const docW = store.document.width;
    const docH = store.document.height;

    for (const l of store.layers) {
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = l.width;
      tempCanvas.height = l.height;
      const tCtx = tempCanvas.getContext('2d');
      if (!tCtx) continue;
      tCtx.drawImage(l.canvas, 0, 0);

      l.ctx.save();
      l.ctx.clearRect(0, 0, l.width, l.height);
      if (direction === 'horizontal') {
        l.ctx.translate(l.width, 0);
        l.ctx.scale(-1, 1);
        l.x = docW - (l.x + l.width);
      } else {
        l.ctx.translate(0, l.height);
        l.ctx.scale(1, -1);
        l.y = docH - (l.y + l.height);
      }
      l.ctx.drawImage(tempCanvas, 0, 0);
      l.ctx.restore();
    }

    useEditorStore.setState({ layers: [...store.layers] });
    store.pushHistory(`Flip Canvas ${direction === 'horizontal' ? 'Horizontal' : 'Vertical'}`);
  };

  const rotateCanvas90 = (clockwise = true) => {
    const oldW = store.document.width;
    const oldH = store.document.height;
    const newW = oldH;
    const newH = oldW;

    for (const l of store.layers) {
      const origW = l.width;
      const origH = l.height;
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = origW;
      tempCanvas.height = origH;
      const tCtx = tempCanvas.getContext('2d');
      if (!tCtx) continue;
      tCtx.drawImage(l.canvas, 0, 0);

      l.canvas.width = origH;
      l.canvas.height = origW;
      l.width = origH;
      l.height = origW;

      l.ctx.save();
      if (clockwise) {
        l.ctx.translate(origH, 0);
        l.ctx.rotate(Math.PI / 2);
        const oldX = l.x;
        const oldY = l.y;
        l.x = oldH - (oldY + origH);
        l.y = oldX;
      } else {
        l.ctx.translate(0, origW);
        l.ctx.rotate(-Math.PI / 2);
        const oldX = l.x;
        const oldY = l.y;
        l.x = oldY;
        l.y = oldW - (oldX + origW);
      }
      l.ctx.drawImage(tempCanvas, 0, 0);
      l.ctx.restore();
    }

    useEditorStore.setState({
      document: {
        ...store.document,
        width: newW,
        height: newH,
      },
      layers: [...store.layers],
    });
    store.pushHistory(clockwise ? 'Rotate 90° CW' : 'Rotate 90° CCW');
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
      // Photo, screenshot or article link: resolves direct CDN images or preview photos
      label: 'Open from URL...',
      onClick: () => {
        store.openModal('open-url');
      },
    },
    {
      label: 'Search Stock Photos...',
      onClick: () => {
        store.openModal('stock-photos');
      },
    },
    {
      label: 'Stickers & Creator Badges...',
      onClick: () => {
        store.openModal('elements');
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
      label: 'Export As...',
      shortcut: 'Alt+Shift+Ctrl+W',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('export-as'),
    },
    {
      label: 'Export for Social',
      disabled: !store.hasDocument,
      submenu: SOCIAL_PRESETS.map((preset) => ({
        label: `${preset.label} (${preset.note})`,
        onClick: () => {
          void exportPreset(preset);
        },
      })),
    },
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
      label: 'Export as TIFF (print, 300 DPI)',
      disabled: !store.hasDocument,
      onClick: () => onSaveFile?.('tiff'),
    },
    {
      label: 'Export as PDF (print, 300 DPI)',
      disabled: !store.hasDocument,
      onClick: () => onSaveFile?.('pdf'),
    },
    {
      label: 'Export as SVG (vector shapes & text)',
      disabled: !store.hasDocument,
      onClick: () => onSaveFile?.('svg'),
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

  // Shared AI entry points. Kept in one place because the same commands are
  // offered by the Edit menu, the Select menu and the phone menus, so each of
  // them must behave (and report) identically.
  const handleRemoveBackground = () => {
    void store.removeBackground().then((ok) => {
      if (ok) notify('Background removed', 'success');
      else notify('Could not remove background on active layer', 'warn');
    });
  };

  const handleSelectSubject = () => {
    void store.selectSubject().then((ok) => {
      if (ok) notify('Subject selected', 'success');
      else notify('Could not clearly isolate subject', 'warn');
    });
  };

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
    // AI actions live here as well as in the Select menu: below 768 px the
    // Select menu is folded away, so Edit is the only menu that is always on
    // screen and reachable by touch.
    {
      label: 'Remove Background (AI)',
      disabled: !store.hasDocument || isLayerLocked || store.aiBusy,
      onClick: handleRemoveBackground,
    },
    {
      label: 'Blur Background (Portrait Bokeh AI)...',
      disabled: !store.hasDocument || isLayerLocked || store.aiBusy,
      onClick: () => {
        void runWithProgress(
          {
            label: 'Blurring Background',
            detail: 'Isolating foreground subject…',
            percent: 25,
            completeDetail: 'Background bokeh applied',
          },
          async ({ reportAndYield }) => {
            await reportAndYield(60, 'Applying portrait bokeh blur…');
            const ok = store.blurBackground(10);
            if (ok) notify('Portrait background blur applied', 'success');
            else notify('Could not detect distinct background', 'warn');
          }
        );
      },
    },
    {
      label: 'Replace Background with Studio Backdrop...',
      disabled: !store.hasDocument || isLayerLocked || store.aiBusy,
      onClick: () => {
        void runWithProgress(
          {
            label: 'Replacing Background',
            detail: 'Detecting subject silhouette…',
            percent: 25,
            completeDetail: 'Studio backdrop applied',
          },
          async ({ reportAndYield }) => {
            await reportAndYield(62, 'Compositing studio backdrop…');
            const ok = store.replaceBackground(245, 245, 248);
            if (ok) notify('Replaced background with studio backdrop', 'success');
            else notify('Could not detect distinct subject', 'warn');
          }
        );
      },
    },
    {
      label: 'Privacy Face Blur (AI)...',
      disabled: !store.hasDocument || isLayerLocked,
      onClick: () => {
        void runWithProgress(
          {
            label: 'Privacy Face Blur',
            detail: 'Scanning for facial regions…',
            percent: 25,
            completeDetail: 'Face blur complete',
          },
          async ({ reportAndYield }) => {
            await reportAndYield(65, 'Blurring detected faces…');
            const ok = store.blurFaces(14);
            if (ok) notify('Detected facial regions blurred for privacy', 'success');
            else notify('No prominent faces detected on this layer', 'info');
          }
        );
      },
    },
    {
      label: 'Select Subject (AI)',
      disabled: !store.hasDocument || store.aiBusy,
      onClick: handleSelectSubject,
    },
    { divider: true },
    {
      label: 'Copy Merged',
      shortcut: 'Ctrl+Shift+C',
      disabled: !store.hasDocument,
      onClick: async () => {
        await store.copyMerged();
        notify('Copied merged visible pixels to clipboard', 'info');
      },
    },
    {
      label: 'Paste in Place',
      shortcut: 'Ctrl+Shift+V',
      disabled: !(window as any).__PHOTOEDITOOO_CLIPBOARD_LAYER__,
      onClick: async () => {
        await store.pasteInPlace();
      },
    },
    {
      label: 'Fill...',
      shortcut: 'Shift+F5',
      disabled: isLayerLocked,
      onClick: () => store.openModal('fill'),
    },
    {
      label: 'Content-Aware Fill...',
      disabled: isLayerLocked || !store.selectionMask.hasSelection(),
      onClick: () => {
        void runWithProgress(
          {
            label: 'Content-Aware Fill',
            detail: 'Analyzing surrounding pixels…',
            percent: 25,
            completeDetail: 'Fill complete',
          },
          async ({ reportAndYield }) => {
            await reportAndYield(60, 'Synthesizing texture fill…');
            const ok = store.contentAwareFill();
            if (ok) notify('Content-Aware Fill applied', 'success');
            else notify('Could not perform Content-Aware Fill on empty selection', 'warn');
          }
        );
      },
    },
    { divider: true },
    {
      label: 'Free Transform',
      shortcut: 'Ctrl+T',
      disabled: isLayerLocked,
      onClick: () => store.startTransform(),
    },
    {
      label: 'Transform',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Scale',
          onClick: () => store.startTransform(),
        },
        {
          label: 'Rotate',
          onClick: () => store.startTransform(),
        },
        { divider: true },
        {
          label: 'Rotate 180°',
          onClick: () => {
            rotateActiveLayer90();
            rotateActiveLayer90();
          },
        },
        {
          label: 'Rotate 90° Clockwise',
          onClick: () => rotateActiveLayer90(),
        },
        {
          label: 'Rotate 90° Counter-Clockwise',
          onClick: () => {
            rotateActiveLayer90();
            rotateActiveLayer90();
            rotateActiveLayer90();
          },
        },
        { divider: true },
        {
          label: 'Flip Horizontal',
          onClick: () => flipActiveLayer('horizontal'),
        },
        {
          label: 'Flip Vertical',
          onClick: () => flipActiveLayer('vertical'),
        },
      ],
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
    { divider: true },
    {
      label: 'Distribute Horizontally',
      disabled: !store.hasDocument || store.layers.length < 3,
      onClick: () => store.distributeLayers('horizontal'),
    },
    {
      label: 'Distribute Vertically',
      disabled: !store.hasDocument || store.layers.length < 3,
      onClick: () => store.distributeLayers('vertical'),
    },
  ];

  // 3. Image Menu
  const imageItems: MenuItem[] = [
    {
      label: 'Camera Raw & Adjustments...',
      shortcut: 'Ctrl+U',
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
      label: 'Color Grading & Balance...',
      shortcut: 'Ctrl+B',
      disabled: isLayerLocked,
      onClick: () => store.openModal('color-grading'),
    },
    {
      label: 'Image Size...',
      shortcut: 'Alt+Ctrl+I',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('image-size'),
    },
    {
      label: 'Canvas Size...',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('canvas-size'),
    },
    {
      label: 'Social Media Smart Resizer...',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('social-resizer'),
    },
    {
      label: 'Trim...',
      disabled: !store.hasDocument,
      onClick: () => {
        store.trimDocument('transparent');
        notify('Trimmed transparent canvas borders', 'info');
      },
    },
    { divider: true },
    {
      label: 'Invert Colors',
      shortcut: 'Ctrl+I',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Invert', (d) => Adjustments.applyInvert(d)),
    },
    {
      label: 'Red Eye Removal',
      disabled: isLayerLocked,
      onClick: () => applyRedEyeRemoval(),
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
      label: 'Image Rotation',
      submenu: [
        {
          label: '180°',
          onClick: () => {
            rotateCanvas90(true);
            rotateCanvas90(true);
          },
        },
        {
          label: '90° Clockwise',
          onClick: () => rotateCanvas90(true),
        },
        {
          label: '90° Counter-Clockwise',
          onClick: () => rotateCanvas90(false),
        },
        { divider: true },
        {
          label: 'Flip Canvas Horizontal',
          onClick: () => flipCanvas('horizontal'),
        },
        {
          label: 'Flip Canvas Vertical',
          onClick: () => flipCanvas('vertical'),
        },
      ],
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
      label: 'New Text Layer',
      onClick: () => store.openTextEditor(),
    },
    {
      label: 'New Sticker or Creator Badge...',
      onClick: () => store.openModal('elements'),
    },
    {
      label: 'New Group / Folder',
      shortcut: 'Ctrl+G',
      onClick: () => store.createLayerGroup(),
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
    ...(activeLayer?.type === 'text'
      ? [
          {
            label: 'Edit Text...',
            onClick: () => store.openTextEditor(activeLayer.id),
          },
          {
            label: 'Rasterize Type',
            onClick: () => store.rasterizeLayer(activeLayer.id),
          },
          { divider: true },
        ]
      : []),
    {
      label: 'Arrange',
      disabled: !activeLayer,
      submenu: [
        {
          label: 'Bring Forward',
          shortcut: 'Ctrl+]',
          onClick: () => store.bringForward(),
        },
        {
          label: 'Send Backward',
          shortcut: 'Ctrl+[',
          onClick: () => store.sendBackward(),
        },
        { divider: true },
        {
          label: 'Bring to Front',
          shortcut: 'Ctrl+Shift+]',
          onClick: () => store.bringToFront(),
        },
        {
          label: 'Send to Back',
          shortcut: 'Ctrl+Shift+[',
          onClick: () => store.sendToBack(),
        },
      ],
    },
    { divider: true },
    {
      label: activeLayer?.clippingMask ? 'Release Clipping Mask' : 'Create Clipping Mask',
      shortcut: 'Ctrl+Alt+G',
      disabled: !activeLayer,
      onClick: () => activeLayer && store.toggleClippingMask(activeLayer.id),
    },
    {
      label: activeLayer?.maskCanvas ? 'Delete Layer Mask' : 'Add Layer Mask',
      disabled: !activeLayer || activeLayer.isGroup,
      onClick: () => {
        if (!activeLayer) return;
        if (activeLayer.maskCanvas) store.removeLayerMask(activeLayer.id);
        else store.addLayerMask(activeLayer.id, true);
      },
    },
    { divider: true },
    {
      label: 'Layer Style',
      disabled: !activeLayer,
      submenu: [
        {
          label: 'Blending Options (Shadow, Stroke)...',
          onClick: () => store.openModal('layer-styles'),
        },
        { divider: true },
        {
          label: 'Copy Layer Style',
          disabled: !activeLayer?.styles,
          onClick: () => {
            store.copyLayerStyles();
            notify('Copied layer style', 'info');
          },
        },
        {
          label: 'Paste Layer Style',
          disabled: !store.copiedLayerStyles,
          onClick: () => {
            store.pasteLayerStyles();
            notify('Pasted layer style', 'success');
          },
        },
        {
          label: 'Clear Layer Style',
          disabled: !activeLayer?.styles,
          onClick: () => store.clearLayerStyles(),
        },
      ],
    },
    { divider: true },
    {
      label: 'Merge Down',
      shortcut: 'Ctrl+E',
      disabled: store.layers.findIndex((l) => l.id === store.activeLayerId) <= 0,
      onClick: () => activeLayer && store.mergeDown(activeLayer.id),
    },
    {
      label: 'Merge Visible',
      shortcut: 'Shift+Ctrl+E',
      disabled: store.layers.filter((l) => l.visible).length <= 1,
      onClick: () => store.mergeVisibleLayers(),
    },
    {
      label: 'Flatten Image',
      disabled: store.layers.length === 0,
      onClick: () => store.flattenImage(),
    },
    {
      label: activeLayer?.locked ? 'Unlock Layer' : 'Lock Layer',
      disabled: !activeLayer,
      onClick: () => activeLayer && store.setLayerLocked(activeLayer.id, !activeLayer.locked),
    },
  ];

  // 5. Select Menu
  const selectItems: MenuItem[] = [
    {
      label: 'Select All',
      shortcut: 'Ctrl+A',
      onClick: () => {
        store.selectionMask.selectAll(store.document.width, store.document.height);
        useEditorStore.setState({ selectionMask: store.selectionMask });
        store.pushHistory('Select All');
      },
    },
    {
      label: 'Deselect',
      shortcut: 'Ctrl+D',
      disabled: !store.selectionMask.hasSelection(),
      onClick: () => {
        store.selectionMask.clear();
        useEditorStore.setState({ selectionMask: store.selectionMask });
      },
    },
    {
      label: 'Inverse',
      shortcut: 'Shift+Ctrl+I',
      disabled: !store.selectionMask.hasSelection(),
      onClick: () => {
        store.selectionMask.invert(store.document.width, store.document.height);
        useEditorStore.setState({ selectionMask: store.selectionMask });
        store.pushHistory('Inverse Selection');
      },
    },
    {
      label: 'Select Subject (AI)',
      shortcut: 'Alt+Shift+S',
      disabled: !store.hasDocument || store.aiBusy,
      onClick: handleSelectSubject,
    },
    {
      label: 'Create Layer Mask from Subject (AI)',
      disabled: !store.hasDocument || isLayerLocked,
      onClick: () => {
        void runWithProgress(
          {
            label: 'Creating Subject Mask',
            detail: 'Detecting primary subject…',
            percent: 28,
            completeDetail: 'Layer mask created',
          },
          async ({ reportAndYield }) => {
            await reportAndYield(68, 'Generating layer mask…');
            const ok = store.createMaskFromSubject();
            if (ok) notify('Created Layer Mask from AI Subject', 'success');
            else notify('Could not clearly isolate subject', 'warn');
          }
        );
      },
    },
    {
      label: 'Remove Background (AI)',
      disabled: !store.hasDocument || isLayerLocked || store.aiBusy,
      onClick: handleRemoveBackground,
    },
    { divider: true },
    {
      label: 'Color Range...',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('color-range'),
    },
    {
      label: 'Select and Mask (Refine Edge)...',
      shortcut: 'Alt+Ctrl+R',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('select-and-mask'),
    },
    { divider: true },
    {
      label: 'Modify',
      disabled: !store.selectionMask.hasSelection(),
      submenu: [
        {
          label: 'Border...',
          onClick: () => {
            store.openPromptModal({
              title: 'Border Selection',
              label: 'Border width in pixels (1 - 50):',
              defaultValue: '4',
              confirmText: 'Apply',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(50, parseInt(val, 10) || 4));
                store.selectionMask.border(px, store.document.width, store.document.height);
                useEditorStore.setState({ selectionMask: store.selectionMask, isDirty: true });
                store.pushHistory(`Border Selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Smooth...',
          onClick: () => {
            store.openPromptModal({
              title: 'Smooth Selection',
              label: 'Sample radius in pixels (1 - 5):',
              defaultValue: '2',
              confirmText: 'Smooth',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(5, parseInt(val, 10) || 2));
                store.selectionMask.smooth(px, store.document.width, store.document.height);
                useEditorStore.setState({ selectionMask: store.selectionMask, isDirty: true });
                store.pushHistory(`Smooth Selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Expand...',
          onClick: () => {
            store.openPromptModal({
              title: 'Expand Selection',
              label: 'Expand by (pixels):',
              defaultValue: '5',
              confirmText: 'Expand',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(100, parseInt(val, 10) || 5));
                store.selectionMask.expand(px, store.document.width, store.document.height);
                useEditorStore.setState({ selectionMask: store.selectionMask, isDirty: true });
                store.pushHistory(`Expand Selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Contract...',
          onClick: () => {
            store.openPromptModal({
              title: 'Contract Selection',
              label: 'Contract by (pixels):',
              defaultValue: '5',
              confirmText: 'Contract',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(100, parseInt(val, 10) || 5));
                store.selectionMask.contract(px, store.document.width, store.document.height);
                useEditorStore.setState({ selectionMask: store.selectionMask, isDirty: true });
                store.pushHistory(`Contract Selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Feather...',
          shortcut: 'Shift+F6',
          onClick: () => {
            store.openPromptModal({
              title: 'Feather Selection',
              label: 'Feather radius in pixels (1 - 50):',
              defaultValue: '5',
              confirmText: 'Feather',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(50, parseInt(val, 10) || 5));
                store.selectionMask.feather(px, store.document.width, store.document.height);
                useEditorStore.setState({ selectionMask: store.selectionMask, isDirty: true });
                store.pushHistory(`Feather Selection (${px}px)`);
              },
            });
          },
        },
      ],
    },
    {
      label: 'Transform Selection',
      disabled: !store.selectionMask.hasSelection(),
      onClick: () => store.startTransformSelection(),
    },
    {
      label: 'Make Work Path',
      disabled: !store.selectionMask.hasSelection(),
      onClick: () => {
        store.makeWorkPathFromSelection();
      },
    },
  ];

  // 6. Filter Menu
  const filterItems: MenuItem[] = [
    {
      label: 'Filter Gallery...',
      shortcut: 'Alt+Ctrl+F',
      disabled: isLayerLocked,
      onClick: () => store.openModal('filter-gallery'),
    },
    {
      label: 'Liquify & Mesh Warp...',
      shortcut: 'Shift+Ctrl+X',
      disabled: isLayerLocked,
      onClick: () => store.openModal('liquify'),
    },
    { divider: true },
    {
      label: 'Blur',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Gaussian Blur',
          onClick: () => applyActiveLayerFilter('Gaussian Blur', (d) => Convolution.applyGaussianBlur(d)),
        },
        {
          label: 'Box Blur (3px)...',
          onClick: () => applyActiveLayerFilter('Box Blur', (d) => Convolution.applyBoxBlur(d, 3)),
        },
        {
          label: 'Surface Blur (5px)...',
          onClick: () => applyActiveLayerFilter('Surface Blur', (d) => Convolution.applySurfaceBlur(d, 5, 25)),
        },
        {
          label: 'Lens Blur (6px)...',
          onClick: () => applyActiveLayerFilter('Lens Blur', (d) => Convolution.applyLensBlur(d, 6, 0)),
        },
        {
          label: 'Radial Blur (Spin)...',
          onClick: () => applyActiveLayerFilter('Radial Blur', (d) => Convolution.applyRadialBlur(d, 'spin', 10)),
        },
        {
          label: 'Motion Blur Horizontal...',
          onClick: () => applyActiveLayerFilter('Motion Blur', (d) => Convolution.applyMotionBlur(d, 0, 12)),
        },
        {
          label: 'Motion Blur Vertical...',
          onClick: () => applyActiveLayerFilter('Motion Blur', (d) => Convolution.applyMotionBlur(d, 90, 12)),
        },
      ],
    },
    {
      label: 'Sharpen',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Sharpen',
          onClick: () => applyActiveLayerFilter('Sharpen', (d) => Convolution.applySharpen(d)),
        },
        {
          label: 'Unsharp Mask (2px, 100%)...',
          onClick: () => applyActiveLayerFilter('Unsharp Mask', (d) => Convolution.applyUnsharpMask(d, 2, 100, 0)),
        },
        {
          label: 'High Pass...',
          onClick: () => applyActiveLayerFilter('High Pass', (d) => Convolution.applyHighPass(d)),
        },
      ],
    },
    {
      label: 'Distort & Optics',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Lens Distortion (20)...',
          onClick: () => applyActiveLayerFilter('Lens Distortion', (d) => Convolution.applyLensDistortion(d, 20)),
        },
        {
          label: 'Chromatic Aberration (4px)...',
          onClick: () => applyActiveLayerFilter('Chromatic Aberration', (d) => Convolution.applyChromaticAberration(d, 4, 0)),
        },
        {
          label: 'Ripple...',
          onClick: () => applyActiveLayerFilter('Ripple', (d) => Convolution.applyRipple(d, 8, 30)),
        },
        {
          label: 'Twirl...',
          onClick: () => applyActiveLayerFilter('Twirl', (d) => Convolution.applyTwirl(d, 60)),
        },
      ],
    },
    {
      label: 'Pixelate',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Mosaic (12px)...',
          onClick: () => applyActiveLayerFilter('Mosaic', (d) => Convolution.applyMosaic(d, 12)),
        },
        {
          label: 'Color Halftone...',
          onClick: () => applyActiveLayerFilter('Halftone', (d) => Convolution.applyHalftone(d, 6)),
        },
      ],
    },
    {
      label: 'Render',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Clouds (Procedural Noise)',
          onClick: () => applyActiveLayerFilter('Clouds', (d) => Convolution.applyClouds(d)),
        },
      ],
    },
    {
      label: 'Stylize',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Glow / Bloom...',
          onClick: () => applyActiveLayerFilter('Glow', (d) => Convolution.applyGlow(d, 8, 0.5, 160)),
        },
        {
          label: 'Find Edges',
          onClick: () => applyActiveLayerFilter('Edge Detect', (d) => Convolution.applyEdgeDetect(d)),
        },
        {
          label: 'Emboss',
          onClick: () => applyActiveLayerFilter('Emboss', (d) => Convolution.applyEmboss(d)),
        },
        {
          label: 'Solarize',
          onClick: () => applyActiveLayerFilter('Solarize', (d) => Adjustments.applySolarize(d, 128)),
        },
      ],
    },
    {
      label: 'Noise & Restoration',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Median (2px)...',
          onClick: () => applyActiveLayerFilter('Median', (d) => Convolution.applyMedian(d, 2)),
        },
        {
          label: 'Reduce Noise (5)...',
          onClick: () => applyActiveLayerFilter('Reduce Noise', (d) => Convolution.applyReduceNoise(d, 5)),
        },
        {
          label: 'Dust & Scratches...',
          onClick: () => applyActiveLayerFilter('Dust & Scratches', (d) => Convolution.applyDustAndScratches(d, 2, 15)),
        },
        {
          label: 'Add Noise (25)...',
          onClick: () => applyActiveLayerFilter('Add Noise', (d) => Convolution.applyNoise(d, 25)),
        },
        {
          label: 'Film Grain (20)...',
          onClick: () => applyActiveLayerFilter('Film Grain', (d) => Convolution.applyFilmGrain(d, 20)),
        },
      ],
    },
    { divider: true },
    {
      label: 'Vignette Shading',
      disabled: isLayerLocked,
      onClick: () => applyActiveLayerFilter('Vignette', (d) => Convolution.applyVignette(d, 0.5)),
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
    { divider: true },
    {
      label: store.beforeAfterMode !== 'off' ? '✓ Before / After Split View' : 'Before / After Split View',
      shortcut: '\\',
      disabled: !store.hasDocument,
      onClick: () => store.toggleBeforeAfter(),
    },
  ];

  // 8. Window Menu
  const windowItems: MenuItem[] = [
    {
      label: 'Layers',
      shortcut: 'F7',
      onClick: () => {
        store.setRightSidebarTab('layers');
        store.setSidebarOpen(true);
      },
    },
    {
      label: 'Channels',
      onClick: () => {
        store.setRightSidebarTab('channels');
        store.setSidebarOpen(true);
      },
    },
    {
      label: 'Paths',
      onClick: () => {
        store.setRightSidebarTab('paths');
        store.setSidebarOpen(true);
      },
    },
    { divider: true },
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
      label: 'All Commands (Command Palette)...',
      shortcut: 'Ctrl+K',
      onClick: () => window.dispatchEvent(new CustomEvent('photoeditooo:open-command-palette')),
    },
    { divider: true },
    {
      label: 'Settings...',
      shortcut: 'Ctrl+,',
      onClick: () => {
        store.openModal('settings');
      },
    },
    {
      label: 'Keyboard Shortcuts Reference...',
      shortcut: 'F1',
      onClick: () => {
        store.openModal('shortcuts');
      },
    },
    { divider: true },
    {
      label: 'About PhotoEditooo',
      onClick: () => {
        store.openModal('about');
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

  // Nested submenus are flattened for the phone menu: a fly-out does not fit on a
  // 360 px screen, and the inline renderer only expands one level.
  const flattenSubmenus = (items: MenuItem[]): MenuItem[] =>
    items.flatMap((item) => (item.submenu && item.submenu.length > 0 ? flattenSubmenus(item.submenu) : [item]));

  // On mobile screens (<768px), combine secondary menus into More so top bar never overflows or collides with Panels button
  const mobileMoreItems: MenuItem[] = [
    // 1. Full Image and Layer menus (they are collapsed into More below 520 px)
    ...(viewportWidth < 520
      ? [
          { label: 'Image \u25b8', submenu: flattenSubmenus(imageItems) },
          { label: 'Layer \u25b8', submenu: flattenSubmenus(layerItems) },
          { divider: true },
        ]
      : []),

    // 2. Command palette — the only way to reach every command on a touch device
    {
      label: 'All Commands (Command Palette)...',
      onClick: () => window.dispatchEvent(new CustomEvent('photoeditooo:open-command-palette')),
    },
    { divider: true },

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
      className="h-9 sm:h-7 bg-pea-darkest border-b border-pea-border flex items-center px-1 sm:px-2 select-none relative z-50 overflow-visible justify-between"
    >
      {/* Menu Items - overflow-visible so dropdowns pop down cleanly */}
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

      {/* Right-side utility buttons */}
      <div className="flex items-center ml-auto pl-1 shrink-0 z-10 bg-pea-darkest space-x-1">
        {/* Command palette trigger — Ctrl+K exists, but a visible button is the only way on touch */}
        <div className="flex items-center">
          <button
            onClick={() => window.dispatchEvent(new CustomEvent('photoeditooo:open-command-palette'))}
            title="All Commands (Command Palette)"
            aria-label="Open command palette"
            className="flex items-center justify-center p-1.5 sm:p-1 rounded-xs text-pea-text hover:text-pea-bright hover:bg-pea-hover border border-transparent hover:border-pea-border transition-colors cursor-pointer"
          >
            <Search size={13} />
          </button>
        </div>


        <button
          onClick={() => store.openModal('settings')}
          title="Settings (Ctrl+,)"
          aria-label="Open settings"
          className="flex items-center justify-center p-1.5 sm:p-1 rounded-xs text-pea-text hover:text-pea-bright hover:bg-pea-hover border border-transparent hover:border-pea-border transition-colors cursor-pointer"
        >
          <Settings size={13} />
        </button>

        {/* Mobile right sidebar toggle */}
        <div className="flex items-center md:hidden">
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
    </div>
  );
};
