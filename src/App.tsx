import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useEditorStore } from './store/useEditorStore';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { MenuBar } from './components/menubar/MenuBar';
import { ToolOptionsBar } from './components/toolbar/ToolOptionsBar';
import { ToolDock } from './components/tooldock/ToolDock';
import { RightSidebar } from './components/panels/RightSidebar';
import { DocumentViewport } from './components/viewport/DocumentViewport';
import { NewDocumentModal } from './components/modals/NewDocumentModal';
import { AdjustmentsModal } from './components/modals/AdjustmentsModal';
import { CanvasSizeModal } from './components/modals/CanvasSizeModal';
import { ImageSizeModal } from './components/modals/ImageSizeModal';
import { FillModal } from './components/modals/FillModal';
import { KeyboardShortcutsModal } from './components/modals/KeyboardShortcutsModal';
import { ColorPickerModal } from './components/modals/ColorPickerModal';
import { LevelsModal } from './components/modals/LevelsModal';
import { CurvesModal } from './components/modals/CurvesModal';
import { ColorGradingModal } from './components/modals/ColorGradingModal';
import { SelectAndMaskModal } from './components/modals/SelectAndMaskModal';
import { LiquifyModal } from './components/modals/LiquifyModal';
import { LayerStylesModal } from './components/modals/LayerStylesModal';
import { FilterGalleryModal } from './components/modals/FilterGalleryModal';
import { ColorRangeModal } from './components/modals/ColorRangeModal';
import { TextEditorModal } from './components/modals/TextEditorModal';
import { ConfirmDiscardModal } from './components/modals/ConfirmDiscardModal';
import { RecoveryModal } from './components/modals/RecoveryModal';
import { SettingsModal } from './components/modals/SettingsModal';
import { PromptModal } from './components/modals/PromptModal';
import { AboutModal } from './components/modals/AboutModal';
import { StockPhotosModal } from './components/modals/StockPhotosModal';
import { ElementsModal } from './components/modals/ElementsModal';
import { SocialResizerModal } from './components/modals/SocialResizerModal';
import { OpenUrlModal } from './components/modals/OpenUrlModal';
import { ExportModal } from './components/modals/ExportModal';
import { CommandPalette } from './components/palette/CommandPalette';
import { GlobalContextMenu } from './components/contextmenu/GlobalContextMenu';
import { ToastContainer, notify } from './components/common/ToastContainer';
import { ImageLoader } from './core/io/ImageLoader';
import { ImageExporter, ExportFormat } from './core/io/ImageExporter';
import { PsdHandler } from './core/io/PsdHandler';
import { SvgExporter } from './core/io/SvgExporter';
import { ProjectSerializer } from './core/io/ProjectSerializer';
import { TiffEncoder } from './core/io/TiffEncoder';
import { PdfExporter } from './core/io/PdfExporter';
import { downloadBytes } from './core/io/download';
import { Compositor } from './core/Compositor';
import {
  createCanvas,
  drainCanvasWarnings,
  getCanvasLimits,
} from './utils/canvasHelper';
import { autosave, AUTOSAVE_ERROR_EVENT } from './core/io/autosave';
import { AutosaveSnapshot } from './core/io/AutosaveManager';
import { useSettingsStore } from './store/useSettingsStore';
import { filterRunner } from './core/workers/FilterRunner';
import { APP_VERSION } from './config/appInfo';

export const App: React.FC = () => {
  const store = useEditorStore();
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Lets the global paste listener reach the current URL handler without
  // re-binding the listener on every render.
  const openUrlRef = useRef<((url: string) => Promise<void>) | null>(null);
  const settings = useSettingsStore();

  const [recoverySnapshot, setRecoverySnapshot] = useState<AutosaveSnapshot | null>(null);
  const [isRecovering, setIsRecovering] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  /** Surfaces any silent canvas downscale recorded during a load. */
  const reportCanvasWarnings = useCallback(() => {
    for (const warning of drainCanvasWarnings()) {
      notify(warning, 'warn', 9000);
    }
  }, []);

  // Diagnostic: what this browser will actually allow (useful in bug reports).
  useEffect(() => {
    const limits = getCanvasLimits();
    console.info(
      `[canvas] platform=${limits.platform} maxArea=${limits.maxArea}px ` +
        `budget=${Math.round(limits.totalBudgetBytes / (1024 * 1024))}MB`
    );
  }, []);

  // Enable keyboard shortcuts
  useKeyboardShortcuts();

  // Look for an autosaved session left behind by a crash or a closed tab.
  useEffect(() => {
    let cancelled = false;
    void autosave.readSnapshot().then((snapshot) => {
      if (!cancelled && snapshot) setRecoverySnapshot(snapshot);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  // Restore saved workspace preferences once, then keep them in sync when the
  // same toggles are used from the View menu.
  useEffect(() => {
    const saved = useSettingsStore.getState();
    useEditorStore.setState({
      rulerVisible: saved.rulerVisible,
      gridVisible: saved.gridVisible,
      snapToGuides: saved.snapToGuides,
    });

    return useEditorStore.subscribe((state, previous) => {
      if (
        state.rulerVisible !== previous.rulerVisible ||
        state.gridVisible !== previous.gridVisible ||
        state.snapToGuides !== previous.snapToGuides
      ) {
        useSettingsStore.getState().update({
          rulerVisible: state.rulerVisible,
          gridVisible: state.gridVisible,
          snapToGuides: state.snapToGuides,
        });
      }
    });
  }, []);

  // Apply runtime-affecting preferences.
  useEffect(() => {
    filterRunner.setWorkerEnabled(settings.useWorkerForFilters);
  }, [settings.useWorkerForFilters]);

  useEffect(() => {
    const history = useEditorStore.getState().history;
    history.setMaxEntries(settings.historySteps);
    useEditorStore.setState({ historyEntries: history.getEntries() });
  }, [settings.historySteps]);

  // Autosave the live document locally (never uploaded) while it is dirty.
  useEffect(() => {
    autosave.setIntervalMs(settings.autosaveIntervalMs);

    if (!settings.autosaveEnabled) {
      autosave.stop();
    } else {
      autosave.start(() => {
        const state = useEditorStore.getState();
        if (!state.hasDocument || state.layers.length === 0) return null;
        return {
          name: state.document.name,
          width: state.document.width,
          height: state.document.height,
          layers: state.layers,
          activeLayerId: state.activeLayerId,
        };
      });
    }

    const unsubscribe = useEditorStore.subscribe((state, previous) => {
      const documentChanged =
        state.layers !== previous.layers ||
        state.document.width !== previous.document.width ||
        state.document.height !== previous.document.height ||
        state.document.name !== previous.document.name;
      if (documentChanged && state.hasDocument) {
        autosave.markDirty();
      }
    });

    return () => {
      unsubscribe();
      autosave.stop();
    };
  }, [settings.autosaveEnabled, settings.autosaveIntervalMs]);

  // Native warning when closing the tab with unsaved work.
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!useEditorStore.getState().isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // A canvas the browser refuses used to throw inside a click handler and vanish.
  // Now it is explained, and the document is left untouched.
  useEffect(() => {
    const handleFailure = (event: ErrorEvent | PromiseRejectionEvent) => {
      const reason =
        'reason' in event ? (event as PromiseRejectionEvent).reason : (event as ErrorEvent).error;
      const error = reason instanceof Error ? reason : null;
      if (!error) return;
      if (error.name === 'CanvasBudgetError') {
        notify(error.message, 'error', 12000);
        return;
      }
      if (/\(.*\bcanvas\b.*\)/i.test(error.message)) {
        notify(error.message, 'error', 12000);
      }
    };
    window.addEventListener('error', handleFailure);
    window.addEventListener('unhandledrejection', handleFailure);
    return () => {
      window.removeEventListener('error', handleFailure);
      window.removeEventListener('unhandledrejection', handleFailure);
    };
  }, []);

  // Autosave failures used to reach console.warn only, so the user kept
  // believing the document was protected. Surface them once per message.
  useEffect(() => {
    let lastMessage = '';
    const handleAutosaveError = (event: Event) => {
      const message = (event as CustomEvent<{ message?: string }>).detail?.message;
      if (!message || message === lastMessage) return;
      lastMessage = message;
      notify(message, 'warn', 8000);
    };
    window.addEventListener(AUTOSAVE_ERROR_EVENT, handleAutosaveError);
    return () => window.removeEventListener(AUTOSAVE_ERROR_EVENT, handleAutosaveError);
  }, []);

  // Ask the browser not to evict the recovery slot when storage gets tight.
  useEffect(() => {
    void navigator.storage?.persist?.().catch(() => undefined);
  }, []);

  const handleRecoverSession = useCallback(async () => {
    if (!recoverySnapshot) return;
    setIsRecovering(true);
    setRecoveryError(null);
    try {
      const project = await ProjectSerializer.deserialize(recoverySnapshot.projectJson);
      useEditorStore.getState().openDocumentSafe({
        name: project.name,
        width: project.width,
        height: project.height,
        layers: project.layers,
        activeLayerId: project.activeLayerId || project.layers[0]?.id,
      });
      setRecoverySnapshot(null);
      notify('Recovered autosaved session', 'success');
      reportCanvasWarnings();
    } catch (err: any) {
      setRecoveryError(err?.message || 'The autosave snapshot could not be restored.');
    } finally {
      setIsRecovering(false);
    }
  }, [recoverySnapshot]);

  const handleDiscardRecovery = useCallback(() => {
    void autosave.clear();
    setRecoverySnapshot(null);
  }, []);

  // Suppress native browser context menu globally (Photopea desktop standard)
  useEffect(() => {
    const handleContextMenu = (e: MouseEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement
      ) {
        return;
      }
      e.preventDefault();
    };
    window.addEventListener('contextmenu', handleContextMenu, { capture: true });
    return () => window.removeEventListener('contextmenu', handleContextMenu, { capture: true });
  }, []);

  // Global clipboard paste support (Ctrl+V) - Photopea standard
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;

      let handledImage = false;
      for (let i = 0; i < items.length; i++) {
        if (items[i].type.startsWith('image/')) {
          const file = items[i].getAsFile();
          if (file) {
            e.preventDefault();
            await processIncomingFile(file);
            handledImage = true;
            break;
          }
        }
      }
      if (handledImage) return;

      // Clipboard held an image *address* (not pixels). Load it through the URL
      // pipeline — hosts that block CORS are handled by our own relay.
      const text = (e.clipboardData?.getData('text') || '').trim();
      if (!text || /\s/.test(text) || !/^https?:/i.test(text)) return;
      const asUrl = ImageLoader.normalizeUrlInput(text);
      if (!asUrl) return;
      e.preventDefault();
      await openUrlRef.current?.(asUrl);
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, []);

  // Handle opening file (Image, PSD, JSON)
  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    await processIncomingFile(file);
    e.target.value = '';
  };

  const processIncomingFile = async (file: File) => {
    const executeLoad = async () => {
      try {
        const fileName = file.name.toLowerCase();

        // 1. PSD format
        if (fileName.endsWith('.psd')) {
          const buffer = await file.arrayBuffer();
          const parsed = await PsdHandler.parsePsd(buffer);

          store.openDocumentSafe({
            name: file.name,
            width: parsed.width,
            height: parsed.height,
            layers: parsed.layers,
            activeLayerId: parsed.layers[0]?.id,
          });
          notify(`Loaded PSD: ${file.name}`, 'success');
          for (const warning of parsed.warnings) {
            notify(warning, 'warn', 7000);
          }
          reportCanvasWarnings();
          return;
        }

        // 2. Project JSON format
        if (fileName.endsWith('.json') || fileName.endsWith('.photoeditooo')) {
          const text = await file.text();
          const project = await ProjectSerializer.deserialize(text);

          store.openDocumentSafe({
            name: project.name,
            width: project.width,
            height: project.height,
            layers: project.layers,
            activeLayerId: project.activeLayerId || project.layers[0]?.id,
          });
          notify(`Loaded Project: ${project.name}`, 'success');
          reportCanvasWarnings();
          return;
        }

        // 3. Standard Raster Image (PNG, JPG, WEBP, SVG)
        const layer = await ImageLoader.loadFileToLayer(file);
        store.openDocumentSafe({
          name: file.name,
          width: layer.width,
          height: layer.height,
          layers: [layer],
          activeLayerId: layer.id,
        });
        notify(`Loaded Image: ${file.name}`, 'success');
        reportCanvasWarnings();
      } catch (err: any) {
        console.error('Failed to load file:', err);
        notify('Could not open file: ' + (err?.message || 'Unsupported format'), 'error');
      }
    };

    if (store.hasDocument && store.isDirty) {
      store.requestDiscardConfirmation(
        () => {
          executeLoad();
        },
        `Document "${store.document.name}" has unsaved changes. Opening "${file.name}" will replace your current workspace.`,
        'Open File'
      );
    } else {
      await executeLoad();
    }
  };

  const handleOpenUrl = async (url: string) => {
    const parsedName = url.split('/').pop()?.split('?')[0] || 'url-image';

    const applyLayer = (layer: Awaited<ReturnType<typeof ImageLoader.loadUrlToLayer>>) => {
      store.openDocumentSafe({
        name: parsedName,
        width: layer.width,
        height: layer.height,
        layers: [layer],
        activeLayerId: layer.id,
      });
      notify(`Loaded image from URL: ${parsedName}`, 'success');
      reportCanvasWarnings();
    };

    const executeOpenUrl = async () => {
      try {
        const layer = await ImageLoader.loadUrlToLayer(url, parsedName);
        applyLayer(layer);
      } catch (err: any) {
        console.error('Failed to load URL image:', err);
        const msg = String(err?.message || '');
        if (/bot protection|only answers a real browser|requires browser/i.test(msg)) {
          notify(
            'Host blocked automated download. Right-click the photo, choose "Copy image" (Ctrl+V), or search Stock Photos!',
            'warn',
            8000
          );
        } else {
          notify('Could not load image from URL: ' + (err.message || 'CORS or network error'), 'error');
        }
        throw err;
      }
    };

    if (store.hasDocument && store.isDirty) {
      store.requestDiscardConfirmation(
        () => {
          void executeOpenUrl();
        },
        `Document "${store.document.name}" has unsaved changes. Opening from URL will replace your current workspace.`,
        'Open Image from URL'
      );
    } else {
      await executeOpenUrl();
    }
  };
  openUrlRef.current = handleOpenUrl;

  // Handle Export / Save
  const handleSaveFile = async (
    format: 'png' | 'jpeg' | 'webp' | 'svg' | 'psd' | 'json' | 'tiff' | 'pdf'
  ) => {
    const { document: doc, layers } = store;
    const baseName = doc.name.replace(/\.[^/.]+$/, '');

    try {
      if (format === 'psd') {
        const warnings = PsdHandler.exportPsd(baseName, doc.width, doc.height, layers);
        for (const warning of warnings) {
          notify(warning, 'warn', 7000);
        }
      } else if (format === 'svg') {
        const warnings = SvgExporter.download(layers, doc.width, doc.height, baseName);
        for (const warning of warnings) {
          notify(warning, 'warn', 7000);
        }
      } else if (format === 'tiff' || format === 'pdf') {
        // Print formats: flatten the composite, then encode at 300 DPI.
        const exportCanvas = createCanvas(doc.width, doc.height);
        const exportCtx = exportCanvas.getContext('2d');
        if (!exportCtx) throw new Error('Could not create the export canvas');
        Compositor.compositeLayers(layers, exportCtx, doc.width, doc.height);

        const software = `PhotoEditooo ${APP_VERSION}`;
        if (format === 'tiff') {
          const bytes = TiffEncoder.encodeCanvas(exportCanvas, { dpi: 300, software });
          downloadBytes(bytes, `${baseName}.tiff`, 'image/tiff');
        } else {
          const bytes = await PdfExporter.encodeCanvas(exportCanvas, {
            dpi: 300,
            title: baseName,
            software,
          });
          downloadBytes(bytes, `${baseName}.pdf`, 'application/pdf');
        }
      } else if (format === 'json') {
        ProjectSerializer.downloadProject({
          name: baseName,
          width: doc.width,
          height: doc.height,
          layers,
          activeLayerId: store.activeLayerId,
        });
      } else {
        await ImageExporter.downloadImage(layers, doc.width, doc.height, baseName, format as ExportFormat);
      }
      store.setDirty(false);
      // Keep the crash-recovery slot: exporting is not a guarantee that the tab
      // survives the next minute, and the snapshot is the only copy of unsaved work.
      notify(`Exported successfully as ${format.toUpperCase()}`, 'success');
    } catch (err: any) {
      console.error('Export error:', err);
      notify(`Export failed: ${err?.message || 'Unknown error'}`, 'error');
    }
  };

  // Drag and drop file support
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) {
      await processIncomingFile(file);
    }
  };

  return (
    <div
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className="flex flex-col app-shell w-screen overflow-hidden bg-pea-darkest select-none font-sans"
    >
      {/* Hidden file input for open menu */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept="image/*,.psd,.json,.photoeditooo"
        className="hidden"
      />

      {/* Top Menu Bar */}
      <MenuBar
        onOpenFile={() => fileInputRef.current?.click()}
        onSaveFile={handleSaveFile}
        onOpenUrl={handleOpenUrl}
      />

      {/* Contextual Tool Options Bar */}
      <ToolOptionsBar />

      {/* Main Workspace: Left Tool Dock, Central Canvas / Welcome Screen, Right Panels */}
      <div className="flex-1 flex overflow-hidden relative">
        <ToolDock />
        <DocumentViewport
          onOpenFile={() => fileInputRef.current?.click()}
          onOpenUrl={handleOpenUrl}
        />
        <RightSidebar />
      </div>

      {/* Bottom Status Bar */}
      <div className="h-5 bg-pea-darker border-t border-pea-border flex items-center justify-between px-3 text-[10px] text-pea-text/75 select-none">
        <div className="flex items-center space-x-3 font-mono">
          <span>{store.hasDocument ? `${store.document.width} × ${store.document.height} px` : 'PhotoEditooo'}</span>
          <span className="text-pea-border">|</span>
          <span>{store.hasDocument ? `${Math.round(store.zoom * 100)}%` : 'Ready'}</span>
          <span className="text-pea-border">|</span>
          <span>{store.activeChannel === 'rgb' ? 'RGB' : store.activeChannel.toUpperCase()} / 8-bit</span>
        </div>
        <div className="flex items-center space-x-3 text-[10px]">
          <a
            href="https://github.com/shaswatxd"
            target="_blank"
            rel="noopener noreferrer"
            className="text-pea-accent hover:underline flex items-center gap-1 font-medium"
          >
            Developed by ShaswatCrafts
          </a>
          <span className="text-pea-border">|</span>
          <a
            href="https://github.com/shaswatxd"
            target="_blank"
            rel="noopener noreferrer"
            title="GitHub Repository"
            className="text-pea-text/70 hover:text-pea-bright flex items-center gap-1"
          >
            <svg className="w-3 h-3" viewBox="0 0 24 24" fill="currentColor">
              <path fillRule="evenodd" clipRule="evenodd" d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
            </svg>
            <span>GitHub</span>
          </a>
        </div>
      </div>

      {/* Floating Dialog Modals */}
      <NewDocumentModal />
      <AdjustmentsModal />
      <LevelsModal />
      <CurvesModal />
      <ColorGradingModal />
      <SelectAndMaskModal />
      <LiquifyModal />
      <CanvasSizeModal />
      <ImageSizeModal />
      <FillModal />
      <KeyboardShortcutsModal />
      <ColorPickerModal />
      <LayerStylesModal />
      <FilterGalleryModal />
      <ColorRangeModal />
      <TextEditorModal />
      <ConfirmDiscardModal />
      <PromptModal />
      <AboutModal />
      <StockPhotosModal />
      <ElementsModal />
      <SocialResizerModal />
      <OpenUrlModal onOpenUrl={handleOpenUrl} onOpenFile={() => fileInputRef.current?.click()} />
      <RecoveryModal
        snapshot={recoverySnapshot}
        isRecovering={isRecovering}
        error={recoveryError}
        onRecover={() => void handleRecoverSession()}
        onDiscard={handleDiscardRecovery}
      />
      <SettingsModal />
      <ExportModal />
      <GlobalContextMenu />
      <CommandPalette />
      <ToastContainer />
    </div>
  );
};
