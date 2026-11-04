import { create } from 'zustand';
import { Layer } from '../core/Layer';
import { Compositor } from '../core/Compositor';
import { HistoryManager, HistoryEntry } from '../core/HistoryManager';
import { SelectionMask } from '../core/SelectionMask';
import { ToolType, BlendMode, ToolOptions, DocumentState, Point, Rect, ContextMenuState, TransformState, Guide, LayerStyles, DiscardConfirmationState, PromptModalState } from '../types/editor';
import { CropTool } from '../core/tools/CropTool';
import { createSampleProject } from '../assets/sampleImage';
import { createCanvas, safeHexColor } from '../utils/canvasHelper';

export interface EditorStore {
  // Document state
  document: DocumentState;
  hasDocument: boolean;
  isWelcomeScreen: boolean;
  isDirty: boolean;
  lastSavedAt: number | null;
  setDirty: (dirty: boolean) => void;
  setWelcomeScreen: (show: boolean) => void;
  closeDocument: () => void;
  loadSampleProject: () => void;
  openDocumentSafe: (params: {
    name: string;
    width: number;
    height: number;
    layers: Layer[];
    activeLayerId?: string;
  }) => void;
  resetDocumentState: () => void;
  layers: Layer[];
  activeLayerId: string;
  history: HistoryManager;
  historyEntries: HistoryEntry[];
  selectionMask: SelectionMask;

  // Discard Confirmation state
  discardConfirmation: DiscardConfirmationState | null;
  requestDiscardConfirmation: (onConfirm: () => void, message?: string, title?: string) => void;
  cancelDiscardConfirmation: () => void;

  // In-App Prompt Modal state
  promptModal: PromptModalState | null;
  openPromptModal: (params: Omit<PromptModalState, 'isOpen'>) => void;
  closePromptModal: () => void;

  // Free Transform state
  transformState: TransformState;
  startTransform: () => void;
  updateTransform: (updates: Partial<TransformState>) => void;
  commitTransform: () => void;
  cancelTransform: () => void;

  // Selection Actions
  clearSelectionContent: () => void;
  fillSelectionContent: (color: string) => void;

  // Color Picker state
  colorPickerOpen: boolean;
  colorPickerTarget: 'foreground' | 'background';
  openColorPicker: (target?: 'foreground' | 'background') => void;
  closeColorPicker: () => void;

  // Context Menu state
  contextMenu: ContextMenuState | null;
  openContextMenu: (menu: ContextMenuState) => void;
  closeContextMenu: () => void;

  // Tool state
  activeTool: ToolType;
  toolOptions: ToolOptions;
  foregroundColor: string;
  backgroundColor: string;
  cropRect: Rect | null;

  // Viewport / Camera state
  zoom: number;
  pan: Point;
  rulerVisible: boolean;
  gridVisible: boolean;

  // Guides & Snapping
  guides: Guide[];
  snapToGuides: boolean;
  addGuide: (guide: Omit<Guide, 'id'>) => void;
  removeGuide: (id: string) => void;
  clearGuides: () => void;
  setSnapToGuides: (snap: boolean) => void;

  // Layer Styles
  setLayerStyles: (id: string, styles: LayerStyles) => void;

  // Dialogs & Modals
  modalOpen: 'new-doc' | 'adjustments' | 'canvas-size' | 'levels' | 'curves' | 'layer-styles' | 'about' | null;

  // Mobile & Sidebar state
  isSidebarOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;

  // Actions
  initDocument: (params: { name?: string; width: number; height: number; fillWhite?: boolean }) => void;
  setActiveTool: (tool: ToolType) => void;
  setCropRect: (rect: Rect | null) => void;
  setToolOptions: (options: Partial<ToolOptions>) => void;
  setForegroundColor: (color: string) => void;
  setBackgroundColor: (color: string) => void;
  swapColors: () => void;
  resetColors: () => void;

  // Layer actions
  addLayer: (name?: string) => Layer;
  duplicateLayer: (id: string) => void;
  deleteLayer: (id: string) => void;
  selectLayer: (id: string) => void;
  setLayerVisibility: (id: string, visible: boolean) => void;
  setLayerOpacity: (id: string, opacity: number) => void;
  commitLayerOpacity: (id: string) => void;
  setLayerFillOpacity: (id: string, fill: number) => void;
  commitLayerFillOpacity: (id: string) => void;
  setLayerBlendMode: (id: string, blendMode: BlendMode) => void;
  setLayerLocked: (id: string, locked: boolean) => void;
  reorderLayers: (startIndex: number, endIndex: number) => void;
  mergeDown: (id: string) => void;
  executeCrop: (rect: Rect) => void;

  // Viewport actions
  setZoom: (zoom: number) => void;
  setPan: (pan: Point) => void;
  fitToScreen: (viewportWidth?: number, viewportHeight?: number) => void;
  toggleRuler: () => void;
  toggleGrid: () => void;

  // History actions
  pushHistory: (description: string) => void;
  undo: () => void;
  redo: () => void;
  jumpToHistory: (index: number) => void;

  // Modal actions
  openModal: (modal: 'new-doc' | 'adjustments' | 'canvas-size' | 'levels' | 'curves' | 'layer-styles' | 'about' | null) => void;
}

export const useEditorStore = create<EditorStore>((set, get) => {
  const history = new HistoryManager(25);
  const selectionMask = new SelectionMask();

  const defaultDoc: DocumentState = {
    id: 'doc_1',
    name: 'photoeditooo-canvas-1',
    width: 1280,
    height: 720,
    zoom: 1.0,
    pan: { x: 0, y: 0 },
    activeLayerId: '',
  };

  const defaultToolOptions: ToolOptions = {
    brushSize: 15,
    brushHardness: 0.9,
    brushOpacity: 1.0,
    eraserSize: 25,
    tolerance: 32,
    wandTolerance: 32,
    wandContiguous: true,
    healingSize: 25,
    dodgeBurnRange: 'midtones',
    dodgeBurnExposure: 0.5,
    fontSize: 28,
    fontFamily: 'Inter, sans-serif',
    textColor: '#ffffff',
    shapeFillColor: '#3b82f6',
    shapeStrokeColor: '#1d4ed8',
    shapeStrokeWidth: 2,
    cropAspect: 'free',
    gradientType: 'linear',
    gradientOpacity: 1.0,
    gradientReverse: false,
    gradientBlendMode: 'source-over',
    blurSharpenMode: 'blur',
    blurSharpenSize: 30,
    blurSharpenStrength: 0.5,
  };

  const defaultTransformState: TransformState = {
    active: false,
    layerId: '',
    originalSnapshot: null,
    x: 0,
    y: 0,
    width: 0,
    height: 0,
    rotation: 0,
    scaleX: 1,
    scaleY: 1,
  };

  return {
    document: defaultDoc,
    hasDocument: false,
    isWelcomeScreen: true,
    isDirty: false,
    lastSavedAt: null,
    setDirty: (dirty: boolean) => set({ isDirty: dirty }),

    discardConfirmation: null,
    requestDiscardConfirmation: (onConfirm: () => void, message?: string, title?: string) => {
      const state = get();
      if (!state.hasDocument || !state.isDirty) {
        onConfirm();
        return;
      }
      set({
        discardConfirmation: {
          isOpen: true,
          title: title || 'Discard Unsaved Changes?',
          message:
            message ||
            `Document "${state.document.name}" has unsaved changes. Discarding will permanently lose your edits.`,
          onConfirm: () => {
            set({ discardConfirmation: null });
            onConfirm();
          },
        },
      });
    },
    cancelDiscardConfirmation: () => set({ discardConfirmation: null }),

    promptModal: null,
    openPromptModal: (params) =>
      set({
        promptModal: {
          ...params,
          isOpen: true,
        },
      }),
    closePromptModal: () => set({ promptModal: null }),

    resetDocumentState: () => {
      const state = get();
      // 1. Release previous selection mask and mask canvas
      selectionMask.clear();

      // 2. Release transform snapshot canvas memory
      if (state.transformState.originalSnapshot) {
        try {
          state.transformState.originalSnapshot.width = 0;
          state.transformState.originalSnapshot.height = 0;
        } catch {}
      }

      // 3. Clear previous history snapshots to reclaim layer canvases
      history.clear();

      set({
        transformState: defaultTransformState,
        cropRect: null,
        guides: [],
        activeTool: 'move',
        isDirty: false,
      });
    },

    setWelcomeScreen: (show: boolean) => set({ isWelcomeScreen: show }),

    closeDocument: () => {
      get().resetDocumentState();
      set({
        layers: [],
        activeLayerId: '',
        historyEntries: [],
        hasDocument: false,
        isWelcomeScreen: true,
        activeTool: 'move',
        guides: [],
        isDirty: false,
        discardConfirmation: null,
      });
    },

    openDocumentSafe: ({ name, width, height, layers, activeLayerId }) => {
      get().resetDocumentState();
      const targetActiveId =
        activeLayerId && layers.some((l) => l.id === activeLayerId)
          ? activeLayerId
          : layers[0]?.id || '';

      history.pushState(`Open ${name}`, layers, targetActiveId, width, height);

      // Auto-fit document on screen (Adobe Photoshop standard)
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      const padding = isMobile ? 16 : 40;
      const w = typeof window !== 'undefined' ? window.innerWidth - (isMobile ? 36 : 340) : 1000;
      const h = typeof window !== 'undefined' ? window.innerHeight - (isMobile ? 80 : 120) : 700;
      const scale = Math.min(Math.max(60, w - padding * 2) / width, Math.max(60, h - padding * 2) / height);
      const initialZoom = Math.min(1.0, Math.max(0.01, scale));
      const initialPanX = Math.round((w - width * initialZoom) / 2);
      const initialPanY = Math.round((h - height * initialZoom) / 2);

      set({
        document: {
          id: 'doc_' + Date.now(),
          name,
          width,
          height,
          zoom: initialZoom,
          pan: { x: initialPanX, y: initialPanY },
          activeLayerId: targetActiveId,
        },
        zoom: initialZoom,
        pan: { x: initialPanX, y: initialPanY },
        layers,
        activeLayerId: targetActiveId,
        historyEntries: history.getEntries(),
        hasDocument: true,
        isWelcomeScreen: false,
        activeTool: 'move',
        isDirty: false,
        lastSavedAt: Date.now(),
        discardConfirmation: null,
      });
    },

    loadSampleProject: () => {
      get().resetDocumentState();
      const sampleLayers = createSampleProject();
      history.pushState('Initial Document', sampleLayers, sampleLayers[1].id, 1200, 800);

      set({
        document: {
          id: 'doc_sample',
          name: 'photoeditooo-sample-art',
          width: 1200,
          height: 800,
          zoom: 0.85,
          pan: { x: 40, y: 30 },
          activeLayerId: sampleLayers[1].id,
        },
        layers: sampleLayers,
        activeLayerId: sampleLayers[1].id,
        historyEntries: history.getEntries(),
        hasDocument: true,
        isWelcomeScreen: false,
        activeTool: 'move',
        isDirty: false,
        lastSavedAt: Date.now(),
        discardConfirmation: null,
      });
    },
    layers: [],
    activeLayerId: '',
    history,
    historyEntries: [],
    selectionMask,

    activeTool: 'move',
    toolOptions: defaultToolOptions,
    foregroundColor: '#ffffff',
    backgroundColor: '#000000',
    cropRect: null,

    zoom: 1.0,
    pan: { x: 0, y: 0 },
    rulerVisible: true,
    gridVisible: false,
    guides: [],
    snapToGuides: true,
    addGuide: (guide) => {
      const id = 'guide_' + Math.random().toString(36).substring(2, 9);
      set((s) => ({ guides: [...s.guides, { ...guide, id }] }));
    },
    removeGuide: (id) => {
      set((s) => ({ guides: s.guides.filter((g) => g.id !== id) }));
    },
    clearGuides: () => set({ guides: [] }),
    setSnapToGuides: (snap) => set({ snapToGuides: snap }),

    setLayerStyles: (id, styles) => {
      const state = get();
      const target = state.layers.find((l) => l.id === id);
      if (!target) return;
      target.styles = JSON.parse(JSON.stringify(styles));
      history.pushState(`Layer Styles (${target.name})`, state.layers, state.activeLayerId);
      set({
        layers: [...state.layers],
        historyEntries: history.getEntries(),
      });
    },

    modalOpen: null,
    isSidebarOpen: false,
    contextMenu: null,

    // Free Transform
    transformState: defaultTransformState,

    startTransform: () => {
      const state = get();
      if (!state.hasDocument) return;
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || activeLayer.locked) return;

      const snapshot = createCanvas(activeLayer.width, activeLayer.height);
      const sCtx = snapshot.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(activeLayer.canvas, 0, 0);
      }

      set({
        transformState: {
          active: true,
          layerId: activeLayer.id,
          originalSnapshot: snapshot,
          x: activeLayer.x,
          y: activeLayer.y,
          width: activeLayer.width,
          height: activeLayer.height,
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
        },
      });
    },

    updateTransform: (updates) => {
      set((state) => ({
        transformState: {
          ...state.transformState,
          ...updates,
        },
      }));
    },

    commitTransform: () => {
      const state = get();
      const { transformState } = state;
      if (!transformState.active || !transformState.originalSnapshot) {
        set({ transformState: defaultTransformState });
        return;
      }

      const layer = state.layers.find((l) => l.id === transformState.layerId);
      if (!layer || layer.locked) {
        set({ transformState: defaultTransformState });
        return;
      }

      const rad = transformState.rotation;
      const nw = Math.max(1, Math.round(Math.abs(transformState.width * transformState.scaleX)));
      const nh = Math.max(1, Math.round(Math.abs(transformState.height * transformState.scaleY)));

      if (Math.abs(rad) < 0.001) {
        const newCanvas = createCanvas(nw, nh);
        const nCtx = newCanvas.getContext('2d');
        if (nCtx) {
          nCtx.imageSmoothingEnabled = true;
          nCtx.imageSmoothingQuality = 'high';
          nCtx.drawImage(transformState.originalSnapshot, 0, 0, nw, nh);
        }
        layer.canvas = newCanvas;
        layer.ctx = nCtx!;
        layer.width = nw;
        layer.height = nh;
        layer.x = Math.round(transformState.x);
        layer.y = Math.round(transformState.y);
      } else {
        const cos = Math.abs(Math.cos(rad));
        const sin = Math.abs(Math.sin(rad));
        const bbW = Math.max(1, Math.round(nw * cos + nh * sin));
        const bbH = Math.max(1, Math.round(nw * sin + nh * cos));
        const newCanvas = createCanvas(bbW, bbH);
        const nCtx = newCanvas.getContext('2d');
        if (nCtx) {
          nCtx.imageSmoothingEnabled = true;
          nCtx.imageSmoothingQuality = 'high';
          nCtx.translate(bbW / 2, bbH / 2);
          nCtx.rotate(rad);
          nCtx.drawImage(transformState.originalSnapshot, -nw / 2, -nh / 2, nw, nh);
        }
        const centerX = transformState.x + nw / 2;
        const centerY = transformState.y + nh / 2;
        layer.canvas = newCanvas;
        layer.ctx = nCtx!;
        layer.width = bbW;
        layer.height = bbH;
        layer.x = Math.round(centerX - bbW / 2);
        layer.y = Math.round(centerY - bbH / 2);
      }

      set({
        transformState: defaultTransformState,
        layers: [...state.layers],
      });
      state.pushHistory(`Transform ${layer.name}`);
    },

    cancelTransform: () => {
      set({ transformState: defaultTransformState });
    },

    // Selection Clear Content (Delete / Backspace)
    clearSelectionContent: () => {
      const state = get();
      if (!state.hasDocument) return;
      const layer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!layer || layer.locked) return;

      if (!selectionMask.hasSelection()) {
        layer.clear();
        set({ layers: [...state.layers] });
        state.pushHistory('Clear Layer');
        return;
      }

      if (selectionMask.type === 'mask') {
        if (selectionMask.maskCanvas && selectionMask.rect) {
          layer.ctx.save();
          layer.ctx.globalCompositeOperation = 'destination-out';
          layer.ctx.drawImage(
            selectionMask.maskCanvas,
            selectionMask.rect.x - layer.x,
            selectionMask.rect.y - layer.y
          );
          layer.ctx.restore();
        } else if (selectionMask.maskData && selectionMask.rect) {
          const imgData = layer.ctx.getImageData(0, 0, layer.width, layer.height);
          const d = imgData.data;
          const { x: rx, y: ry, width: rw, height: rh } = selectionMask.rect;
          const mask = selectionMask.maskData;
          for (let my = 0; my < rh; my++) {
            const docY = ry + my;
            const layerY = docY - layer.y;
            if (layerY < 0 || layerY >= layer.height) continue;
            for (let mx = 0; mx < rw; mx++) {
              if (mask[my * rw + mx] === 1) {
                const docX = rx + mx;
                const layerX = docX - layer.x;
                if (layerX >= 0 && layerX < layer.width) {
                  const pIdx = (layerY * layer.width + layerX) * 4;
                  d[pIdx + 3] = 0;
                }
              }
            }
          }
          layer.ctx.putImageData(imgData, 0, 0);
        }
      } else {
        layer.ctx.save();
        layer.ctx.beginPath();
        selectionMask.clipContext(layer.ctx, layer.x, layer.y);
        layer.ctx.globalCompositeOperation = 'destination-out';
        layer.ctx.fillStyle = 'rgba(0,0,0,1)';
        layer.ctx.fillRect(0, 0, layer.width, layer.height);
        layer.ctx.restore();
      }

      set({ layers: [...state.layers] });
      state.pushHistory('Clear Selection');
    },

    // Fill Selection or Layer Content (Alt+Backspace / Ctrl+Backspace)
    fillSelectionContent: (color: string) => {
      const state = get();
      if (!state.hasDocument) return;
      const layer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!layer || layer.locked) return;

      if (!selectionMask.hasSelection()) {
        layer.ctx.fillStyle = color;
        layer.ctx.fillRect(0, 0, layer.width, layer.height);
        set({ layers: [...state.layers] });
        state.pushHistory(`Fill ${color}`);
        return;
      }

      if (selectionMask.type === 'mask') {
        if (selectionMask.maskCanvas && selectionMask.rect) {
          layer.ctx.save();
          const tempCanvas = createCanvas(selectionMask.rect.width, selectionMask.rect.height);
          const tempCtx = tempCanvas.getContext('2d');
          if (tempCtx) {
            tempCtx.fillStyle = color;
            tempCtx.fillRect(0, 0, tempCanvas.width, tempCanvas.height);
            tempCtx.globalCompositeOperation = 'destination-in';
            tempCtx.drawImage(selectionMask.maskCanvas, 0, 0);

            layer.ctx.drawImage(
              tempCanvas,
              selectionMask.rect.x - layer.x,
              selectionMask.rect.y - layer.y
            );
          }
          layer.ctx.restore();
        } else if (selectionMask.maskData && selectionMask.rect) {
          const imgData = layer.ctx.getImageData(0, 0, layer.width, layer.height);
          const d = imgData.data;
          const { x: rx, y: ry, width: rw, height: rh } = selectionMask.rect;
          const mask = selectionMask.maskData;
          const hex = safeHexColor(color, '#000000');
          const r = parseInt(hex.slice(1, 3), 16) || 0;
          const g = parseInt(hex.slice(3, 5), 16) || 0;
          const b = parseInt(hex.slice(5, 7), 16) || 0;

          for (let my = 0; my < rh; my++) {
            const docY = ry + my;
            const layerY = docY - layer.y;
            if (layerY < 0 || layerY >= layer.height) continue;
            for (let mx = 0; mx < rw; mx++) {
              if (mask[my * rw + mx] === 1) {
                const docX = rx + mx;
                const layerX = docX - layer.x;
                if (layerX >= 0 && layerX < layer.width) {
                  const pIdx = (layerY * layer.width + layerX) * 4;
                  d[pIdx] = r;
                  d[pIdx + 1] = g;
                  d[pIdx + 2] = b;
                  d[pIdx + 3] = 255;
                }
              }
            }
          }
          layer.ctx.putImageData(imgData, 0, 0);
        }
      } else {
        layer.ctx.save();
        layer.ctx.beginPath();
        selectionMask.clipContext(layer.ctx, layer.x, layer.y);
        layer.ctx.fillStyle = color;
        layer.ctx.fillRect(0, 0, layer.width, layer.height);
        layer.ctx.restore();
      }

      set({ layers: [...state.layers] });
      state.pushHistory(`Fill with ${color}`);
    },

    // Color Picker Modal
    colorPickerOpen: false,
    colorPickerTarget: 'foreground',
    openColorPicker: (target = 'foreground') =>
      set({ colorPickerOpen: true, colorPickerTarget: target }),
    closeColorPicker: () => set({ colorPickerOpen: false }),

    openContextMenu: (menu) => set({ contextMenu: menu }),
    closeContextMenu: () => set({ contextMenu: null }),

    toggleSidebar: () => set((state) => ({ isSidebarOpen: !state.isSidebarOpen })),
    setSidebarOpen: (open) => set({ isSidebarOpen: open }),

    initDocument: ({ name = 'photoeditooo-canvas-1', width, height, fillWhite = true }) => {
      get().resetDocumentState();
      const bgLayer = new Layer({
        name: 'Background',
        width,
        height,
      });

      if (fillWhite) {
        bgLayer.ctx.fillStyle = '#ffffff';
        bgLayer.ctx.fillRect(0, 0, width, height);
      }

      const layers = [bgLayer];
      history.pushState('New Document', layers, bgLayer.id, width, height);

      set({
        document: {
          id: 'doc_' + Date.now(),
          name,
          width,
          height,
          zoom: 1.0,
          pan: { x: 40, y: 30 },
          activeLayerId: bgLayer.id,
        },
        layers,
        activeLayerId: bgLayer.id,
        historyEntries: history.getEntries(),
        hasDocument: true,
        isWelcomeScreen: false,
        activeTool: 'move',
        isDirty: false,
        lastSavedAt: Date.now(),
        discardConfirmation: null,
      });
    },

    setActiveTool: (tool) => set({ activeTool: tool }),
    setCropRect: (rect) => set({ cropRect: rect }),

    setToolOptions: (options) =>
      set((state) => ({ toolOptions: { ...state.toolOptions, ...options } })),

    setForegroundColor: (color) => set({ foregroundColor: color }),
    setBackgroundColor: (color) => set({ backgroundColor: color }),

    swapColors: () =>
      set((state) => ({
        foregroundColor: state.backgroundColor,
        backgroundColor: state.foregroundColor,
      })),

    resetColors: () => set({ foregroundColor: '#000000', backgroundColor: '#ffffff' }),

    addLayer: (name) => {
      const state = get();
      const count = state.layers.length;
      const layer = new Layer({
        name: name || `Layer ${count + 1}`,
        width: state.document.width,
        height: state.document.height,
      });

      const newLayers = [...state.layers, layer];
      history.pushState(`New Layer: ${layer.name}`, newLayers, layer.id);

      set({
        layers: newLayers,
        activeLayerId: layer.id,
        historyEntries: history.getEntries(),
      });

      return layer;
    },

    duplicateLayer: (id) => {
      const state = get();
      const targetIndex = state.layers.findIndex((l) => l.id === id);
      if (targetIndex === -1) return;

      const target = state.layers[targetIndex];
      const clone = target.clone();
      const newLayers = [...state.layers];
      newLayers.splice(targetIndex + 1, 0, clone);

      history.pushState(`Duplicate ${target.name}`, newLayers, clone.id);

      set({
        layers: newLayers,
        activeLayerId: clone.id,
        historyEntries: history.getEntries(),
      });
    },

    deleteLayer: (id) => {
      const state = get();
      if (state.layers.length <= 1) return; // Keep at least one layer

      const newLayers = state.layers.filter((l) => l.id !== id);
      const newActive = newLayers[Math.max(0, newLayers.length - 1)].id;

      history.pushState('Delete Layer', newLayers, newActive);

      set({
        layers: newLayers,
        activeLayerId: newActive,
        historyEntries: history.getEntries(),
      });
    },

    selectLayer: (id) => set({ activeLayerId: id }),

    setLayerVisibility: (id, visible) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (layer) {
        layer.setVisible(visible);
        const newLayers = [...state.layers];
        history.pushState(
          `${visible ? 'Show' : 'Hide'} Layer (${layer.name})`,
          newLayers,
          state.activeLayerId
        );
        set({
          layers: newLayers,
          historyEntries: history.getEntries(),
          isDirty: true,
        });
      }
    },

    setLayerOpacity: (id, opacity) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (layer) {
        layer.setOpacity(opacity);
        set({ layers: [...state.layers], isDirty: true });
      }
    },

    commitLayerOpacity: (id) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (layer) {
        const newLayers = [...state.layers];
        history.pushState(
          `Opacity: ${Math.round(layer.opacity * 100)}% (${layer.name})`,
          newLayers,
          state.activeLayerId
        );
        set({
          historyEntries: history.getEntries(),
          isDirty: true,
        });
      }
    },

    setLayerFillOpacity: (id, fill) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (layer) {
        layer.setFillOpacity(fill);
        set({ layers: [...state.layers], isDirty: true });
      }
    },

    commitLayerFillOpacity: (id) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (layer) {
        const newLayers = [...state.layers];
        history.pushState(
          `Fill: ${Math.round(layer.fillOpacity * 100)}% (${layer.name})`,
          newLayers,
          state.activeLayerId
        );
        set({
          historyEntries: history.getEntries(),
          isDirty: true,
        });
      }
    },

    setLayerBlendMode: (id, blendMode) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (layer) {
        layer.setBlendMode(blendMode);
        const newLayers = [...state.layers];
        history.pushState(
          `Blend Mode: ${blendMode} (${layer.name})`,
          newLayers,
          state.activeLayerId
        );
        set({
          layers: newLayers,
          historyEntries: history.getEntries(),
          isDirty: true,
        });
      }
    },

    setLayerLocked: (id, locked) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (layer) {
        layer.setLocked(locked);
        const newLayers = [...state.layers];
        history.pushState(
          `${locked ? 'Lock' : 'Unlock'} Layer (${layer.name})`,
          newLayers,
          state.activeLayerId
        );
        set({
          layers: newLayers,
          historyEntries: history.getEntries(),
          isDirty: true,
        });
      }
    },

    reorderLayers: (startIndex, endIndex) => {
      const state = get();
      const newLayers = [...state.layers];
      const [removed] = newLayers.splice(startIndex, 1);
      newLayers.splice(endIndex, 0, removed);

      history.pushState('Reorder Layers', newLayers, state.activeLayerId);

      set({
        layers: newLayers,
        historyEntries: history.getEntries(),
      });
    },

    mergeDown: (id) => {
      const state = get();
      const index = state.layers.findIndex((l) => l.id === id);
      if (index <= 0) return; // Cannot merge bottom layer

      const top = state.layers[index];
      const bottom = state.layers[index - 1];

      Compositor.mergeLayers(bottom, top);

      const newLayers = state.layers.filter((l) => l.id !== top.id);
      history.pushState(`Merge ${top.name}`, newLayers, bottom.id);

      set({
        layers: newLayers,
        activeLayerId: bottom.id,
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    executeCrop: (rect: Rect) => {
      const state = get();
      const cropTool = new CropTool();
      const result = cropTool.applyCrop(rect, state.layers);

      set({
        document: {
          ...state.document,
          width: result.newWidth,
          height: result.newHeight,
        },
        layers: [...state.layers],
        activeTool: 'move',
      });
      state.pushHistory(`Crop ${result.newWidth}×${result.newHeight}`);
    },

    setZoom: (zoom) => {
      const z = Math.max(0.01, Math.min(25, zoom));
      set((state) => ({
        zoom: z,
        document: { ...state.document, zoom: z },
      }));
    },
    setPan: (pan) =>
      set((state) => ({
        pan,
        document: { ...state.document, pan },
      })),
    fitToScreen: (vpW?: number, vpH?: number) => {
      const state = get();
      const doc = state.document;
      if (!doc.width || !doc.height) return;

      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      const padding = isMobile ? 16 : 40;

      const w = vpW || (typeof window !== 'undefined' ? window.innerWidth - (isMobile ? 36 : 340) : 1000);
      const h = vpH || (typeof window !== 'undefined' ? window.innerHeight - (isMobile ? 80 : 120) : 700);

      const availW = Math.max(60, w - padding * 2);
      const availH = Math.max(60, h - padding * 2);

      const scale = Math.min(availW / doc.width, availH / doc.height);
      const targetZoom = Math.min(1.0, Math.max(0.01, scale));

      const panX = Math.round((w - doc.width * targetZoom) / 2);
      const panY = Math.round((h - doc.height * targetZoom) / 2);

      set({
        zoom: targetZoom,
        pan: { x: panX, y: panY },
        document: {
          ...doc,
          zoom: targetZoom,
          pan: { x: panX, y: panY },
        },
      });
    },
    toggleRuler: () => set((state) => ({ rulerVisible: !state.rulerVisible })),
    toggleGrid: () => set((state) => ({ gridVisible: !state.gridVisible })),

    pushHistory: (description) => {
      const state = get();
      history.pushState(
        description,
        state.layers,
        state.activeLayerId,
        state.document.width,
        state.document.height
      );
      set({
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    undo: () => {
      const snapshot = history.undo();
      if (snapshot) {
        set((state) => ({
          document: {
            ...state.document,
            width: snapshot.docWidth ?? state.document.width,
            height: snapshot.docHeight ?? state.document.height,
          },
          layers: snapshot.layers,
          activeLayerId: snapshot.activeLayerId,
          historyEntries: history.getEntries(),
        }));
      }
    },

    redo: () => {
      const snapshot = history.redo();
      if (snapshot) {
        set((state) => ({
          document: {
            ...state.document,
            width: snapshot.docWidth ?? state.document.width,
            height: snapshot.docHeight ?? state.document.height,
          },
          layers: snapshot.layers,
          activeLayerId: snapshot.activeLayerId,
          historyEntries: history.getEntries(),
        }));
      }
    },

    jumpToHistory: (index) => {
      const snapshot = history.jumpTo(index);
      if (snapshot) {
        set((state) => ({
          document: {
            ...state.document,
            width: snapshot.docWidth ?? state.document.width,
            height: snapshot.docHeight ?? state.document.height,
          },
          layers: snapshot.layers,
          activeLayerId: snapshot.activeLayerId,
          historyEntries: history.getEntries(),
        }));
      }
    },

    openModal: (modal) => set({ modalOpen: modal }),
  };
});
