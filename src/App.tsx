import React, { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useEditorStore } from './store/useEditorStore';
import { useIsPhone } from './hooks/useIsPhone';
import { requireAccount, savingNeedsAccount } from './store/accountGate';
import { runResume, takeResume } from './store/signInResume';
import { SignInModal } from './components/modals/SignInModal';
import { usePhoneStart, type StartAction } from './components/phone/phoneStart';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useActiveDialogFocusTrap } from './hooks/useDialogFocusTrap';
import { useDialogMotion } from './hooks/useDialogMotion';
import { registerPwaFileLaunchConsumer, usePwaInstall } from './hooks/usePwaInstall';
import { TOOL_INFO } from './config/toolInfo';
import { ToastContainer, notify } from './components/common/ToastContainer';
import { TooltipLayer } from './components/common/TooltipLayer';
import { GlobalContextMenu } from './components/contextmenu/GlobalContextMenu';
import { ConfirmDiscardModal } from './components/modals/ConfirmDiscardModal';
import { PromptModal } from './components/modals/PromptModal';
import { NewDocumentModal } from './components/modals/NewDocumentModal';

const MenuBar = retryableLazy(() =>
  import('./components/menubar/MenuBar').then((m) => ({ default: m.MenuBar }))
);
const loadToolOptionsBar = () =>
  import('./components/toolbar/ToolOptionsBar').then((m) => ({ default: m.ToolOptionsBar }));
const ToolOptionsBar = retryableLazy(loadToolOptionsBar);
const ToolDock = retryableLazy(() =>
  import('./components/tooldock/ToolDock').then((m) => ({ default: m.ToolDock }))
);
const PhoneToolbar = retryableLazy(() =>
  import('./components/phone/PhoneToolbar').then((m) => ({
    default: m.PhoneToolbar,
  }))
);
const loadRightSidebar = () =>
  import('./components/panels/RightSidebar').then((m) => ({ default: m.RightSidebar }));
const RightSidebar = retryableLazy(loadRightSidebar);
const DocumentViewport = retryableLazy(() =>
  import('./components/viewport/DocumentViewport').then((m) => ({ default: m.DocumentViewport }))
);
const CommandPalette = retryableLazy(() =>
  import('./components/palette/CommandPalette').then((m) => ({ default: m.CommandPalette }))
);
import { logger, getErrorMessage } from './utils/logger';
import {
  OperationProgressOverlay,
  StatusBarProgress,
} from './components/common/OperationProgressOverlay';
import { runWithProgress } from './store/useProgressStore';
import { ImageLoader } from './core/io/ImageLoader';
import { setGpuFiltersEnabled } from './core/gpu/gpuFilters';
import { layerNameFromUrl } from './core/io/urlInput';
import { EXTRA_IMAGE_EXTENSION, IMAGE_FILE_ACCEPT } from './core/io/imageFormats';
import { DEFAULT_PDF_DPI, isPdfFile } from './core/io/pdfPages';
import type { OpenedPdf } from './core/io/pdfImport';
import { PdfPagePickerModal } from './components/modals/PdfPagePickerModal';
import { ImageExporter, ExportFormat } from './core/io/ImageExporter';
import { ProjectSerializer } from './core/io/ProjectSerializer';
import { makeThumbnail } from './utils/thumbnail';
import { restoreCustomFonts } from './utils/customFonts';
import { downloadBytes } from './core/io/download';
import { Compositor } from './core/Compositor';
import {
  createCanvas,
  drainCanvasWarnings,
  isMobileOrTouchDevice,
} from './utils/canvasHelper';
import { autosave, AUTOSAVE_ERROR_EVENT } from './core/io/autosave';
import { AutosaveSnapshot } from './core/io/AutosaveManager';
import { useSettingsStore } from './store/useSettingsStore';
import { useAuthStore } from './store/useAuthStore';
import { filterRunner } from './core/workers/FilterRunner';
import { APP_VERSION } from './config/appInfo';
import { isUnloadPromptSuppressed, loadAhead } from './utils/staleBuild';
import { fitView, zoomViewBy } from './components/viewport/viewAnimation';
import { startFirstTimeTips } from './components/common/firstTimeTips';
import { ModalLoading } from './components/common/ModalLoading';
import { ModalLoadBoundary } from './components/common/ModalLoadBoundary';
import { retryableLazy, resetPendingLoads } from './utils/retryableLazy';

const AdjustmentsModal = retryableLazy(() =>
  import('./components/modals/AdjustmentsModal').then((m) => ({ default: m.AdjustmentsModal }))
);
const DetailEnhanceModal = retryableLazy(() =>
  import('./components/modals/DetailEnhanceModal').then((m) => ({ default: m.DetailEnhanceModal }))
);
const WatermarkModal = retryableLazy(() =>
  import('./components/modals/WatermarkModal').then((m) => ({ default: m.WatermarkModal }))
);
const TextureModal = retryableLazy(() =>
  import('./components/modals/TextureModal').then((m) => ({ default: m.TextureModal }))
);
const ColorMatchLutModal = retryableLazy(() =>
  import('./components/modals/ColorMatchLutModal').then((m) => ({ default: m.ColorMatchLutModal }))
);
const PuppetWarpModal = retryableLazy(() =>
  import('./components/modals/PuppetWarpModal').then((m) => ({ default: m.PuppetWarpModal }))
);
const RawDevelopModal = retryableLazy(() =>
  import('./components/modals/RawDevelopModal').then((m) => ({ default: m.RawDevelopModal }))
);
const PortraitRetouchModal = retryableLazy(() =>
  import('./components/modals/PortraitRetouchModal').then((m) => ({ default: m.PortraitRetouchModal }))
);
const DepthBlurModal = retryableLazy(() =>
  import('./components/modals/DepthBlurModal').then((m) => ({ default: m.DepthBlurModal }))
);
const SmartUpscaleModal = retryableLazy(() =>
  import('./components/modals/SmartUpscaleModal').then((m) => ({ default: m.SmartUpscaleModal }))
);
const BackgroundStudioModal = retryableLazy(() =>
  import('./components/modals/BackgroundStudioModal').then((m) => ({
    default: m.BackgroundStudioModal,
  }))
);
const BatchProcessModal = retryableLazy(() =>
  import('./components/modals/BatchProcessModal').then((m) => ({ default: m.BatchProcessModal }))
);
const StickersModal = retryableLazy(() =>
  import('./components/modals/StickersModal').then((m) => ({ default: m.StickersModal }))
);
const StraightenModal = retryableLazy(() =>
  import('./components/modals/StraightenModal').then((m) => ({ default: m.StraightenModal }))
);
const PerspectiveModal = retryableLazy(() =>
  import('./components/modals/PerspectiveModal').then((m) => ({ default: m.PerspectiveModal }))
);
const CanvasSizeModal = retryableLazy(() =>
  import('./components/modals/CanvasSizeModal').then((m) => ({ default: m.CanvasSizeModal }))
);
const ImageSizeModal = retryableLazy(() =>
  import('./components/modals/ImageSizeModal').then((m) => ({ default: m.ImageSizeModal }))
);
const FillModal = retryableLazy(() =>
  import('./components/modals/FillModal').then((m) => ({ default: m.FillModal }))
);
const KeyboardShortcutsModal = retryableLazy(() =>
  import('./components/modals/KeyboardShortcutsModal').then((m) => ({
    default: m.KeyboardShortcutsModal,
  }))
);
const ColorPickerModal = retryableLazy(() =>
  import('./components/modals/ColorPickerModal').then((m) => ({ default: m.ColorPickerModal }))
);
const LevelsModal = retryableLazy(() =>
  import('./components/modals/LevelsModal').then((m) => ({ default: m.LevelsModal }))
);
const CurvesModal = retryableLazy(() =>
  import('./components/modals/CurvesModal').then((m) => ({ default: m.CurvesModal }))
);
const LooksModal = retryableLazy(() =>
  import('./components/modals/LooksModal').then((m) => ({ default: m.LooksModal }))
);
const ColorGradingModal = retryableLazy(() =>
  import('./components/modals/ColorGradingModal').then((m) => ({ default: m.ColorGradingModal }))
);
const SelectAndMaskModal = retryableLazy(() =>
  import('./components/modals/SelectAndMaskModal').then((m) => ({ default: m.SelectAndMaskModal }))
);
const LiquifyModal = retryableLazy(() =>
  import('./components/modals/LiquifyModal').then((m) => ({ default: m.LiquifyModal }))
);
const LayerStylesModal = retryableLazy(() =>
  import('./components/modals/LayerStylesModal').then((m) => ({ default: m.LayerStylesModal }))
);
const FilterGalleryModal = retryableLazy(() =>
  import('./components/modals/FilterGalleryModal').then((m) => ({ default: m.FilterGalleryModal }))
);
const ColorRangeModal = retryableLazy(() =>
  import('./components/modals/ColorRangeModal').then((m) => ({ default: m.ColorRangeModal }))
);
const TextEditorModal = retryableLazy(() =>
  import('./components/modals/TextEditorModal').then((m) => ({ default: m.TextEditorModal }))
);
const RecoveryModal = retryableLazy(() =>
  import('./components/modals/RecoveryModal').then((m) => ({ default: m.RecoveryModal }))
);
const SettingsModal = retryableLazy(() =>
  import('./components/modals/SettingsModal').then((m) => ({ default: m.SettingsModal }))
);
const CreditsModal = retryableLazy(() =>
  import('./components/modals/CreditsModal').then((m) => ({ default: m.CreditsModal }))
);
const AboutModal = retryableLazy(() =>
  import('./components/modals/AboutModal').then((m) => ({ default: m.AboutModal }))
);
const loadStockPhotosModal = () =>
  import('./components/modals/StockPhotosModal').then((m) => ({ default: m.StockPhotosModal }));
const loadOpenUrlModal = () =>
  import('./components/modals/OpenUrlModal').then((m) => ({ default: m.OpenUrlModal }));

const StockPhotosModal = retryableLazy(loadStockPhotosModal);
const SocialResizerModal = retryableLazy(() =>
  import('./components/modals/SocialResizerModal').then((m) => ({ default: m.SocialResizerModal }))
);
const OpenUrlModal = retryableLazy(loadOpenUrlModal);
const ExportModal = retryableLazy(() =>
  import('./components/modals/ExportModal').then((m) => ({ default: m.ExportModal }))
);

export const App: React.FC = () => {
  const hasDocument = useEditorStore((s) => s.hasDocument);
  const docWidth = useEditorStore((s) => s.document.width);
  const docHeight = useEditorStore((s) => s.document.height);
  const zoom = useEditorStore((s) => s.zoom);
  const activeChannel = useEditorStore((s) => s.activeChannel);
  const isPhone = useIsPhone();
  const isWelcomeScreen = useEditorStore((s) => s.isWelcomeScreen);
  const isTransforming = useEditorStore((s) => s.transformState.active);
  const activeTool = useEditorStore((s) => s.activeTool);
  const modalOpen = useEditorStore((s) => s.modalOpen);
  const colorPickerOpen = useEditorStore((s) => s.colorPickerOpen);
  const discardOpen = useEditorStore((s) => Boolean(s.discardConfirmation?.isOpen));
  const promptOpen = useEditorStore((s) => Boolean(s.promptModal?.isOpen));
  const contextMenuOpen = useEditorStore((s) => Boolean(s.contextMenu));
  const useWorkerForFilters = useSettingsStore((s) => s.useWorkerForFilters);
  const useGpuForFilters = useSettingsStore((s) => s.useGpuForFilters);
  const historySteps = useSettingsStore((s) => s.historySteps);
  const autosaveEnabled = useSettingsStore((s) => s.autosaveEnabled);
  const autosaveIntervalMs = useSettingsStore((s) => s.autosaveIntervalMs);
  const motionPreference = useSettingsStore((s) => s.motionPreference);
  const fileInputRef = useRef<HTMLInputElement>(null);
  // Lets the global paste listener reach the current URL handler without
  // re-binding the listener on every render.
  const openUrlRef = useRef<((url: string) => Promise<void>) | null>(null);
  const processFileRef = useRef<((file: File) => Promise<void>) | null>(null);
  const { isOnline } = usePwaInstall();
  useDialogMotion();
  useActiveDialogFocusTrap();

  useEffect(() => {
    registerPwaFileLaunchConsumer((file) => processFileRef.current?.(file));
  }, []);

  // Closes whichever window is still downloading (see ModalLoading).
  const cancelLoadingModal = useCallback(() => {
    // A download still running when cancelled starts over next time.
    resetPendingLoads();
    const st = useEditorStore.getState();
    if (st.modalOpen) st.openModal(null);
    if (st.colorPickerOpen) st.closeColorPicker();
  }, []);

  // One-time hints about easy-to-miss tool options.
  useEffect(() => startFirstTimeTips(), []);

  const [recoverySnapshot, setRecoverySnapshot] = useState<AutosaveSnapshot | null>(null);
  /** A PDF with several pages, waiting for the user to pick one. */
  const [pendingPdf, setPendingPdf] = useState<OpenedPdf | null>(null);
  const [isRecovering, setIsRecovering] = useState(false);
  const [recoveryError, setRecoveryError] = useState<string | null>(null);

  /** Surfaces any silent canvas downscale recorded during a load. */
  const reportCanvasWarnings = useCallback(() => {
    for (const warning of drainCanvasWarnings()) {
      notify(warning, 'warn', 9000);
    }
  }, []);

  // Enable keyboard shortcuts

  // Quietly preload welcome-screen modals on idle so first tap opens instantly on mobile.
  // Uploaded fonts must be registered before any text layer is edited.
  useEffect(() => {
    void restoreCustomFonts();
  }, []);

  // Initialize optional Supabase auth & cloud sync (no-op if env keys are unset).
  useEffect(() => {
    return useAuthStore.getState().initAuth();
  }, []);

  useEffect(() => {
    const preload = () => {
      // Needed as soon as a photo opens; without them the tools have no settings.
      void loadAhead(loadToolOptionsBar);
      void loadAhead(loadRightSidebar);
      void loadAhead(loadStockPhotosModal);
      void loadAhead(loadOpenUrlModal);
    };
    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === 'function') {
      const id = w.requestIdleCallback(preload, { timeout: 1500 });
      return () => w.cancelIdleCallback?.(id);
    }
    const timer = window.setTimeout(preload, 1200);
    return () => window.clearTimeout(timer);
  }, []);

  // Look for an autosaved session left behind by a crash or a closed tab.
  useEffect(() => {
    let cancelled = false;
    void autosave.readSnapshot().then((snapshot) => {
      if (cancelled) return;
      // Back from signing in: the photo reopens by itself, and what was asked for starts.
      const back = takeResume();
      if (!snapshot) return;
      if (!back) setRecoverySnapshot(snapshot);
      else void restoreRef.current(snapshot).then((ok) => (ok ? runResume(back.resume) : setRecoverySnapshot(snapshot)));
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
      toolOptions: {
        ...useEditorStore.getState().toolOptions,
        brushSize: saved.defaultBrushSize,
      },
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
    filterRunner.setWorkerEnabled(useWorkerForFilters);
  }, [useWorkerForFilters]);

  useEffect(() => {
    setGpuFiltersEnabled(useGpuForFilters);
  }, [useGpuForFilters]);

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.dataset.motion = motionPreference;
    }
  }, [motionPreference]);

  useEffect(() => {
    const history = useEditorStore.getState().history;
    history.setMaxEntries(historySteps);
    useEditorStore.setState({ historyEntries: history.getEntries() });
  }, [historySteps]);

  // Autosave the live document locally (never uploaded) while it is dirty.
  useEffect(() => {
    autosave.setIntervalMs(autosaveIntervalMs);

    if (!autosaveEnabled) {
      autosave.stop();
    } else {
      autosave.start(() => {
        const state = useEditorStore.getState();
        if (!state.hasDocument || state.layers.length === 0) return null;
        return {
          documentId: state.document.id,
          makeThumbnail: () => makeThumbnail(state.layers, state.document.width, state.document.height),
          name: state.document.name,
          width: state.document.width,
          height: state.document.height,
          layers: state.layers,
          activeLayerId: state.activeLayerId,
          selection: state.selectionMask.hasSelection()
            ? state.selectionMask.getMaskData(state.document.width, state.document.height)
            : null,
          savedSelections: state.savedSelections,
        };
      });
    }

    const unsubscribe = useEditorStore.subscribe((state, previous) => {
      const documentChanged =
        state.layers !== previous.layers ||
        state.document.width !== previous.document.width ||
        state.document.height !== previous.document.height ||
        state.document.name !== previous.document.name ||
        state.historyEntries !== previous.historyEntries ||
        state.savedSelections !== previous.savedSelections;
      if (documentChanged && state.hasDocument) {
        autosave.markDirty();
      }
    });

    return () => {
      unsubscribe();
      autosave.stop();
    };
  }, [autosaveEnabled, autosaveIntervalMs]);

  // Native warning when closing the tab with unsaved work.
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!useEditorStore.getState().isDirty || isUnloadPromptSuppressed()) return;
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

  const restoreSession = useCallback(async (snapshot: AutosaveSnapshot): Promise<boolean> => {
    setIsRecovering(true);
    setRecoveryError(null);
    try {
      const project = await ProjectSerializer.deserialize(snapshot.projectJson);
      useEditorStore.getState().openDocumentSafe({
        name: project.name,
        width: project.width,
        height: project.height,
        layers: project.layers,
        activeLayerId: project.activeLayerId || project.layers[0]?.id,
        selection: project.selection,
        savedSelections: project.savedSelections,
      });
      setRecoverySnapshot(null);
      notify('Recovered autosaved session', 'success');
      reportCanvasWarnings();
      return true;
    } catch (err: unknown) {
      setRecoveryError(getErrorMessage(err, 'The autosave snapshot could not be restored.'));
      return false;
    } finally {
      setIsRecovering(false);
    }
  }, [reportCanvasWarnings]);
  const restoreRef = useRef(restoreSession);

  const handleRecoverSession = useCallback(async () => {
    if (recoverySnapshot) await restoreSession(recoverySnapshot);
  }, [recoverySnapshot, restoreSession]);

  // Signed in with a photo open: AI tools are likely next, so they are made ready while nothing else loads.
  const readyForAi = useAuthStore((s) => s.user !== null) && hasDocument;
  useEffect(() => {
    if (!readyForAi) return;
    const timer = window.setTimeout(() => void import('./core/ai/warmUp').then((m) => m.warmUpAi()).catch(() => undefined), 2500);
    return () => window.clearTimeout(timer);
  }, [readyForAi]);

  const handleDiscardRecovery = useCallback(() => {
    void autosave.clear();
    setRecoverySnapshot(null);
  }, []);

  // Suppress native browser context menu globally in the editor workspace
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

  // Global clipboard paste support (Ctrl+V)
  useEffect(() => {
    const handlePaste = async (e: ClipboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      const items = e.clipboardData?.items;
      if (!items) return;

      let handledImage = false;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind !== 'file') continue;
        const file = item.getAsFile();
        // Copied HEIC and TIFF files often arrive with no image type, only a name.
        if (item.type.startsWith('image/') || item.type === 'application/pdf' || (file && EXTRA_IMAGE_EXTENSION.test(file.name))) {
          if (file) {
            e.preventDefault();
            await processFileRef.current?.(file);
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
  const triggerOpenFile = useCallback(() => {
    const input = fileInputRef.current;
    if (!input) return;
    input.value = '';
    input.click();
  }, []);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    try {
      await processIncomingFile(file);
    } finally {
      input.value = '';
    }
  };

  /** Renders one page of an opened PDF into a new document, then lets the PDF go. */
  const openPdfPage = async (pdf: OpenedPdf, pageNumber: number, dpi: number) => {
    try {
      await runWithProgress(
        { label: 'Opening PDF', detail: `Drawing page ${pageNumber}…`, percent: 20, completeDetail: 'Document ready' },
        async ({ report }) => {
          const { layer, reduced } = await pdf.renderPage(pageNumber, dpi);
          report(90, 'Loading workspace…');
          useEditorStore.getState().openDocumentSafe({
            name: layer.name,
            width: layer.width,
            height: layer.height,
            layers: [layer],
            activeLayerId: layer.id,
          });
          notify(`Opened page ${pageNumber} of ${pdf.fileName}`, 'success');
          if (reduced) notify('The page was made smaller to fit what this device can edit.', 'warn', 7000);
          reportCanvasWarnings();
        }
      );
    } catch (err: unknown) {
      logger.error('io', 'Failed to render PDF page', err);
      notify('Could not open the PDF page: ' + getErrorMessage(err, 'Unknown error'), 'error');
    } finally {
      void pdf.close().catch(() => undefined);
    }
  };

  /** One page opens at once; for more, the user picks the page first. */
  const openPdfFile = async (file: File) => {
    let pdf: OpenedPdf | null = null;
    try {
      await runWithProgress(
        { label: 'Opening PDF', detail: `Reading ${file.name}…`, percent: 15, completeDetail: 'PDF ready' },
        async ({ report }) => {
          const { openPdf } = await import('./core/io/pdfImport');
          report(50, 'Reading pages…');
          pdf = await openPdf(file);
        }
      );
    } catch (err: unknown) {
      logger.error('io', 'Failed to open PDF', err);
      notify('Could not open the PDF: ' + getErrorMessage(err, 'Unknown error'), 'error');
      return;
    }
    const opened = pdf as OpenedPdf | null;
    if (!opened) return;
    if (opened.pageCount === 1) await openPdfPage(opened, 1, DEFAULT_PDF_DPI);
    else setPendingPdf(opened);
  };

  const processIncomingFile = async (file: File) => {
    if (await isPdfFile(file).catch(() => false)) {
      await openPdfFile(file);
      return;
    }
    const executeLoad = async () => {
      const fileName = file.name.toLowerCase();
      const label = fileName.endsWith('.psd')
        ? 'Opening PSD Document'
        : fileName.endsWith('.json') || fileName.endsWith('.photoeditooo')
        ? 'Opening Project'
        : 'Opening Image';

      try {
        await runWithProgress(
          {
            label,
            detail: `Reading ${file.name}…`,
            percent: 15,
            completeDetail: 'Document ready',
          },
          async ({ report, reportAndYield }) => {
            // 1. PSD format
            if (fileName.endsWith('.psd')) {
              const [{ PsdHandler }, buffer] = await Promise.all([
                import('./core/io/PsdHandler'),
                file.arrayBuffer(),
              ]);
              await reportAndYield(55, 'Parsing PSD layers & masks…');
              const parsed = await PsdHandler.parsePsd(buffer);
              report(90, 'Loading workspace…');

              useEditorStore.getState().openDocumentSafe({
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
              await reportAndYield(55, 'Deserializing layers…');
              const project = await ProjectSerializer.deserialize(text);
              report(90, 'Loading workspace…');

              useEditorStore.getState().openDocumentSafe({
                name: project.name,
                width: project.width,
                height: project.height,
                layers: project.layers,
                activeLayerId: project.activeLayerId || project.layers[0]?.id,
                selection: project.selection,
                savedSelections: project.savedSelections,
              });
              notify(`Loaded Project: ${project.name}`, 'success');
              reportCanvasWarnings();
              return;
            }

            // 3. Standard Raster Image (PNG, JPG, WEBP, SVG, HEIC, TIFF)
            report(45, 'Decoding image pixels…');
            const layer = await ImageLoader.loadFileToLayer(file);
            report(90, 'Loading workspace…');
            useEditorStore.getState().openDocumentSafe({
              name: file.name,
              width: layer.width,
              height: layer.height,
              layers: [layer],
              activeLayerId: layer.id,
            });
            notify(`Loaded Image: ${file.name}`, 'success');
            reportCanvasWarnings();
          }
        );
      } catch (err: unknown) {
        logger.error('io', 'Failed to load file', err);
        notify('Could not open file: ' + getErrorMessage(err, 'Unsupported format'), 'error');
      }
    };

    // Opens in a new tab; open documents stay as they are.
    await executeLoad();
  };

  const handleOpenUrl = async (url: string) => {
    const parsedName = layerNameFromUrl(url);

    const applyLayer = (layer: Awaited<ReturnType<typeof ImageLoader.loadUrlToLayer>>) => {
      useEditorStore.getState().openDocumentSafe({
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
        await runWithProgress(
          {
            label: 'Loading Image from URL',
            detail: `Fetching ${parsedName}…`,
            percent: null,
            completeDetail: 'Image loaded',
          },
          async ({ report }) => {
            const layer = await ImageLoader.loadUrlToLayer(url, parsedName);
            report(92, 'Opening document…');
            applyLayer(layer);
          }
        );
      } catch (err: unknown) {
        logger.error('io', 'Failed to load URL image', err);
        const msg = getErrorMessage(err, '');
        if (/bot protection|only answers a real browser|requires browser/i.test(msg)) {
          notify(
            'Host blocked automated download. Right-click the photo, choose "Copy image" (Ctrl+V), or search Stock Photos.',
            'warn',
            8000
          );
        } else {
          notify('Could not load image from URL: ' + (msg || 'CORS or network error'), 'error');
        }
        throw err;
      }
    };

    // Opens in a new tab; open documents stay as they are.
    await executeOpenUrl();
  };
  openUrlRef.current = handleOpenUrl;
  processFileRef.current = processIncomingFile;

  /** Opens a file chosen on the start screen, then the tool whose tile was tapped. */
  const openFromStart = async (file: File, start?: StartAction) => {
    const before = useEditorStore.getState().activeDocumentId;
    await processIncomingFile(file);
    // Still the same document when the file could not be opened, or a PDF page is yet to be chosen.
    if (start && useEditorStore.getState().activeDocumentId !== before) usePhoneStart.setState({ waiting: start });
  };

  // Handle Export / Save
  const handleSaveFile = async (
    format: 'png' | 'jpeg' | 'webp' | 'svg' | 'psd' | 'json' | 'tiff' | 'pdf'
  ) => {
    if (savingNeedsAccount(format) && !(await requireAccount('save'))) return;
    const liveState = useEditorStore.getState();
    const { document: doc, layers, activeLayerId, selectionMask, savedSelections } = liveState;
    const baseName = doc.name.replace(/\.[^/.]+$/, '');

    try {
      await runWithProgress(
        {
          label: `Exporting ${format.toUpperCase()}`,
          detail: 'Compositing layers…',
          percent: 20,
          completeDetail: `Saved ${baseName}.${format}`,
        },
        async ({ report, reportAndYield }) => {
          if (format === 'psd') {
            await reportAndYield(45, 'Encoding PSD layers…');
            const { PsdHandler } = await import('./core/io/PsdHandler');
            const warnings = await PsdHandler.exportPsdAsync(baseName, doc.width, doc.height, layers);
            for (const warning of warnings) {
              notify(warning, 'warn', 7000);
            }
          } else if (format === 'svg') {
            await reportAndYield(45, 'Building SVG vectors…');
            const { SvgExporter } = await import('./core/io/SvgExporter');
            const warnings = SvgExporter.download(layers, doc.width, doc.height, baseName);
            for (const warning of warnings) {
              notify(warning, 'warn', 7000);
            }
          } else if (format === 'tiff' || format === 'pdf') {
            // Print formats: flatten the composite, then encode at 300 DPI.
            await reportAndYield(40, 'Flattening canvas at 300 DPI…');
            const exportCanvas = createCanvas(doc.width, doc.height);
            const exportCtx = exportCanvas.getContext('2d');
            if (!exportCtx) throw new Error('Could not create the export canvas');
            Compositor.compositeLayers(layers, exportCtx, doc.width, doc.height);

            const software = `PhotoEditooo ${APP_VERSION}`;
            if (format === 'tiff') {
              await reportAndYield(72, 'Encoding TIFF image…');
              const { TiffEncoder } = await import('./core/io/TiffEncoder');
              const bytes = TiffEncoder.encodeCanvas(exportCanvas, { dpi: 300, software });
              downloadBytes(bytes, `${baseName}.tiff`, 'image/tiff');
            } else {
              await reportAndYield(72, 'Encoding PDF document…');
              const { PdfExporter } = await import('./core/io/PdfExporter');
              const bytes = await PdfExporter.encodeCanvas(exportCanvas, {
                dpi: 300,
                title: baseName,
                software,
              });
              downloadBytes(bytes, `${baseName}.pdf`, 'application/pdf');
            }
          } else if (format === 'json') {
            await reportAndYield(50, 'Serializing project…');
            ProjectSerializer.downloadProject({
              name: baseName,
              width: doc.width,
              height: doc.height,
              layers,
              activeLayerId,
              selection: selectionMask.hasSelection()
                ? selectionMask.getMaskData(doc.width, doc.height)
                : null,
              savedSelections,
            });
          } else {
            await reportAndYield(55, `Encoding ${format.toUpperCase()} image…`);
            await ImageExporter.downloadImage(
              layers,
              doc.width,
              doc.height,
              baseName,
              format as ExportFormat
            );
          }
          report(95, 'Starting download…');
        }
      );
      // Only a lossless project file saves layers, masks, and selections.
      // Flattened or lossy exports must keep the unsaved-changes guard active.
      if (format === 'json' && useEditorStore.getState().activeDocumentId === liveState.activeDocumentId) {
        useEditorStore.getState().setDirty(false);
      }
      // Keep the crash-recovery slot: exporting is not a guarantee that the tab
      // survives the next minute, and the snapshot is the only copy of unsaved work.
      notify(`Exported successfully as ${format.toUpperCase()}`, 'success');
    } catch (err: unknown) {
      logger.error('io', 'Export failed', err);
      notify(`Export failed: ${getErrorMessage(err, 'Unknown error')}`, 'error');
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

  useKeyboardShortcuts({
    save: () => void handleSaveFile('json'),
    open: triggerOpenFile,
  });

  return (
    <div
      onDragOver={handleDragOver}
      onDrop={handleDrop}
      className="flex flex-col app-shell w-screen overflow-hidden bg-pea-darkest select-none font-sans"
    >
      {/* Hidden file input for open menu (`sr-only` instead of `display:none` so Android/WebViews allow native triggers) */}
      <input
        id="photoeditooo-file-input"
        type="file"
        ref={fileInputRef}
        onChange={handleFileChange}
        accept={isMobileOrTouchDevice() ? undefined : IMAGE_FILE_ACCEPT}
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      />

      {/* Top Menu Bar */}
      <Suspense
        fallback={
          <>
            <div className="h-7 max-md:h-13 shrink-0 bg-pea-darkest border-b border-pea-border" />
            {/* Fills the window, so the status bar stays at the bottom while the editor loads. */}
            <div role="status" className="flex-1 flex items-center justify-center text-xs text-pea-muted">
              Loading editor…
            </div>
          </>
        }
      >
        <MenuBar
          onOpenFile={triggerOpenFile}
          onSaveFile={handleSaveFile}
          onOpenUrl={handleOpenUrl}
        />

        {/* Contextual Tool Options Bar */}
        {/* This bar and the side panel load once a photo is open. Each has its own
            placeholder, so a slow connection never hides the rest of the editor. */}
        {/* On a phone it shows only while a tool with settings is in use. */}
        {hasDocument && (!isPhone || (!isWelcomeScreen && (activeTool !== 'move' || isTransforming))) && (
          <Suspense fallback={<div className="min-h-9 sm:min-h-8 shrink-0 bg-pea-darker border-b border-pea-border" />}>
            <ToolOptionsBar />
          </Suspense>
        )}

        {/* Main Workspace: Left Tool Dock, Central Canvas / Welcome Screen, Right Panels */}
        <div className="flex-1 flex overflow-hidden relative">
          <ToolDock />
          <DocumentViewport
            onOpenFile={triggerOpenFile}
            onFileSelect={(file, start) => void openFromStart(file, start)}
            onOpenUrl={handleOpenUrl}
          />
          {hasDocument && (
            <Suspense fallback={<div className="hidden md:block w-64 shrink-0 bg-pea-panel border-l border-pea-border" />}>
              <RightSidebar />
            </Suspense>
          )}
        </div>

        {/* Phones: sections of named actions instead of the tool dock */}
        {isPhone && <PhoneToolbar />}
      </Suspense>

      {/* Bottom Status Bar */}
      <div className="max-md:hidden h-5 bg-pea-darker border-t border-pea-border flex items-center justify-between px-3 text-ui-xs text-pea-text/75 select-none">
        <div className="flex items-center space-x-3 font-mono">
          <span>{hasDocument ? `${docWidth} × ${docHeight} px` : 'PhotoEditooo'}</span>
          <span className="text-pea-border">|</span>
          {hasDocument ? (
            <span className="hidden md:inline-flex items-center font-sans">
              <button
                type="button"
                onClick={() => zoomViewBy(1 / 1.25)}
                title="Zoom out (Ctrl+-)"
                aria-label="Zoom out"
                className="w-5 h-4 rounded-2xs leading-none hover:bg-pea-hover hover:text-pea-bright cursor-pointer"
              >
                −
              </button>
              <button
                type="button"
                onClick={() => fitView()}
                title="Fit on screen"
                className="min-w-12 h-4 px-1 rounded-2xs font-mono tabular-nums hover:bg-pea-hover hover:text-pea-bright cursor-pointer"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => zoomViewBy(1.25)}
                title="Zoom in (Ctrl++)"
                aria-label="Zoom in"
                className="w-5 h-4 rounded-2xs leading-none hover:bg-pea-hover hover:text-pea-bright cursor-pointer"
              >
                +
              </button>
            </span>
          ) : (
            <span>Ready</span>
          )}
          <span className={`text-pea-border ${hasDocument ? 'hidden md:inline' : ''}`}>|</span>
          <span>{activeChannel === 'rgb' ? 'RGB' : activeChannel.toUpperCase()} / 8-bit</span>
          {!isOnline && (
            <>
              <span className="text-pea-border">|</span>
              <span
                className="text-amber-400 font-sans font-medium"
                title="Working offline — all local editing and export still work"
              >
                Offline
              </span>
            </>
          )}
        </div>
        <div className="flex items-center space-x-3 text-ui-xs text-pea-text/75 min-w-0">
          <StatusBarProgress />
          <span key={activeTool} className="hidden sm:inline truncate animate-menu-pop">
            {hasDocument
              ? TOOL_INFO[activeTool].howTo
              : 'Hold Space and drag to move around. Scroll to zoom.'}
          </span>
        </div>
      </div>

      {/* Instant interactive overlays (eagerly loaded so first click never suspends) */}
      {modalOpen === 'new-doc' && <NewDocumentModal />}
      {discardOpen && <ConfirmDiscardModal />}
      {promptOpen && <PromptModal />}
      {contextMenuOpen && <GlobalContextMenu />}

      {/* Floating Dialog Modals (lazy-loaded on demand) */}
      <ModalLoadBoundary
        resetKey={`${modalOpen ?? ''}|${colorPickerOpen ? 'color' : ''}`}
        onClose={cancelLoadingModal}
      >
        <Suspense
          fallback={
            modalOpen || colorPickerOpen ? <ModalLoading onCancel={cancelLoadingModal} /> : null
          }
        >
          {modalOpen === 'adjustments' && <AdjustmentsModal />}
          {modalOpen === 'detail-enhance' && <DetailEnhanceModal />}
          {modalOpen === 'watermark' && <WatermarkModal />}
          {modalOpen === 'textures' && <TextureModal />}
          {modalOpen === 'color-match-lut' && <ColorMatchLutModal />}
          {modalOpen === 'smart-upscale' && <SmartUpscaleModal />}
          {modalOpen === 'depth-blur' && <DepthBlurModal />}
          {modalOpen === 'portrait-retouch' && <PortraitRetouchModal />}
          {modalOpen === 'raw-develop' && <RawDevelopModal />}
          {modalOpen === 'puppet-warp' && <PuppetWarpModal />}
          {modalOpen === 'background-studio' && <BackgroundStudioModal />}
          {modalOpen === 'batch-process' && <BatchProcessModal />}
          {modalOpen === 'stickers' && <StickersModal />}
          {modalOpen === 'levels' && <LevelsModal />}
          {modalOpen === 'curves' && <CurvesModal />}
          {modalOpen === 'looks' && <LooksModal />}
          {modalOpen === 'color-grading' && <ColorGradingModal />}
          {modalOpen === 'select-and-mask' && <SelectAndMaskModal />}
          {modalOpen === 'liquify' && <LiquifyModal />}
          {modalOpen === 'canvas-size' && <CanvasSizeModal />}
          {modalOpen === 'perspective' && <PerspectiveModal />}
          {modalOpen === 'straighten' && <StraightenModal />}
          {modalOpen === 'image-size' && <ImageSizeModal />}
          {modalOpen === 'fill' && <FillModal />}
          {modalOpen === 'shortcuts' && <KeyboardShortcutsModal />}
          {colorPickerOpen && <ColorPickerModal />}
          {modalOpen === 'layer-styles' && <LayerStylesModal />}
          {modalOpen === 'filter-gallery' && <FilterGalleryModal />}
          {modalOpen === 'color-range' && <ColorRangeModal />}
          {modalOpen === 'text-editor' && <TextEditorModal />}
          {modalOpen === 'about' && <AboutModal />}
          {modalOpen === 'credits' && <CreditsModal />}
          {modalOpen === 'stock-photos' && <StockPhotosModal />}
          {modalOpen === 'social-resizer' && <SocialResizerModal />}
          {pendingPdf && (
            <PdfPagePickerModal
              pdf={pendingPdf}
              onCancel={() => {
                void pendingPdf.close().catch(() => undefined);
                setPendingPdf(null);
              }}
              onOpen={(pageNumber, dpi) => {
                const pdf = pendingPdf;
                setPendingPdf(null);
                void openPdfPage(pdf, pageNumber, dpi);
              }}
            />
          )}
          {modalOpen === 'open-url' && (
            <OpenUrlModal onOpenUrl={handleOpenUrl} onOpenFile={triggerOpenFile} />
          )}
          {recoverySnapshot && (
            <RecoveryModal
              snapshot={recoverySnapshot}
              isRecovering={isRecovering}
              error={recoveryError}
              onRecover={() => void handleRecoverSession()}
              onClose={() => setRecoverySnapshot(null)}
              onDiscard={handleDiscardRecovery}
            />
          )}
          {modalOpen === 'settings' && <SettingsModal />}
          {modalOpen === 'export-as' && <ExportModal />}
          <CommandPalette />
        </Suspense>
      </ModalLoadBoundary>
      <SignInModal />
      <OperationProgressOverlay />
      <ToastContainer />
      <TooltipLayer />
    </div>
  );
};
