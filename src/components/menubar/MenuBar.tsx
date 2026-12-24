import React, { useState, useRef, useEffect } from 'react';
import { FEATURED_SAMPLE } from '../../core/sampleProjects';
import { openSampleProject } from '../welcome/openSample';
import { useEditorStore } from '../../store/useEditorStore';
import { useAuthStore } from '../../store/useAuthStore';
import { MenuDropdown, MenuItem } from './MenuDropdown';
import { Adjustments } from '../../core/filters/Adjustments';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import { rotateLayerPixelsCW } from '../../core/layerGeometry';
import { flipDocument, rotateDocument } from '../../core/documentTransforms';
import { ImageExporter } from '../../core/io/ImageExporter';
import { SOCIAL_PRESETS } from '../../core/io/exportPresets';
import { notify, notifyTrimResult } from '../common/ToastContainer';
import { runWithProgress } from '../../store/useProgressStore';
import { editPixels } from '../../store/pixelEdits';
import { hasRawSource } from '../../core/io/rawSources';
import { canRunDepth } from '../../core/ai/DepthEstimator';
import { canInspectLayerForAi, canMutateRasterLayerForAi } from '../../core/ai/layerGuards';
import { Cloud, Layers, Settings, Search } from 'lucide-react';
import { fitView, zoomViewBy, zoomViewTo } from '../viewport/viewAnimation';
import { IOS_INSTALL_HINT, usePwaInstall } from '../../hooks/usePwaInstall';

interface MenuBarProps {
  onOpenFile?: () => void;
  onOpenUrl?: (url: string) => void;
  onSaveFile?: (
    format: 'png' | 'jpeg' | 'webp' | 'svg' | 'psd' | 'json' | 'tiff' | 'pdf'
  ) => void;
}

const PLATFORM_ORDER = ['instagram', 'tiktok', 'youtube', 'whatsapp', 'twitter', 'facebook', 'linkedin', 'pinterest', ''];

export const MenuBar: React.FC<MenuBarProps> = ({ onOpenFile, onSaveFile }) => {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);
  const { canInstall, showIosHint, promptInstall } = usePwaInstall();
  const [viewportWidth, setViewportWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024
  );
  const menuBarRef = useRef<HTMLDivElement>(null);
  const store = useEditorStore();
  const authUser = useAuthStore((s) => s.user);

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

  /** Red-eye fix for the active layer, limited to the selection when there is one. */
  const applyRedEyeRemoval = () => {
    if (!activeLayer || activeLayer.locked) return;

    void runWithProgress(
      {
        label: 'Remove red eye',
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
        useEditorStore.getState().pushHistory(`Filter: Red eye removal (${fixed} px)`);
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

  // All four read the store fresh: a menu action that runs several steps would
  // otherwise compute every step from the render-time snapshot.
  const flipActiveLayer = (direction: 'horizontal' | 'vertical') => {
    useEditorStore.getState().flipLayer(direction);
  };

  /** Turns the active layer clockwise by `quarterTurns` as one undo step. */
  const rotateActiveLayer = (quarterTurns: 1 | 2 | 3) => {
    const state = useEditorStore.getState();
    const layer = state.layers.find((l) => l.id === state.activeLayerId);
    if (!layer || layer.locked || layer.lockPixels) return;
    for (let i = 0; i < quarterTurns; i++) rotateLayerPixelsCW(layer);
    useEditorStore.setState({ layers: [...state.layers] });
    state.pushHistory(quarterTurns === 2 ? 'Rotate 180°' : quarterTurns === 1 ? 'Rotate 90° CW' : 'Rotate 90° CCW');
  };

  const flipCanvas = flipDocument;
  const rotateCanvas = rotateDocument;

  // 1. File Menu
  const isMobile = isMobileOrTouchDevice();
  const fileItems: MenuItem[] = [
    {
      label: 'Start screen',
      shortcut: isMobile ? undefined : 'Alt+H',
      onClick: () => store.setWelcomeScreen(true),
    },
    { divider: true },
    {
      label: 'New project…',
      shortcut: isMobile ? undefined : 'Ctrl+N',
      onClick: () => store.openModal('new-doc'),
    },
    {
      label: 'Open…',
      shortcut: isMobile ? undefined : 'Ctrl+O',
      onClick: () => {
        onOpenFile?.();
      },
    },
    {
      // Photo, screenshot or article link: resolves direct CDN images or preview photos
      label: 'Open from URL…',
      onClick: () => {
        store.openModal('open-url');
      },
    },
    {
      label: 'Browse stock photos…',
      onClick: () => {
        store.openModal('stock-photos');
      },
    },
    {
      label: 'Open sample image',
      onClick: () => {
        void openSampleProject(FEATURED_SAMPLE);
      },
    },
    {
      label: 'Close document',
      shortcut: 'Ctrl+W',
      disabled: !store.hasDocument,
      onClick: () => {
        store.closeDocument();
      },
    },
    { divider: true },
    {
      label: 'Export…',
      shortcut: 'Alt+Shift+Ctrl+W',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('export-as'),
    },
    {
      label: 'Batch process photos…',
      onClick: () => store.openModal('batch-process'),
    },
    {
      // One-click downloads with default settings; the Export dialog above has all the options.
      label: 'Quick export',
      disabled: !store.hasDocument,
      submenu: [
        { label: 'PNG', onClick: () => onSaveFile?.('png') },
        { label: 'JPEG', onClick: () => onSaveFile?.('jpeg') },
        { label: 'WebP', onClick: () => onSaveFile?.('webp') },
        { divider: true },
        { label: 'PDF for print', onClick: () => onSaveFile?.('pdf') },
        { label: 'TIFF for print', onClick: () => onSaveFile?.('tiff') },
        { divider: true },
        { label: 'SVG, keeps shapes and text', onClick: () => onSaveFile?.('svg') },
        { label: 'PSD, keeps layers', onClick: () => onSaveFile?.('psd') },
      ],
    },
    {
      label: 'Export for social media',
      disabled: !store.hasDocument,
      // Grouped by platform for the menu; SOCIAL_PRESETS keeps its own order.
      submenu: [...SOCIAL_PRESETS].sort((a, b) => PLATFORM_ORDER.indexOf(a.category ?? '') - PLATFORM_ORDER.indexOf(b.category ?? '')).map((preset) => ({
        label: preset.label,
        shortcut: `${preset.width} × ${preset.height}`,
        onClick: () => {
          void exportPreset(preset);
        },
      })),
    },
    { divider: true },
    {
      label: 'Save project (.photoeditooo)',
      shortcut: 'Ctrl+S',
      disabled: !store.hasDocument,
      onClick: () => onSaveFile?.('json'),
    },
  ];

  const isLayerLocked = !activeLayer || activeLayer.locked;
  const isPixelEditable = canMutateRasterLayerForAi(activeLayer);
  const isLayerInspectable = canInspectLayerForAi(activeLayer);

  // Shared AI entry points. Kept in one place because the same commands are
  // offered by the Edit menu, the Select menu and the phone menus, so each of
  // them must behave (and report) identically.
  const handleRemoveBackground = () => {
    void store.removeBackground().then((ok) => {
      if (ok) notify('Background removed', 'success');
      else notify('No clear subject found to cut out', 'warn');
    });
  };

  const handleSelectSubject = () => {
    void store.selectSubject().then((ok) => {
      if (ok) notify('Subject selected', 'success');
      else notify('No clear subject found to select', 'warn');
    });
  };

  const handleAutoSelect = (what: 'sky' | 'people') => {
    const run = what === 'sky' ? store.selectSky : store.selectPeople;
    void run('new').then((result) => {
      if (result === 'selected') notify(what === 'sky' ? 'Sky selected' : 'People selected', 'success');
      else if (result === 'unavailable')
        notify(
          what === 'sky' && !canRunDepth()
            ? 'Select sky needs a device with at least 4 GB of memory'
            : 'The AI model could not load on this device',
          'warn'
        );
      else notify(what === 'sky' ? 'No sky found in this layer' : 'No people found in this layer', 'warn');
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
      label: 'Remove background',
      disabled: !store.hasDocument || !isPixelEditable || store.aiBusy,
      onClick: handleRemoveBackground,
    },
    {
      label: 'Background studio…',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('background-studio'),
    },
    {
      label: 'Blur background…',
      disabled: !store.hasDocument || !isPixelEditable || store.aiBusy,
      onClick: () => {
        void store.blurBackground(10).then((ok) => {
          if (ok) notify('Portrait background blur applied', 'success');
          else notify('Could not detect distinct background', 'warn');
        });
      },
    },
    {
      label: 'Replace background with a studio backdrop…',
      disabled: !store.hasDocument || !isPixelEditable || store.aiBusy,
      onClick: () => {
        void store.replaceBackground(245, 245, 248).then((ok) => {
          if (ok) notify('Replaced background with studio backdrop', 'success');
          else notify('Could not detect distinct subject', 'warn');
        });
      },
    },
    {
      label: 'Blur faces…',
      disabled: !store.hasDocument || !isPixelEditable || store.aiBusy,
      onClick: () => {
        void store.blurFaces(14).then((ok) => {
          if (ok) notify('Detected facial regions blurred for privacy', 'success');
          else notify('No faces detected on this layer', 'info');
        });
      },
    },
    {
      label: 'Select subject',
      disabled: !store.hasDocument || !isLayerInspectable || store.aiBusy,
      onClick: handleSelectSubject,
    },
    { divider: true },
    {
      label: 'Copy merged (all visible layers)',
      shortcut: 'Ctrl+Shift+C',
      disabled: !store.hasDocument,
      onClick: async () => {
        await store.copyMerged();
        notify('Copied merged visible pixels to clipboard', 'info');
      },
    },
    {
      label: 'Paste in place',
      shortcut: 'Ctrl+Shift+V',
      disabled: !window.__PHOTOEDITOOO_CLIPBOARD_LAYER__,
      onClick: async () => {
        await store.pasteInPlace();
      },
    },
    {
      label: 'Fill…',
      shortcut: 'Shift+F5',
      disabled: isLayerLocked,
      onClick: () => store.openModal('fill'),
    },
    {
      label: 'Content-aware fill…',
      disabled: isLayerLocked || !store.selectionMask.hasSelection(),
      onClick: () => {
        void runWithProgress(
          {
            label: 'Content-aware fill',
            detail: 'Analyzing surrounding pixels…',
            percent: 25,
            completeDetail: 'Fill complete',
          },
          async ({ reportAndYield }) => {
            await reportAndYield(60, 'Synthesizing texture fill…');
            const ok = store.contentAwareFill();
            if (ok) notify('Content-aware fill applied', 'success');
            else notify('Make a selection first, then use content-aware fill', 'warn');
          }
        );
      },
    },
    { divider: true },
    {
      label: 'Free transform',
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
        {
          label: 'Perspective and distort',
          onClick: () => store.startTransform('layer', 'perspective'),
        },
        {
          label: 'Warp grid',
          onClick: () => store.startTransform('layer', 'warp'),
        },
        {
          label: 'Puppet warp…',
          disabled: !isPixelEditable,
          onClick: () => store.openModal('puppet-warp'),
        },
        { divider: true },
        {
          label: 'Rotate 180°',
          onClick: () => rotateActiveLayer(2),
        },
        {
          label: 'Rotate 90° clockwise',
          onClick: () => rotateActiveLayer(1),
        },
        {
          label: 'Rotate 90° counterclockwise',
          onClick: () => rotateActiveLayer(3),
        },
        { divider: true },
        {
          label: 'Flip horizontal',
          onClick: () => flipActiveLayer('horizontal'),
        },
        {
          label: 'Flip vertical',
          onClick: () => flipActiveLayer('vertical'),
        },
      ],
    },
    {
      label: 'Delete selected pixels',
      shortcut: 'Del',
      disabled: isLayerLocked,
      onClick: () => store.clearSelectionContent(),
    },
    {
      label: 'Deselect',
      shortcut: 'Ctrl+D',
      disabled: !store.selectionMask.hasSelection(),
      onClick: () => store.deselect(),
    },
    {
      label: 'Clear layer',
      disabled: isLayerLocked,
      onClick: () => {
        if (activeLayer && !activeLayer.locked) {
          activeLayer.clear();
          useEditorStore.setState({ layers: [...store.layers] });
          store.pushHistory('Clear layer');
        }
      },
    },
    {
      label: 'Fill with foreground color',
      shortcut: 'Alt+Backspace',
      disabled: isLayerLocked,
      onClick: () => {
        store.fillSelectionContent(store.foregroundColor);
      },
    },
    {
      label: 'Fill with background color',
      shortcut: 'Ctrl+Backspace',
      disabled: isLayerLocked,
      onClick: () => {
        store.fillSelectionContent(store.backgroundColor);
      },
    },
    { divider: true },
    {
      label: 'Distribute horizontally',
      disabled: !store.hasDocument || store.layers.length < 3,
      onClick: () => store.distributeLayers('horizontal'),
    },
    {
      label: 'Distribute vertically',
      disabled: !store.hasDocument || store.layers.length < 3,
      onClick: () => store.distributeLayers('vertical'),
    },
  ];

  // 3. Image Menu
  const imageItems: MenuItem[] = [
    {
      label: 'Auto enhance',
      disabled: isLayerLocked,
      onClick: () => void editPixels({ kind: 'preset', preset: 'auto-enhance' }, 'Auto enhance'),
    },
    {
      label: 'Develop RAW…',
      disabled: !store.hasDocument || !hasRawSource(store.activeLayerId) || isLayerLocked,
      onClick: () => store.openModal('raw-develop'),
    },
    {
      label: 'Portrait retouch…',
      disabled: !store.hasDocument || !isPixelEditable || store.aiBusy,
      onClick: () => store.openModal('portrait-retouch'),
    },
    { divider: true },
    {
      label: 'Adjustments…',
      shortcut: 'Ctrl+U',
      disabled: isLayerLocked,
      onClick: () => store.openModal('adjustments'),
    },
    {
      label: 'Detail & dehaze…',
      disabled: isLayerLocked,
      onClick: () => store.openModal('detail-enhance'),
    },
    {
      label: 'Levels…',
      shortcut: 'Ctrl+L',
      disabled: isLayerLocked,
      onClick: () => store.openModal('levels'),
    },
    {
      label: 'Curves…',
      shortcut: 'Ctrl+M',
      disabled: isLayerLocked,
      onClick: () => store.openModal('curves'),
    },
    {
      label: 'Looks…',
      disabled: isLayerLocked,
      onClick: () => store.openModal('looks'),
    },
    {
      label: 'Color grading and balance…',
      shortcut: 'Ctrl+B',
      disabled: isLayerLocked,
      onClick: () => store.openModal('color-grading'),
    },
    {
      label: 'Color match & .cube LUT…',
      disabled: isLayerLocked,
      onClick: () => store.openModal('color-match-lut'),
    },
    {
      label: 'Image size…',
      shortcut: 'Alt+Ctrl+I',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('image-size'),
    },
    {
      label: 'Smart upscale (2× / 4×)…',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('smart-upscale'),
    },
    {
      label: 'Canvas size…',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('canvas-size'),
    },
    {
      label: 'Straighten…',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('straighten'),
    },
    {
      label: 'Resize for social media…',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('social-resizer'),
    },
    {
      label: 'Trim…',
      disabled: !store.hasDocument,
      onClick: () => {
        notifyTrimResult(store.trimDocument('transparent'));
      },
    },
    { divider: true },
    {
      label: 'Invert colors',
      shortcut: 'Ctrl+I',
      disabled: isLayerLocked,
      onClick: () => void editPixels({ kind: 'preset', preset: 'invert' }, 'Invert colors'),
    },
    {
      label: 'Remove red eye',
      disabled: isLayerLocked,
      onClick: () => applyRedEyeRemoval(),
    },
    {
      label: 'Black and white',
      shortcut: 'Ctrl+Shift+U',
      disabled: isLayerLocked,
      onClick: () => void editPixels({ kind: 'preset', preset: 'grayscale' }, 'Black and white'),
    },
    {
      label: 'Sepia',
      disabled: isLayerLocked,
      onClick: () => void editPixels({ kind: 'preset', preset: 'sepia' }, 'Sepia'),
    },
    {
      label: 'Auto contrast',
      disabled: isLayerLocked,
      onClick: () => void editPixels({ kind: 'preset', preset: 'auto-contrast' }, 'Auto contrast'),
    },
    {
      label: 'Threshold (pure black and white)',
      disabled: isLayerLocked,
      onClick: () => void editPixels({ kind: 'preset', preset: 'threshold' }, 'Threshold'),
    },
    {
      label: 'Posterize (4 levels)…',
      disabled: isLayerLocked,
      onClick: () => store.openFilterGallery('posterize', { posterizeLevels: 4 }),
    },
    { divider: true },
    {
      label: 'Rotate image',
      submenu: [
        {
          label: '180°',
          onClick: () => rotateCanvas(2),
        },
        {
          label: '90° clockwise',
          onClick: () => rotateCanvas(1),
        },
        {
          label: '90° counterclockwise',
          onClick: () => rotateCanvas(3),
        },
        { divider: true },
        {
          label: 'Flip horizontal',
          onClick: () => flipCanvas('horizontal'),
        },
        {
          label: 'Flip vertical',
          onClick: () => flipCanvas('vertical'),
        },
      ],
    },
  ];

  // 4. Layer Menu
  const layerItems: MenuItem[] = [
    {
      label: 'New layer',
      shortcut: 'Shift+Ctrl+N',
      onClick: () => store.addLayer(),
    },
    {
      label: 'New text layer',
      onClick: () => store.openTextEditor(),
    },
    {
      label: 'Add watermark…',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('watermark'),
    },
    {
      label: 'Add texture…',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('textures'),
    },
    {
      label: 'Insert sticker / icon…',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('stickers'),
    },
    {
      label: 'New group',
      shortcut: 'Ctrl+G',
      onClick: () => store.createLayerGroup(),
    },
    {
      label:
        store.selectedLayerIds.length > 1
          ? `Duplicate ${store.selectedLayerIds.length} Layers`
          : 'Duplicate layer',
      shortcut: 'Ctrl+J',
      disabled: !activeLayer,
      onClick: () => {
        if (store.selectedLayerIds.length > 1) {
          store.duplicateSelectedLayers();
        } else if (activeLayer) {
          store.duplicateLayer(activeLayer.id);
        }
      },
    },
    {
      label:
        store.selectedLayerIds.length > 1
          ? `Delete ${store.selectedLayerIds.length} Layers`
          : 'Delete layer',
      shortcut: 'Delete',
      disabled: store.layers.length <= 1,
      onClick: () => {
        if (store.selectedLayerIds.length > 1) {
          store.deleteSelectedLayers();
        } else if (activeLayer) {
          store.deleteLayer(activeLayer.id);
        }
      },
    },
    ...(store.selectedLayerIds.length > 1
      ? [
          {
            label: 'Show or hide selected layers',
            onClick: () => store.toggleSelectedLayersVisibility(),
          },
        ]
      : []),
    { divider: true },
    ...(activeLayer?.type === 'text'
      ? [
          {
            label: 'Edit text…',
            onClick: () => store.openTextEditor(activeLayer.id),
          },
          {
            label: 'Convert text to pixels',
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
          label: 'Bring forward',
          shortcut: 'Ctrl+]',
          onClick: () => store.bringForward(),
        },
        {
          label: 'Send backward',
          shortcut: 'Ctrl+[',
          onClick: () => store.sendBackward(),
        },
        { divider: true },
        {
          label: 'Bring to front',
          shortcut: 'Ctrl+Shift+]',
          onClick: () => store.bringToFront(),
        },
        {
          label: 'Send to back',
          shortcut: 'Ctrl+Shift+[',
          onClick: () => store.sendToBack(),
        },
      ],
    },
    { divider: true },
    {
      label: activeLayer?.clippingMask ? 'Release clipping mask' : 'Create clipping mask',
      shortcut: 'Ctrl+Alt+G',
      disabled: !activeLayer,
      onClick: () => activeLayer && store.toggleClippingMask(activeLayer.id),
    },
    {
      label: activeLayer?.maskCanvas ? 'Delete layer mask' : 'Add layer mask',
      disabled: !activeLayer || activeLayer.isGroup,
      onClick: () => {
        if (!activeLayer) return;
        if (activeLayer.maskCanvas) store.removeLayerMask(activeLayer.id);
        else store.addLayerMask(activeLayer.id, true);
      },
    },
    {
      label: 'Vector mask',
      disabled: !activeLayer || activeLayer.isGroup,
      submenu: activeLayer?.vectorMask
        ? [
            {
              label: activeLayer.vectorMask.invert ? 'Show inside the path' : 'Show outside the path (invert)',
              onClick: () => store.setVectorMaskOptions({ invert: !activeLayer.vectorMask?.invert }),
            },
            ...[0, 2, 5, 10, 25, 50].map((px) => ({
              label: `Soft edge: ${px === 0 ? 'none' : `${px} px`}${activeLayer.vectorMask?.feather === px ? ' (current)' : ''}`,
              onClick: () => store.setVectorMaskOptions({ feather: px }),
            })),
            { divider: true },
            {
              label: 'Convert to pixel mask (paint on it)',
              onClick: () => store.removeVectorMask(true),
            },
            { label: 'Delete vector mask', onClick: () => store.removeVectorMask(false) },
          ]
        : [
            {
              label: 'Add from the active path',
              disabled: !store.activePathId,
              onClick: () => {
                const r = store.addVectorMaskFromPath();
                if (r === 'not-closed') notify('Close the path first: click its first point with the Pen', 'warn');
                else if (r === 'no-path') notify('Draw a closed path with the Pen first', 'warn');
                else if (r === 'no-layer') notify('Pick an unlocked layer first', 'warn');
                else notify('Vector mask added. Edit the path and the mask follows.', 'success');
              },
            },
          ],
    },
    { divider: true },
    {
      label: 'Layer style',
      disabled: !activeLayer,
      submenu: [
        {
          label: 'Shadow and outline…',
          onClick: () => store.openModal('layer-styles'),
        },
        { divider: true },
        {
          label: 'Copy layer style',
          disabled: !activeLayer?.styles,
          onClick: () => {
            store.copyLayerStyles();
            notify('Copied layer style', 'info');
          },
        },
        {
          label: 'Paste layer style',
          disabled: !store.copiedLayerStyles,
          onClick: () => {
            store.pasteLayerStyles();
            notify('Pasted layer style', 'success');
          },
        },
        {
          label: 'Clear layer style',
          disabled: !activeLayer?.styles,
          onClick: () => store.clearLayerStyles(),
        },
      ],
    },
    { divider: true },
    {
      label:
        store.selectedLayerIds.length > 1
          ? `Merge Selected (${store.selectedLayerIds.length})`
          : 'Merge down',
      shortcut: 'Ctrl+E',
      disabled:
        store.selectedLayerIds.length > 1
          ? store.selectedLayerIds.length < 2
          : store.layers.findIndex((l) => l.id === store.activeLayerId) <= 0,
      onClick: () => {
        if (store.selectedLayerIds.length > 1) {
          store.mergeSelectedLayers();
        } else if (activeLayer) {
          store.mergeDown(activeLayer.id);
        }
      },
    },
    {
      label: 'Merge visible layers',
      shortcut: 'Shift+Ctrl+E',
      disabled: store.layers.filter((l) => l.visible).length <= 1,
      onClick: () => store.mergeVisibleLayers(),
    },
    {
      label: 'Flatten image',
      disabled: store.layers.length === 0,
      onClick: () => store.flattenImage(),
    },
    {
      label: activeLayer?.locked ? 'Unlock layer' : 'Lock layer',
      disabled: !activeLayer,
      onClick: () => activeLayer && store.setLayerLocked(activeLayer.id, !activeLayer.locked),
    },
  ];

  // 5. Select Menu
  const selectItems: MenuItem[] = [
    {
      label: 'Select all',
      shortcut: 'Ctrl+A',
      onClick: () => {
        store.selectionMask.selectAll(store.document.width, store.document.height);
        useEditorStore.setState({ selectionMask: store.selectionMask });
        store.pushHistory('Select all');
      },
    },
    {
      label: 'Deselect',
      shortcut: 'Ctrl+D',
      disabled: !store.selectionMask.hasSelection(),
      onClick: () => store.deselect(),
    },
    {
      label: 'Invert selection',
      shortcut: 'Shift+Ctrl+I',
      disabled: !store.selectionMask.hasSelection(),
      onClick: () => {
        store.selectionMask.invert(store.document.width, store.document.height);
        useEditorStore.setState({ selectionMask: store.selectionMask });
        store.pushHistory('Inverse selection');
      },
    },
    {
      label: 'Select subject',
      shortcut: 'Alt+Shift+S',
      disabled: !store.hasDocument || !isLayerInspectable || store.aiBusy,
      onClick: handleSelectSubject,
    },
    {
      label: 'Select sky',
      disabled: !store.hasDocument || !isLayerInspectable || store.aiBusy,
      onClick: () => handleAutoSelect('sky'),
    },
    {
      label: 'Select people',
      disabled: !store.hasDocument || !isLayerInspectable || store.aiBusy,
      onClick: () => handleAutoSelect('people'),
    },
    {
      label: 'Mask the subject',
      disabled: !store.hasDocument || isLayerLocked || !isLayerInspectable,
      onClick: () => {
        void store.createMaskFromSubject().then((ok) => {
          if (ok) notify('Layer mask created from subject', 'success');
          else notify('No clear subject found to select', 'warn');
        });
      },
    },
    {
      label: 'Remove background',
      disabled: !store.hasDocument || !isPixelEditable || store.aiBusy,
      onClick: handleRemoveBackground,
    },
    {
      label: 'Background studio…',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('background-studio'),
    },
    { divider: true },
    {
      label: 'Select by color…',
      disabled: !store.hasDocument,
      onClick: () => store.openModal('color-range'),
    },
    {
      label: 'Refine edges…',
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
          label: 'Border…',
          onClick: () => {
            store.openPromptModal({
              title: 'Border selection',
              label: 'Border width in pixels (1 to 50)',
              defaultValue: '4',
              confirmText: 'Apply',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(50, parseInt(val, 10) || 4));
                store.selectionMask.border(px, store.document.width, store.document.height);
                useEditorStore.setState({ selectionMask: store.selectionMask, isDirty: true });
                store.pushHistory(`Border selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Smooth…',
          onClick: () => {
            store.openPromptModal({
              title: 'Smooth selection',
              label: 'Smoothing radius in pixels (1 to 5)',
              defaultValue: '2',
              confirmText: 'Smooth',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(5, parseInt(val, 10) || 2));
                store.selectionMask.smooth(px, store.document.width, store.document.height);
                useEditorStore.setState({ selectionMask: store.selectionMask, isDirty: true });
                store.pushHistory(`Smooth selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Expand…',
          onClick: () => {
            store.openPromptModal({
              title: 'Expand selection',
              label: 'Grow the selection by how many pixels?',
              defaultValue: '5',
              confirmText: 'Expand',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(100, parseInt(val, 10) || 5));
                store.selectionMask.expand(px, store.document.width, store.document.height);
                useEditorStore.setState({ selectionMask: store.selectionMask, isDirty: true });
                store.pushHistory(`Expand selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Contract…',
          onClick: () => {
            store.openPromptModal({
              title: 'Contract selection',
              label: 'Shrink the selection by how many pixels?',
              defaultValue: '5',
              confirmText: 'Contract',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(100, parseInt(val, 10) || 5));
                store.selectionMask.contract(px, store.document.width, store.document.height);
                useEditorStore.setState({ selectionMask: store.selectionMask, isDirty: true });
                store.pushHistory(`Contract selection (${px}px)`);
              },
            });
          },
        },
        {
          label: 'Feather…',
          shortcut: 'Shift+F6',
          onClick: () => {
            store.openPromptModal({
              title: 'Feather selection',
              label: 'Feather radius in pixels (1 to 50)',
              defaultValue: '5',
              confirmText: 'Feather',
              onConfirm: (val) => {
                const px = Math.max(1, Math.min(50, parseInt(val, 10) || 5));
                store.selectionMask.feather(px, store.document.width, store.document.height);
                useEditorStore.setState({ selectionMask: store.selectionMask, isDirty: true });
                store.pushHistory(`Feather selection (${px}px)`);
              },
            });
          },
        },
      ],
    },
    {
      label: 'Transform selection',
      disabled: !store.selectionMask.hasSelection(),
      onClick: () => store.startTransformSelection(),
    },
    {
      label: 'Turn selection into a path',
      disabled: !store.selectionMask.hasSelection(),
      onClick: () => {
        store.makeWorkPathFromSelection();
      },
    },
  ];

  // 6. Filter Menu
  const filterItems: MenuItem[] = [
    {
      label: 'Filter gallery…',
      shortcut: 'Alt+Ctrl+F',
      disabled: isLayerLocked,
      onClick: () => store.openModal('filter-gallery'),
    },
    {
      label: 'Liquify and warp…',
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
          label: 'Depth blur…',
          disabled: !isPixelEditable || store.aiBusy,
          onClick: () => store.openModal('depth-blur'),
        },
        {
          label: 'Gaussian blur…',
          onClick: () => store.openFilterGallery('gaussian-blur', { gaussianRadius: 5 }),
        },
        {
          label: 'Box blur (3 px)…',
          onClick: () => store.openFilterGallery('box-blur', { blurRadius: 3 }),
        },
        {
          label: 'Surface blur, keeps edges (5 px)…',
          onClick: () => store.openFilterGallery('surface-blur', { blurRadius: 5, surfaceThreshold: 25 }),
        },
        {
          label: 'Lens blur (6 px)…',
          onClick: () => store.openFilterGallery('lens-blur', { blurRadius: 6 }),
        },
        {
          label: 'Spin blur…',
          onClick: () => store.openFilterGallery('radial-blur', { radialMode: 'spin', radialAmount: 10 }),
        },
        {
          label: 'Motion blur, horizontal…',
          onClick: () => store.openFilterGallery('motion-blur', { motionAngle: 0, motionDistance: 12 }),
        },
        {
          label: 'Motion blur, vertical…',
          onClick: () => store.openFilterGallery('motion-blur', { motionAngle: 90, motionDistance: 12 }),
        },
      ],
    },
    {
      label: 'Sharpen',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Sharpen',
          onClick: () => void editPixels({ kind: 'preset', preset: 'sharpen' }, 'Sharpen'),
        },
        {
          label: 'Unsharp mask (2 px, 100%)…',
          onClick: () => store.openFilterGallery('unsharp-mask', { blurRadius: 2, unsharpAmount: 100 }),
        },
        {
          label: 'High pass',
          onClick: () => void editPixels({ kind: 'preset', preset: 'high-pass' }, 'High pass'),
        },
      ],
    },
    {
      label: 'Distort and lens',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Lens distortion…',
          onClick: () => store.openFilterGallery('lens-distortion', { distortionAmount: 20 }),
        },
        {
          label: 'Color fringing (4 px)…',
          onClick: () => store.openFilterGallery('chromatic-aberration', { aberrationShiftX: 4 }),
        },
        {
          label: 'Ripple',
          onClick: () => void editPixels({ kind: 'preset', preset: 'ripple' }, 'Ripple'),
        },
        {
          label: 'Twirl',
          onClick: () => void editPixels({ kind: 'preset', preset: 'twirl' }, 'Twirl'),
        },
      ],
    },
    {
      label: 'Pixelate',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Mosaic (12 px)…',
          onClick: () => store.openFilterGallery('mosaic', { mosaicSize: 12 }),
        },
        {
          label: 'Color halftone',
          onClick: () => void editPixels({ kind: 'preset', preset: 'halftone' }, 'Color halftone'),
        },
      ],
    },
    {
      label: 'Render',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Clouds',
          onClick: () => void editPixels({ kind: 'preset', preset: 'clouds' }, 'Clouds'),
        },
      ],
    },
    {
      label: 'Stylize',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Glow…',
          onClick: () => store.openFilterGallery('glow', { blurRadius: 8, glowIntensity: 0.5, glowThreshold: 160 }),
        },
        {
          label: 'Find edges',
          onClick: () => void editPixels({ kind: 'preset', preset: 'edge-detect' }, 'Find edges'),
        },
        {
          label: 'Emboss',
          onClick: () => void editPixels({ kind: 'preset', preset: 'emboss' }, 'Emboss'),
        },
        {
          label: 'Solarize',
          onClick: () => void editPixels({ kind: 'preset', preset: 'solarize' }, 'Solarize'),
        },
      ],
    },
    {
      label: 'Noise and restoration',
      disabled: isLayerLocked,
      submenu: [
        {
          label: 'Median (2 px)…',
          onClick: () => store.openFilterGallery('median', { blurRadius: 2 }),
        },
        {
          label: 'Reduce noise…',
          onClick: () => store.openFilterGallery('reduce-noise', { noiseAmount: 5 }),
        },
        {
          label: 'Dust and scratches…',
          onClick: () => store.openFilterGallery('dust-scratches', { blurRadius: 2, dustThreshold: 15 }),
        },
        {
          label: 'Add noise…',
          onClick: () => store.openFilterGallery('noise', { noiseAmount: 25 }),
        },
        {
          label: 'Film grain…',
          onClick: () => store.openFilterGallery('film-grain', { filmGrainAmount: 20 }),
        },
      ],
    },
    { divider: true },
    {
      label: 'Vignette',
      disabled: isLayerLocked,
      onClick: () => void editPixels({ kind: 'preset', preset: 'vignette' }, 'Vignette'),
    },
  ];

  // 7. View Menu
  const viewItems: MenuItem[] = [
    {
      label: 'Zoom in',
      shortcut: 'Ctrl +',
      onClick: () => zoomViewBy(1.25),
    },
    {
      label: 'Zoom out',
      shortcut: 'Ctrl -',
      onClick: () => zoomViewBy(1 / 1.25),
    },
    {
      label: 'Fit on screen',
      shortcut: 'Ctrl 0',
      onClick: () => fitView(),
    },
    {
      label: 'Actual size (100%)',
      shortcut: 'Ctrl 1',
      onClick: () => zoomViewTo(1),
    },
    { divider: true },
    {
      label: store.rulerVisible ? 'Hide rulers' : 'Show rulers',
      shortcut: 'Ctrl R',
      onClick: () => store.toggleRuler(),
    },
    {
      label: store.gridVisible ? 'Hide grid' : 'Show grid',
      onClick: () => store.toggleGrid(),
    },
    { divider: true },
    {
      label: 'Snap to guides',
      checked: store.snapToGuides,
      onClick: () => store.setSnapToGuides(!store.snapToGuides),
    },
    {
      label: 'Clear guides',
      disabled: store.guides.length === 0,
      onClick: () => store.clearGuides(),
    },
    { divider: true },
    {
      label: 'Compare before and after',
      checked: store.beforeAfterMode !== 'off',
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
      label: 'Reset panels',
      onClick: () => {
        store.setRightSidebarTab('layers');
        store.setSidebarOpen(true);
        try {
          window.localStorage.removeItem('photoeditooo:secondary-collapsed');
        } catch {
          // ignore storage errors
        }
        fitView();
      },
    },
  ];

  // 9. More Menu
  const moreItems: MenuItem[] = [
    {
      label: 'Find a command…',
      shortcut: 'Ctrl+K',
      onClick: () => window.dispatchEvent(new CustomEvent('photoeditooo:open-command-palette')),
    },
    { divider: true },
    {
      label: 'Settings…',
      shortcut: 'Ctrl+,',
      onClick: () => {
        store.openModal('settings');
      },
    },
    {
      label: 'Keyboard shortcuts…',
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
    ...(canInstall || showIosHint
      ? [
          {
            label: 'Install as an app…',
            onClick: () => {
              if (canInstall) void promptInstall();
              else notify(IOS_INSTALL_HINT, 'info', 7000);
            },
          },
        ]
      : []),
    {
      label: 'Full screen',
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
          { label: 'Image', submenu: flattenSubmenus(imageItems) },
          { label: 'Layer', submenu: flattenSubmenus(layerItems) },
          { divider: true },
        ]
      : []),

    // 2. Selection
    { label: 'Select all', shortcut: 'Ctrl+A', onClick: () => selectItems[0]?.onClick?.() },
    { label: 'Deselect', shortcut: 'Ctrl+D', onClick: () => selectItems[1]?.onClick?.() },
    { label: 'Invert selection', shortcut: 'Ctrl+Shift+I', onClick: () => selectItems[2]?.onClick?.() },
    {
      label: 'Select sky',
      disabled: !store.hasDocument || !isLayerInspectable || store.aiBusy,
      onClick: () => handleAutoSelect('sky'),
    },
    {
      label: 'Select people',
      disabled: !store.hasDocument || !isLayerInspectable || store.aiBusy,
      onClick: () => handleAutoSelect('people'),
    },
    { divider: true },

    // 3. View & Navigation
    { label: 'Zoom in', shortcut: 'Ctrl +', onClick: () => zoomViewBy(1.25) },
    { label: 'Zoom out', shortcut: 'Ctrl -', onClick: () => zoomViewBy(1 / 1.25) },
    { label: 'Fit on screen', shortcut: 'Ctrl 0', onClick: () => fitView() },
    { label: 'Actual size (100%)', shortcut: 'Ctrl 1', onClick: () => zoomViewTo(1) },
    { label: store.rulerVisible ? 'Hide rulers' : 'Show rulers', onClick: () => store.toggleRuler() },
    { label: store.gridVisible ? 'Hide grid' : 'Show grid', onClick: () => store.toggleGrid() },
    { label: 'Snap to guides', checked: store.snapToGuides, onClick: () => store.setSnapToGuides(!store.snapToGuides) },
    { label: 'Clear guides', disabled: store.guides.length === 0, onClick: () => store.clearGuides() },
    { divider: true },

    // 4. Workspace
    {
      label: 'Reset panels',
      onClick: () => {
        store.setRightSidebarTab('layers');
        store.setSidebarOpen(true);
        try {
          window.localStorage.removeItem('photoeditooo:secondary-collapsed');
        } catch {
          // ignore storage errors
        }
        fitView();
      },
    },
    { divider: true },

    // 5. System / App (includes Find a command…)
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
      className="h-7 max-md:h-11 shrink-0 bg-pea-darkest border-b border-pea-border flex items-center px-1 sm:px-2 select-none relative z-50 overflow-visible justify-between"
    >
      {/* Menu Items - overflow-visible so dropdowns pop down cleanly */}
      <div
        role="menubar"
        aria-label="Main menu"
        className="flex items-center space-x-0.5 overflow-visible flex-1 min-w-0 py-0.5"
      >
        {menus.map((menu, menuIdx) => (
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
            onNavigateMenu={(delta) => {
              const next = menus[(menuIdx + delta + menus.length) % menus.length];
              if (next) setActiveMenu(next.title);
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
            className="flex items-center justify-center p-1 max-md:size-10 rounded-xs text-pea-text hover:text-pea-bright hover:bg-pea-hover border border-transparent hover:border-pea-border transition-colors cursor-pointer"
          >
            <Search className="size-[13px] max-md:size-[18px]" />
          </button>
        </div>


        {/* Account & cloud sync trigger */}
        <button
          type="button"
          onClick={() => {
            try {
              sessionStorage.setItem('photoeditooo:settings-section', 'account');
            } catch {
              // Ignore storage errors
            }
            window.dispatchEvent(new CustomEvent('photoeditooo:settings-section', { detail: 'account' }));
            store.openModal('settings');
          }}
          title={authUser ? `Signed in as ${authUser.email}` : 'Account & cloud sync'}
          aria-label={authUser ? `Account: ${authUser.email}` : 'Account and cloud sync'}
          className="relative flex items-center justify-center p-1 max-md:size-10 rounded-xs text-pea-text hover:text-pea-bright hover:bg-pea-hover border border-transparent hover:border-pea-border transition-colors cursor-pointer"
        >
          <Cloud className="size-[13px] max-md:size-[18px]" />
          {authUser && (
            <span
              aria-hidden="true"
              className="absolute top-0.5 right-0.5 max-md:top-2 max-md:right-2 w-1.5 h-1.5 rounded-full bg-emerald-400"
            />
          )}
        </button>

        {/* On phones Settings is in the More menu */}
        <button
          onClick={() => store.openModal('settings')}
          title="Settings (Ctrl+,)"
          aria-label="Open settings"
          className="max-md:hidden flex items-center justify-center p-1 rounded-xs text-pea-text hover:text-pea-bright hover:bg-pea-hover border border-transparent hover:border-pea-border transition-colors cursor-pointer"
        >
          <Settings size={13} />
        </button>

        {/* Mobile right sidebar toggle: there are no panels without a document */}
        <div className={store.hasDocument ? 'flex items-center md:hidden' : 'hidden'}>
          <button
            onClick={store.toggleSidebar}
            title="Toggle Layers & Panels"
            aria-label="Toggle Layers & Panels"
            aria-expanded={store.isSidebarOpen}
            className={`flex items-center space-x-1.5 px-3 h-9 border rounded-md text-xs cursor-pointer transition-colors ${
              store.isSidebarOpen
                ? 'bg-pea-accent text-pea-onAccent border-pea-accent font-medium shadow-2xs'
                : 'bg-pea-darker hover:bg-pea-hover text-pea-bright border-pea-border'
            }`}
          >
            <Layers size={16} />
            <span className="max-[359px]:hidden">Panels</span>
          </button>
        </div>
      </div>
    </div>
  );
};
