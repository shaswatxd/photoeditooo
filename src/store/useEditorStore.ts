import type { FilterId, FilterParams } from '../core/workers/filterJob';
import { create } from 'zustand';
import { Layer } from '../core/Layer';
import { Compositor } from '../core/Compositor';
import { HistoryManager, HistoryEntry, PixelPatchSource } from '../core/HistoryManager';
import { SelectionMask } from '../core/SelectionMask';
import { growMask, strokeMask } from '../core/removalMask';
import {
  lineLayerBox,
  orientationAfterFlip,
  orientationAfterTurns,
  renameForShape,
  shapeBaseName,
  shapeOrientation,
} from '../core/shapeGeometry';
import { getCustomShape } from '../utils/customShapes';
import { ToolType, BlendMode, ToolOptions, DocumentState, Point, Rect, ContextMenuState, TransformState, TransformTarget, TransformMode, Guide, SmartGuide, LayerStyles, DiscardConfirmationState, PromptModalState, VectorPath, PathAnchor, LayerColorLabel, AdjustmentData, TextData, ShapeData, ShapeKind, SmartFilter, DocumentSession } from '../types/editor';
import { applyPerspectiveToLayer, perspectiveBlocker } from '../core/transform/perspectiveLayer';
import { applyWarpGridToLayer } from '../core/transform/warpLayer';
import { createWarpGrid } from '../core/transform/warpGrid';
import { computeBooleanPaths, type BooleanPathOp } from '../core/vector/pathBoolean';
import type { Quad } from '../core/transform/perspective';
import { CropTool } from '../core/tools/CropTool';
import { straightenLayers } from '../core/straighten';
import { PenTool } from '../core/tools/PenTool';
import { GradientTool } from '../core/tools/GradientTool';
import { createSampleProject } from '../assets/sampleImage';
import { createCanvas, clampDimensions, safeHexColor } from '../utils/canvasHelper';
import { flipLayerPixels, rotateLayerPixelsCW } from '../core/layerGeometry';
import { loadGoogleFont } from '../utils/fontLoader';
import { SmartSegmentation } from '../core/ai/SmartSegmentation';
import { canInspectLayerForAi, canMutateRasterLayerForAi } from '../core/ai/layerGuards';
import {
  computeSubjectMatte,
  applySubjectMatte,
  matteToDocumentMask,
  detectSubjectFaces,
} from '../core/ai/SubjectMatte';
import { runWithProgress } from './useProgressStore';
import { aiInpaint, holeFingerprint } from '../core/ai/AiInpaint';
import {
  DEFAULT_DOCUMENT,
  DEFAULT_TOOL_OPTIONS,
  DEFAULT_TRANSFORM_STATE,
} from './slices/defaults';
import { createViewUiSlice } from './slices/viewUiSlice';

type ShapeTurn = { flip: 'horizontal' | 'vertical' } | { turns: number };

/**
 * A flip or a quarter turn changes how a shape's outline sits in its box: a
 * line moves onto the other diagonal and a custom outline is mirrored or
 * turned. Its data has to follow, or the next edit would redraw it the old way
 * round. Rectangles and ellipses look the same either way, so they keep theirs.
 */
function keepShapeInStep(layer: Layer, change: ShapeTurn): void {
  const data = layer.shapeData;
  if (layer.type !== 'shape' || !data) return;
  const odd = 'flip' in change || change.turns % 2 !== 0;
  if (data.kind === 'line') {
    if (odd) layer.shapeData = { ...data, lineDirection: data.lineDirection === 'up' ? 'down' : 'up' };
    return;
  }
  if (data.kind !== 'custom') return;
  const before = shapeOrientation(data);
  const after = 'flip' in change ? orientationAfterFlip(before, change.flip) : orientationAfterTurns(before, change.turns);
  layer.shapeData = { ...data, mirrored: after.mirrored, quarterTurns: after.quarterTurns };
}


let documentSequence = 0;
/** Unique even when two documents are created in the same millisecond. */
const createDocumentId = (prefix: string): string => `${prefix}_${Date.now()}_${++documentSequence}`;

export interface ObjectRemoval {
  layerId: string;
  /** Layer-sized, 1 where pixels were removed. */
  hole: Uint8Array;
  /** Box of the hole in layer pixels: only this part is read to check the layer. */
  box: { x: number; y: number; width: number; height: number };
  fingerprint: number;
}

export interface HistoryPushOptions {
  /**
   * Pixels of the active layer as they were before this edit. Painting tools
   * pass their pre-stroke snapshot so the step is stored as a rect patch
   * instead of a full layer copy.
   */
  beforeCanvas?: HTMLCanvasElement | null;
  /** Which buffer `beforeCanvas` describes. */
  beforeTarget?: 'layer' | 'mask';
}

export interface SavedSelection {
  id: string;
  name: string;
  /** Document-sized mask, 0…255 per pixel. */
  mask: Uint8Array;
  width: number;
  height: number;
  createdAt: number;
}

/** A ready-made document opened by `loadSampleProject`. */
export interface SampleDocument {
  name: string;
  width: number;
  height: number;
  layers: Layer[];
  /** Defaults to the topmost layer. */
  activeLayerId?: string;
}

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
  /**
   * Opens a sample in a new tab. With no argument it opens the built-in drawn poster,
   * which needs no download; photo samples pass their own layers.
   */
  loadSampleProject: (sample?: SampleDocument) => void;
  openDocumentSafe: (params: {
    selection?: Uint8Array | null;
    savedSelections?: Array<{ name: string; mask: Uint8Array; width: number; height: number }>;
    name: string;
    width: number;
    height: number;
    layers: Layer[];
    activeLayerId?: string;
  }) => void;
  resetDocumentState: () => void;

  // Multi-Document Tabs
  documents: DocumentSession[];
  activeDocumentId: string | null;
  switchDocument: (id: string) => void;
  closeDocumentTab: (id: string) => void;
  createNewDocumentTab: (params: { name?: string; width: number; height: number; fillWhite?: boolean }) => void;
  duplicateDocumentTab: (id: string) => void;

  layers: Layer[];
  activeLayerId: string;
  selectedLayerIds: string[];
  history: HistoryManager;
  historyEntries: HistoryEntry[];
  selectionMask: SelectionMask;
  /** Clears the selection as one undoable step (no-op without a selection). */
  deselect: () => void;
  /** Records a selection change made directly on `selectionMask` as one undo step. */
  commitSelection: (label: string) => void;

  // Quick Mask Mode
  quickMaskMode: boolean;
  quickMaskCanvas: HTMLCanvasElement | null;
  toggleQuickMask: () => void;

  // Discard Confirmation state
  discardConfirmation: DiscardConfirmationState | null;
  requestDiscardConfirmation: (
    onConfirm: () => void,
    message?: string,
    title?: string,
    options?: {
      confirmLabel?: string;
      cancelLabel?: string;
      tone?: 'danger' | 'warning';
      /** Always show the dialog, even when the document has no unsaved changes. */
      alwaysPrompt?: boolean;
    }
  ) => void;
  cancelDiscardConfirmation: () => void;

  // In-App Prompt Modal state
  promptModal: PromptModalState | null;
  openPromptModal: (params: Omit<PromptModalState, 'isOpen'>) => void;
  closePromptModal: () => void;

  // Free Transform state
  transformState: TransformState;
  startTransform: (targetOverride?: TransformTarget, modeOverride?: TransformMode) => void;
  startTransformSelection: () => void;
  setTransformMode: (mode: 'free' | 'perspective' | 'warp') => void;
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
  beforeAfterMode: 'off' | 'split' | 'side-by-side';
  beforeSnapshot: HTMLCanvasElement | null;
  beforeAfterSplit: number;
  toggleBeforeAfter: (mode?: 'off' | 'split' | 'side-by-side') => void;
  setBeforeAfterSplit: (split: number) => void;
  captureBeforeSnapshot: () => void;

  // Guides & Snapping
  guides: Guide[];
  snapToGuides: boolean;
  activeSmartGuides: SmartGuide[];
  addGuide: (guide: Omit<Guide, 'id'>) => void;
  removeGuide: (id: string) => void;
  clearGuides: () => void;
  setSnapToGuides: (snap: boolean) => void;
  setActiveSmartGuides: (guides: SmartGuide[]) => void;

  // Layer Styles
  setLayerStyles: (id: string, styles: LayerStyles) => void;

  // Dialogs & Modals
  /** Filter and values the gallery should open on, set by the Filter menu. */
  filterGalleryPreset: { filter: FilterId; params: FilterParams } | null;
  openFilterGallery: (filter: FilterId, params: FilterParams) => void;
  modalOpen: 'new-doc' | 'adjustments' | 'detail-enhance' | 'watermark' | 'textures' | 'color-match-lut' | 'smart-upscale' | 'background-studio' | 'batch-process' | 'stickers' | 'canvas-size' | 'levels' | 'curves' | 'looks' | 'layer-styles' | 'about' | 'filter-gallery' | 'text-editor' | 'color-range' | 'image-size' | 'fill' | 'shortcuts' | 'settings' | 'stock-photos' | 'open-url' | 'color-grading' | 'select-and-mask' | 'liquify' | 'export-as' | 'social-resizer' | 'perspective' | 'straighten' | null;
  stockPhotosInitialQuery: string | null;
  setStockPhotosInitialQuery: (query: string | null) => void;
  editingTextLayerId: string | null;
  openTextEditor: (layerId?: string) => void;
  addTextLayer: (text?: string, x?: number, y?: number, options?: Partial<TextData>) => string;
  updateTextLayer: (layerId: string, updates: Partial<TextData>) => void;
  rasterizeLayer: (layerId: string) => void;
  addShapeLayer: (params: {
    kind: ShapeKind;
    x: number;
    y: number;
    width: number;
    height: number;
    fill?: string;
    stroke?: string;
    strokeWidth?: number;
    cornerRadius?: number;
    /** Custom shapes only: which preset outline to draw. */
    customShapeId?: string;
  }) => Layer | null;
  updateShapeLayer: (layerId: string, patch: Partial<ShapeData>) => void;
  commitShapeLayer: (layerId: string, label?: string) => void;

  // Mobile & Sidebar state
  isSidebarOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  rightSidebarTab: 'layers' | 'channels' | 'paths';
  setRightSidebarTab: (tab: 'layers' | 'channels' | 'paths') => void;

  // Channels state
  activeChannel: 'rgb' | 'red' | 'green' | 'blue';
  setActiveChannel: (channel: 'rgb' | 'red' | 'green' | 'blue') => void;

  // Vector Paths state
  paths: VectorPath[];
  activePathId: string | null;
  addPath: (path: VectorPath) => void;
  deletePath: (id: string) => void;
  setActivePath: (id: string | null) => void;
  updateActivePathAnchors: (anchors: PathAnchor[], closed?: boolean) => void;
  convertPathToSelection: (pathId?: string) => void;
  makeWorkPathFromSelection: () => void;
  fillPath: (pathId?: string, color?: string) => void;
  strokePath: (pathId?: string, color?: string, lineWidth?: number) => void;
  booleanPaths: (op: BooleanPathOp, pathIdA: string, pathIdB: string) => VectorPath[];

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
  addLayer: (nameOrLayer?: string | Layer) => Layer;
  duplicateLayer: (id: string) => void;
  duplicateSelectedLayers: () => void;
  deleteLayer: (id: string) => void;
  deleteSelectedLayers: () => void;
  selectLayer: (id: string, mode?: 'single' | 'toggle' | 'range') => void;
  setLayerVisibility: (id: string, visible: boolean) => void;
  toggleSelectedLayersVisibility: (visible?: boolean) => void;
  setLayerOpacity: (id: string, opacity: number) => void;
  commitLayerOpacity: (id: string) => void;
  setLayerFillOpacity: (id: string, fill: number) => void;
  commitLayerFillOpacity: (id: string) => void;
  setLayerBlendMode: (id: string, blendMode: BlendMode) => void;
  setLayerLocked: (id: string, locked: boolean) => void;
  setLayerLockTransparent: (id: string, lock: boolean) => void;
  setLayerLockPixels: (id: string, lock: boolean) => void;
  setLayerLockPosition: (id: string, lock: boolean) => void;
  setLayerPosition: (id: string, x: number, y: number, commitHistory?: boolean) => void;
  flipLayer: (direction: 'horizontal' | 'vertical', id?: string) => void;
  rotateLayer90: (clockwise?: boolean, id?: string) => void;
  alignLayer: (type: 'left' | 'center-h' | 'right' | 'top' | 'center-v' | 'bottom') => void;
  /** Even spacing of layer centres between the outermost layers. */
  distributeLayers: (axis: 'horizontal' | 'vertical') => void;

  // Saved selections (the channels model: keep a selection and recall it later)
  savedSelections: SavedSelection[];
  saveSelection: (name?: string) => boolean;
  loadSelection: (id: string) => boolean;
  deleteSavedSelection: (id: string) => void;

  // Smart filters (non-destructive, applied at composite time)
  addSmartFilter: (
    layerId: string,
    filter: string,
    params?: Record<string, number | undefined>,
    name?: string
  ) => boolean;
  setSmartFilterEnabled: (layerId: string, filterId: string, enabled: boolean) => void;
  /** Opens the gallery on an existing smart filter so its parameters can change. */
  editSmartFilter: (layerId: string, filterId: string) => void;
  /** Replaces one smart filter's parameters (undoable). */
  updateSmartFilter: (layerId: string, filterId: string, params: Record<string, number | undefined>) => void;
  smartFilterEdit: { layerId: string; filterId: string } | null;
  removeSmartFilters: (layerId: string) => void;
  createGradientFillLayer: () => void;
  addLayerMask: (layerId?: string, fillWhite?: boolean) => void;
  removeLayerMask: (layerId?: string) => void;
  toggleLayerMaskEnabled: (layerId?: string) => void;
  setLayerEditingTarget: (layerId: string, target: 'layer' | 'mask') => void;
  toggleClippingMask: (layerId?: string) => void;
  createLayerGroup: (name?: string) => Layer;
  groupSelectedLayers: () => void;
  toggleGroupExpanded: (groupId: string) => void;
  addAdjustmentLayer: (type: AdjustmentData['type'], params?: Record<string, unknown>) => Layer;
  setLayerColorLabel: (layerId: string, label: LayerColorLabel) => void;
  reorderLayers: (startIndex: number, endIndex: number) => void;
  bringForward: (id?: string) => void;
  sendBackward: (id?: string) => void;
  bringToFront: (id?: string) => void;
  sendToBack: (id?: string) => void;
  mergeDown: (id: string) => void;
  mergeSelectedLayers: () => void;
  mergeVisibleLayers: () => void;
  flattenImage: () => void;
  copiedLayerStyles: LayerStyles | null;
  copyLayerStyles: (id?: string) => void;
  pasteLayerStyles: (id?: string) => void;
  clearLayerStyles: (id?: string) => void;
  layerViaCopy: () => void;
  layerViaCut: () => void;
  fillSelection: (color?: string) => void;
  strokeSelection: (color?: string, width?: number) => void;
  executeCrop: (rect: Rect) => void;
  /** Turns photo layers by `angleDeg` and, when `crop` is on, removes the empty corners. */
  straightenDocument: (angleDeg: number, crop: boolean) => void;
  resampleDocument: (newWidth: number, newHeight: number, quality?: 'bilinear' | 'nearest') => void;
  /** 'unchanged' when there was nothing to trim, 'empty' when nothing is visible. */
  trimDocument: (basedOn?: 'transparent' | 'top-left') => 'trimmed' | 'unchanged' | 'empty';
  copyMerged: () => Promise<void>;
  pasteInPlace: () => Promise<void>;

  // Viewport actions
  setZoom: (zoom: number) => void;
  setPan: (pan: Point) => void;
  fitToScreen: (viewportWidth?: number, viewportHeight?: number) => void;
  toggleRuler: () => void;
  toggleGrid: () => void;

  // History actions
  pushHistory: (description: string, options?: HistoryPushOptions) => void;
  undo: () => void;
  redo: () => void;
  jumpToHistory: (index: number) => void;

  // Modal actions
  openModal: (modal: EditorStore['modalOpen']) => void;

  // AI & Smart Tools
  /** True while an on-device model is loading or segmenting. */
  aiBusy: boolean;
  selectSubject: () => Promise<boolean>;
  removeBackground: () => Promise<boolean>;
  blurBackground: (radius?: number) => boolean;
  replaceBackground: (r?: number, g?: number, b?: number) => boolean;
  blurFaces: (radius?: number) => Promise<boolean>;
  createMaskFromSubject: () => boolean;
  contentAwareFill: () => boolean;
  /** Removes whatever lies inside the loop (document points) from the active image layer. */
  /**
   * With `deferHistory`, no undo step is recorded yet: the caller redoes the
   * removal with AI next, and calls `commitRemovalHistory` if that does not happen.
   * With `strokeRadius`, the points are a brush stroke painted over the object
   * rather than a loop around it.
   */
  removeObjectArea: (
    points: Point[],
    options?: { deferHistory?: boolean; strokeRadius?: number; expand?: number }
  ) => boolean;
  /** The last object removal, kept so it can be redone with AI. */
  lastRemoval: ObjectRemoval | null;
  /** Redoes a removal (default: the last one) with AI. False when the layer changed since. */
  retryRemovalWithAi: (removal?: ObjectRemoval) => Promise<boolean>;
  /** Records the undo step of a deferred removal, if the layer still holds it. */
  commitRemovalHistory: (removal: ObjectRemoval) => void;
}

/** Fingerprint of a layer's hole pixels, reading only the hole's box. */
function removalFingerprint(layer: Layer, hole: Uint8Array, box: ObjectRemoval['box']): number {
  const data = layer.ctx.getImageData(box.x, box.y, box.width, box.height).data;
  return holeFingerprint(data, hole, layer.width, box);
}

export const useEditorStore = create<EditorStore>((set, get) => {
  /** The layer, if it still holds the pixels that removal left. */
  const liveRemovalLayer = (removal: ObjectRemoval) => {
    const layer = get().layers.find((l) => l.id === removal.layerId);
    if (!layer || !canMutateRasterLayerForAi(layer)) return null;
    if (layer.width * layer.height !== removal.hole.length) return null;
    return removalFingerprint(layer, removal.hole, removal.box) === removal.fingerprint ? layer : null;
  };

  let history = new HistoryManager(25);

  /** Keeps `selectedLayerIds` valid and guarantees `activeLayerId` is inside it. */
  const normalizeSelectedLayerIds = (
    layers: Layer[],
    activeLayerId: string,
    candidateIds?: string[]
  ): string[] => {
    const validIds = new Set(layers.map((l) => l.id));
    const result: string[] = [];
    const seen = new Set<string>();
    if (candidateIds) {
      for (const id of candidateIds) {
        if (validIds.has(id) && !seen.has(id)) {
          seen.add(id);
          result.push(id);
        }
      }
    }
    if (activeLayerId && validIds.has(activeLayerId) && !seen.has(activeLayerId)) {
      result.push(activeLayerId);
    }
    if (result.length === 0 && layers.length > 0) {
      result.push(layers[0].id);
    }
    return result;
  };

  const syncCurrentSession = (state: EditorStore): DocumentSession[] => {
    if (!state.hasDocument || !state.document?.id) {
      return state.documents || [];
    }
    const currentSession: DocumentSession = {
      id: state.document.id,
      name: state.document.name,
      width: state.document.width,
      height: state.document.height,
      zoom: state.zoom,
      pan: state.pan,
      layers: state.layers,
      activeLayerId: state.activeLayerId,
      selectedLayerIds: state.selectedLayerIds,
      isDirty: state.isDirty,
      history,
      historyEntries: state.historyEntries,
      guides: state.guides || [],
      lastSavedAt: state.lastSavedAt,
      savedSelections: state.savedSelections,
    };
    const list = state.documents ? [...state.documents] : [];
    const idx = list.findIndex((d) => d.id === state.document.id);
    if (idx >= 0) {
      list[idx] = currentSession;
    } else {
      list.push(currentSession);
    }
    return list;
  };

  const selectionMask = new SelectionMask();

  const defaultDoc = DEFAULT_DOCUMENT;
  const defaultToolOptions = DEFAULT_TOOL_OPTIONS;
  const defaultTransformState = DEFAULT_TRANSFORM_STATE;

  return {
    document: defaultDoc,
    hasDocument: false,
    aiBusy: false,
    lastRemoval: null,
    isWelcomeScreen: true,
    isDirty: false,
    lastSavedAt: null,
    setDirty: (dirty: boolean) => set({ isDirty: dirty }),

    ...createViewUiSlice(
      set as Parameters<typeof createViewUiSlice>[0],
      get as Parameters<typeof createViewUiSlice>[1],
      {} as Parameters<typeof createViewUiSlice>[2]
    ),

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

      if (state.beforeSnapshot) {
        try {
          state.beforeSnapshot.width = 0;
          state.beforeSnapshot.height = 0;
        } catch {}
      }

      set({
        beforeSnapshot: null,
        beforeAfterMode: 'off',
        beforeAfterSplit: 0.5,
        transformState: defaultTransformState,
        cropRect: null,
        guides: [],
        activeTool: 'move',
        isDirty: false,
        // Saved selections are document-sized buffers: they cannot outlive the document.
        savedSelections: [],
      });
    },

    setWelcomeScreen: (show: boolean) => set({ isWelcomeScreen: show }),

    switchDocument: (id: string) => {
      const state = get();
      if (state.document.id === id) {
        set({ isWelcomeScreen: false });
        return;
      }
      const currentDocs = syncCurrentSession(state);
      const target = currentDocs.find((d) => d.id === id);
      if (!target) return;

      state.resetDocumentState();
      history = target.history || new HistoryManager(25);

      set({
        documents: currentDocs,
        activeDocumentId: target.id,
        document: {
          id: target.id,
          name: target.name,
          width: target.width,
          height: target.height,
          zoom: target.zoom,
          pan: target.pan,
          activeLayerId: target.activeLayerId,
        },
        zoom: target.zoom,
        pan: target.pan,
        layers: target.layers,
        activeLayerId: target.activeLayerId,
        selectedLayerIds: normalizeSelectedLayerIds(
          target.layers,
          target.activeLayerId,
          target.selectedLayerIds
        ),
        history,
        historyEntries: target.historyEntries || (target.history ? target.history.getEntries() : []),
        guides: target.guides || [],
        savedSelections: target.savedSelections || [],
        isDirty: target.isDirty ?? false,
        lastSavedAt: target.lastSavedAt ?? Date.now(),
        hasDocument: true,
        isWelcomeScreen: false,
        activeTool: 'move',
      });
    },

    closeDocumentTab: (id: string) => {
      const state = get();
      const currentDocs = syncCurrentSession(state);
      const target = currentDocs.find((d) => d.id === id);
      if (!target) return;

      const performClose = () => {
        const remaining = currentDocs.filter((d) => d.id !== id);
        // Release layer canvases of closed document
        target.history?.clear();
        Layer.releaseCanvases(target.layers);

        if (state.document.id === id) {
          // Closed the currently active tab
          if (remaining.length > 0) {
            const nextSession = remaining[remaining.length - 1];
            state.resetDocumentState();
            history = nextSession.history || new HistoryManager(25);
            set({
              documents: remaining,
              activeDocumentId: nextSession.id,
              document: {
                id: nextSession.id,
                name: nextSession.name,
                width: nextSession.width,
                height: nextSession.height,
                zoom: nextSession.zoom,
                pan: nextSession.pan,
                activeLayerId: nextSession.activeLayerId,
              },
              zoom: nextSession.zoom,
              pan: nextSession.pan,
              layers: nextSession.layers,
              activeLayerId: nextSession.activeLayerId,
              selectedLayerIds: normalizeSelectedLayerIds(
                nextSession.layers,
                nextSession.activeLayerId,
                nextSession.selectedLayerIds
              ),
              history,
              historyEntries: nextSession.historyEntries || (nextSession.history ? nextSession.history.getEntries() : []),
              guides: nextSession.guides || [],
              savedSelections: nextSession.savedSelections || [],
              isDirty: nextSession.isDirty ?? false,
              lastSavedAt: nextSession.lastSavedAt ?? Date.now(),
              hasDocument: true,
              isWelcomeScreen: false,
              activeTool: 'move',
            });
          } else {
            get().resetDocumentState();
            history = new HistoryManager(25);
            set({
              documents: [],
              activeDocumentId: null,
              layers: [],
              activeLayerId: '',
              selectedLayerIds: [],
              historyEntries: [],
              hasDocument: false,
              isWelcomeScreen: true,
              activeTool: 'move',
              guides: [],
              isDirty: false,
              discardConfirmation: null,
            });
          }
        } else {
          // Closed a background tab
          set({ documents: remaining });
        }
      };

      if (target.isDirty || (state.document.id === id && state.isDirty)) {
        state.requestDiscardConfirmation(
          performClose,
          `Document "${target.name}" has unsaved changes. Discarding will permanently lose your recent edits.`,
          'Close Tab',
          { alwaysPrompt: true }
        );
      } else {
        performClose();
      }
    },

    createNewDocumentTab: (params) => {
      get().initDocument(params);
    },

    duplicateDocumentTab: (id: string) => {
      const state = get();
      const currentDocs = syncCurrentSession(state);
      const source = currentDocs.find((d) => d.id === id) || (state.document.id === id ? {
        id: state.document.id,
        name: state.document.name,
        width: state.document.width,
        height: state.document.height,
        zoom: state.zoom,
        pan: state.pan,
        layers: state.layers,
        activeLayerId: state.activeLayerId,
        isDirty: state.isDirty,
        guides: state.guides,
      } : null);

      if (!source) return;

      const clonedLayers = source.layers.map((l: Layer) => l.clone(l.name));
      const targetActiveId = clonedLayers[0]?.id || '';
      const docHistory = new HistoryManager(25);
      docHistory.pushState(`Duplicate ${source.name}`, clonedLayers, targetActiveId, source.width, source.height);
      history = docHistory;

      const newId = createDocumentId('doc');
      const copyName = `${source.name} copy`;
      const newSession: DocumentSession = {
        id: newId,
        name: copyName,
        width: source.width,
        height: source.height,
        zoom: source.zoom,
        pan: { ...source.pan },
        layers: clonedLayers,
        activeLayerId: targetActiveId,
        selectedLayerIds: targetActiveId ? [targetActiveId] : [],
        isDirty: true,
        history: docHistory,
        historyEntries: docHistory.getEntries(),
        guides: [...(source.guides || [])],
        lastSavedAt: Date.now(),
      };

      set({
        documents: [...currentDocs, newSession],
        activeDocumentId: newId,
        document: {
          id: newId,
          name: copyName,
          width: source.width,
          height: source.height,
          zoom: source.zoom,
          pan: { ...source.pan },
          activeLayerId: targetActiveId,
        },
        zoom: source.zoom,
        pan: { ...source.pan },
        layers: clonedLayers,
        activeLayerId: targetActiveId,
        selectedLayerIds: targetActiveId ? [targetActiveId] : [],
        history: docHistory,
        historyEntries: docHistory.getEntries(),
        guides: [...(source.guides || [])],
        hasDocument: true,
        isWelcomeScreen: false,
        activeTool: 'move',
        isDirty: true,
        lastSavedAt: Date.now(),
        discardConfirmation: null,
      });
    },

    closeDocument: () => {
      // Every tab goes away here, so every history can be released.
      history.clear();
      for (const session of get().documents) session.history?.clear();
      get().resetDocumentState();
      history = new HistoryManager(25);
      set({
        documents: [],
        activeDocumentId: null,
        layers: [],
        activeLayerId: '',
        selectedLayerIds: [],
        historyEntries: [],
        hasDocument: false,
        isWelcomeScreen: true,
        activeTool: 'move',
        guides: [],
        isDirty: false,
        discardConfirmation: null,
      });
    },

    openDocumentSafe: ({ name, width, height, layers, activeLayerId, selection, savedSelections }) => {
      const state = get();
      const currentDocs = syncCurrentSession(state);
      state.resetDocumentState();

      const targetActiveId =
        activeLayerId && layers.some((l) => l.id === activeLayerId)
          ? activeLayerId
          : layers[0]?.id || '';

      const docHistory = new HistoryManager(25);
      // Restore before the first history step so undo returns to it.
      if (selection?.some((value) => value > 0)) {
        selectionMask.syncFromMaskData(new Uint8Array(selection), width, height);
      }
      const restoredSelections = (savedSelections ?? []).map((entry, index) => ({
        ...entry,
        id: `sel_${Date.now()}_${index}`,
        createdAt: Date.now(),
      }));
      docHistory.pushState(`Open ${name}`, layers, targetActiveId, width, height, {
        selection: selectionMask.captureSnapshot(width, height),
      });
      history = docHistory;

      // Auto-fit document on screen
      const isMobile = typeof window !== 'undefined' && window.innerWidth < 768;
      const padding = isMobile ? 8 : 16;
      const w = typeof window !== 'undefined' ? window.innerWidth - (isMobile ? 36 : 340) : 1000;
      const h = typeof window !== 'undefined' ? window.innerHeight - (isMobile ? 136 : 120) : 700;
      const scale = Math.min(Math.max(60, w - padding * 2) / width, Math.max(60, h - padding * 2) / height);
      const initialZoom = Math.min(1.0, Math.max(0.01, scale));
      const initialPanX = Math.round((w - width * initialZoom) / 2);
      const initialPanY = Math.round((h - height * initialZoom) / 2);

      const newId = createDocumentId('doc');
      const newSession: DocumentSession = {
        id: newId,
        name,
        width,
        height,
        zoom: initialZoom,
        pan: { x: initialPanX, y: initialPanY },
        layers,
        activeLayerId: targetActiveId,
        selectedLayerIds: targetActiveId ? [targetActiveId] : [],
        isDirty: false,
        history: docHistory,
        historyEntries: docHistory.getEntries(),
        guides: [],
        lastSavedAt: Date.now(),
      };

      set({
        documents: [...currentDocs, newSession],
        activeDocumentId: newId,
        document: {
          id: newId,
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
        selectedLayerIds: targetActiveId ? [targetActiveId] : [],
        history: docHistory,
        historyEntries: docHistory.getEntries(),
        hasDocument: true,
        isWelcomeScreen: false,
        activeTool: 'move',
        isDirty: false,
        lastSavedAt: Date.now(),
        savedSelections: restoredSelections,
        discardConfirmation: null,
      });
      get().captureBeforeSnapshot();
    },

    loadSampleProject: (sample) => {
      const state = get();
      const currentDocs = syncCurrentSession(state);
      state.resetDocumentState();

      const drawn = !sample;
      const sampleLayers = sample?.layers ?? createSampleProject();
      const width = sample?.width ?? 1200;
      const height = sample?.height ?? 800;
      const name = sample?.name ?? 'photoeditooo-sample-art';
      const activeId =
        sample?.activeLayerId && sampleLayers.some((l) => l.id === sample.activeLayerId)
          ? sample.activeLayerId
          : drawn
            ? sampleLayers[1].id
            : sampleLayers[sampleLayers.length - 1].id;
      const zoom = 0.85;
      const pan = { x: 40, y: 30 };
      const docHistory = new HistoryManager(25);
      docHistory.pushState('Initial document', sampleLayers, activeId, width, height);
      history = docHistory;

      const newId = createDocumentId('doc_sample');
      const newSession: DocumentSession = {
        id: newId,
        name,
        width,
        height,
        zoom,
        pan,
        layers: sampleLayers,
        activeLayerId: activeId,
        selectedLayerIds: [activeId],
        isDirty: false,
        history: docHistory,
        historyEntries: docHistory.getEntries(),
        guides: [],
        lastSavedAt: Date.now(),
      };

      set({
        documents: [...currentDocs, newSession],
        activeDocumentId: newId,
        document: {
          id: newId,
          name: newSession.name,
          width,
          height,
          zoom,
          pan,
          activeLayerId: activeId,
        },
        layers: sampleLayers,
        activeLayerId: activeId,
        selectedLayerIds: [activeId],
        history: docHistory,
        historyEntries: docHistory.getEntries(),
        hasDocument: true,
        isWelcomeScreen: false,
        activeTool: 'move',
        isDirty: false,
        lastSavedAt: Date.now(),
        discardConfirmation: null,
      });
      get().captureBeforeSnapshot();
      // The drawn poster fits the default view; photo samples come in other sizes.
      if (!drawn) get().fitToScreen();
    },
    documents: [],
    activeDocumentId: null,
    layers: [],
    activeLayerId: '',
    selectedLayerIds: [],
    history,
    historyEntries: [],
    selectionMask,

    quickMaskMode: false,
    quickMaskCanvas: null,
    savedSelections: [],
    toggleQuickMask: () => {
      const state = get();
      const nextMode = !state.quickMaskMode;

      if (nextMode) {
        // Entering Quick Mask Mode
        const w = state.document.width;
        const h = state.document.height;
        const canvas = createCanvas(w, h);
        const ctx = canvas.getContext('2d');

        if (ctx) {
          if (state.selectionMask && state.selectionMask.hasSelection()) {
            const maskData = state.selectionMask.getMaskData(w, h);
            const imgData = ctx.createImageData(w, h);
            const d = imgData.data;
            for (let i = 0; i < w * h; i++) {
              const isSelected = maskData[i] > 128;
              const idx = i * 4;
              if (!isSelected) {
                // Ruby red for unselected mask
                d[idx] = 239;
                d[idx + 1] = 68;
                d[idx + 2] = 68;
                d[idx + 3] = 255;
              }
            }
            ctx.putImageData(imgData, 0, 0);
            state.selectionMask.clear();
          } else {
            // No selection: canvas is transparent (unmasked)
            ctx.clearRect(0, 0, w, h);
          }
        }

        set({ quickMaskMode: true, quickMaskCanvas: canvas });
      } else {
        // Exiting Quick Mask Mode: sync mask back to SelectionMask
        const canvas = state.quickMaskCanvas;
        const w = state.document.width;
        const h = state.document.height;

        if (canvas) {
          const ctx = canvas.getContext('2d');
          if (ctx) {
            const imgData = ctx.getImageData(0, 0, w, h);
            const d = imgData.data;
            const maskData = new Uint8Array(w * h);
            for (let i = 0; i < w * h; i++) {
              const alpha = d[i * 4 + 3];
              // Unmasked areas (alpha < 128) become selection
              maskData[i] = alpha < 128 ? 255 : 0;
            }
            state.selectionMask.syncFromMaskData(maskData, w, h);
          }
        }

        set({ quickMaskMode: false, quickMaskCanvas: null });
      }
    },

    activeTool: 'move',
    toolOptions: defaultToolOptions,
    foregroundColor: '#ffffff',
    backgroundColor: '#000000',
    cropRect: null,

    zoom: 1.0,
    pan: { x: 0, y: 0 },
    rulerVisible: false,
    gridVisible: false,
    beforeAfterMode: 'off',
    beforeSnapshot: null,
    beforeAfterSplit: 0.5,
    guides: [],
    snapToGuides: true,
    activeSmartGuides: [],
    addGuide: (guide) => {
      const id = 'guide_' + Math.random().toString(36).substring(2, 9);
      set((s) => ({ guides: [...s.guides, { ...guide, id }] }));
    },
    removeGuide: (id) => {
      set((s) => ({ guides: s.guides.filter((g) => g.id !== id) }));
    },
    clearGuides: () => set({ guides: [] }),
    setSnapToGuides: (snap) => set({ snapToGuides: snap }),
    setActiveSmartGuides: (guides) => set({ activeSmartGuides: guides }),

    setLayerStyles: (id, styles) => {
      const state = get();
      const target = state.layers.find((l) => l.id === id);
      if (!target) return;
      target.styles = JSON.parse(JSON.stringify(styles));
      const recorded = history.pushState(
        `Layer styles (${target.name})`,
        state.layers,
        state.activeLayerId,
        undefined,
        undefined,
        { skipIfUnchanged: true }
      );
      set({
        layers: [...state.layers],
        ...(recorded ? { historyEntries: history.getEntries() } : {}),
        isDirty: true,
      });
    },

    modalOpen: null,

    filterGalleryPreset: null,
    stockPhotosInitialQuery: null,
    setStockPhotosInitialQuery: (query) => set({ stockPhotosInitialQuery: query }),
    smartFilterEdit: null,
    copiedLayerStyles: null,
    editingTextLayerId: null,
    isSidebarOpen: false,
    rightSidebarTab: 'layers',
    setRightSidebarTab: (tab) => set({ rightSidebarTab: tab }),

    activeChannel: 'rgb',
    setActiveChannel: (channel) => set({ activeChannel: channel }),

    paths: [],
    activePathId: null,
    addPath: (path) => {
      set((s) => ({ paths: [path, ...s.paths], activePathId: path.id }));
      get().pushHistory(`Add path (${path.name})`);
    },
    deletePath: (id) => {
      set((s) => ({
        paths: s.paths.filter((p) => p.id !== id),
        activePathId: s.activePathId === id ? null : s.activePathId,
      }));
      get().pushHistory('Delete path');
    },
    booleanPaths: (op, pathIdA, pathIdB) => {
      const { paths } = get();
      const pathA = paths.find((p) => p.id === pathIdA);
      const pathB = paths.find((p) => p.id === pathIdB);
      if (!pathA || !pathB || pathA.id === pathB.id) return [];

      const created = computeBooleanPaths(op, pathA, pathB);
      if (created.length === 0) return [];

      set((s) => ({
        paths: [...created, ...s.paths],
        activePathId: created[0].id,
      }));
      get().pushHistory(`Boolean ${op} (${pathA.name}, ${pathB.name})`);
      return created;
    },
    setActivePath: (id) => set({ activePathId: id }),
    updateActivePathAnchors: (anchors, closed = false) => {
      const { paths, activePathId } = get();
      if (!activePathId) {
        const newPath: VectorPath = {
          id: 'path_work',
          name: 'Work Path',
          anchors,
          closed,
        };
        set({ paths: [newPath, ...paths], activePathId: 'path_work' });
      } else {
        const updated = paths.map((p) =>
          p.id === activePathId ? { ...p, anchors, closed } : p
        );
        set({ paths: updated });
      }
    },
    convertPathToSelection: (pathId) => {
      const { paths, activePathId, document } = get();
      const id = pathId || activePathId;
      const targetPath = paths.find((p) => p.id === id);
      if (!targetPath || targetPath.anchors.length < 2) return;

      const mask = PenTool.pathToSelection(
        targetPath.anchors,
        targetPath.closed,
        document.width,
        document.height
      );
      if (mask) {
        set({ selectionMask: mask });
        get().pushHistory('Path to selection');
      }
    },
    makeWorkPathFromSelection: () => {
      const { selectionMask } = get();
      if (!selectionMask || !selectionMask.hasSelection()) return;

      const bounds = selectionMask.getBounds();
      if (!bounds) return;

      const x = bounds.x;
      const y = bounds.y;
      const w = bounds.width;
      const h = bounds.height;
      let anchors: PathAnchor[];

      if (selectionMask.type === 'ellipse') {
        // Exact 4-point Bézier ellipse using standard kappa = 0.5522847498
        const cx = x + w / 2;
        const cy = y + h / 2;
        const rx = w / 2;
        const ry = h / 2;
        const kx = rx * 0.5522847498;
        const ky = ry * 0.5522847498;

        anchors = [
          { x: cx, y: cy - ry, cp1: { x: cx - kx, y: cy - ry }, cp2: { x: cx + kx, y: cy - ry } },
          { x: cx + rx, y: cy, cp1: { x: cx + rx, y: cy - ky }, cp2: { x: cx + rx, y: cy + ky } },
          { x: cx, y: cy + ry, cp1: { x: cx + kx, y: cy + ry }, cp2: { x: cx - kx, y: cy + ry } },
          { x: cx - rx, y: cy, cp1: { x: cx - rx, y: cy + ky }, cp2: { x: cx - rx, y: cy - ky } },
        ];
      } else if (selectionMask.type === 'lasso' && selectionMask.points.length >= 3) {
        const pts = selectionMask.points;
        const step = Math.max(1, Math.floor(pts.length / 32));
        const sampled: Point[] = [];
        for (let i = 0; i < pts.length; i += step) {
          sampled.push(pts[i]);
        }

        anchors = sampled.map((p, idx) => {
          const prev = sampled[(idx - 1 + sampled.length) % sampled.length];
          const next = sampled[(idx + 1) % sampled.length];
          const dx = (next.x - prev.x) / 4;
          const dy = (next.y - prev.y) / 4;
          return {
            x: p.x,
            y: p.y,
            cp1: { x: p.x - dx, y: p.y - dy },
            cp2: { x: p.x + dx, y: p.y + dy },
          };
        });
      } else {
        anchors = [
          { x: x, y: y, cp1: { x: x, y: y }, cp2: { x: x + w / 3, y: y } },
          { x: x + w, y: y, cp1: { x: x + (w * 2) / 3, y: y }, cp2: { x: x + w, y: y + h / 3 } },
          { x: x + w, y: y + h, cp1: { x: x + w, y: y + (h * 2) / 3 }, cp2: { x: x + (w * 2) / 3, y: y + h } },
          { x: x, y: y + h, cp1: { x: x + w / 3, y: y + h }, cp2: { x: x, y: y + (h * 2) / 3 } },
        ];
      }

      const workPath: VectorPath = {
        id: 'path_work',
        name: 'Work Path',
        anchors,
        closed: true,
      };

      const existing = get().paths.filter((p) => p.id !== 'path_work');
      set({
        paths: [workPath, ...existing],
        activePathId: 'path_work',
        rightSidebarTab: 'paths',
      });
      get().pushHistory('Make work path');
    },
    fillPath: (pathId, color) => {
      const { paths, activePathId, layers, activeLayerId, foregroundColor } = get();
      const id = pathId || activePathId;
      const targetPath = paths.find((p) => p.id === id);
      const layer = layers.find((l) => l.id === activeLayerId);
      if (!targetPath || !layer || layer.locked) return;

      PenTool.fillPath(targetPath.anchors, targetPath.closed, layer, color || foregroundColor);
      set({ layers: [...layers] });
      get().pushHistory('Fill path');
    },
    strokePath: (pathId, color, lineWidth = 2) => {
      const { paths, activePathId, layers, activeLayerId, foregroundColor } = get();
      const id = pathId || activePathId;
      const targetPath = paths.find((p) => p.id === id);
      const layer = layers.find((l) => l.id === activeLayerId);
      if (!targetPath || !layer || layer.locked) return;

      PenTool.strokePath(targetPath.anchors, targetPath.closed, layer, color || foregroundColor, lineWidth);
      set({ layers: [...layers] });
      get().pushHistory('Stroke path');
    },
    contextMenu: null,

    // Free Transform
    transformState: defaultTransformState,

    startTransform: (targetOverride?: TransformTarget, modeOverride?: TransformMode) => {
      const state = get();
      if (!state.hasDocument) return;
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || activeLayer.locked) return;

      const requestedMode: TransformMode = modeOverride ?? 'free';
      const isMeshMode = requestedMode === 'perspective' || requestedMode === 'warp';
      if (isMeshMode && perspectiveBlocker(activeLayer)) {
        return;
      }

      const hasSelection = state.selectionMask && state.selectionMask.hasSelection();
      const target: TransformTarget = isMeshMode
        ? 'layer'
        : targetOverride || (hasSelection ? 'selection-content' : 'layer');

      if (target === 'selection-content' && hasSelection) {
        const bounds = state.selectionMask.getBounds();
        if (!bounds) return;

        // Clip selection bounds to layer dimensions
        const selLeft = Math.max(activeLayer.x, bounds.x);
        const selTop = Math.max(activeLayer.y, bounds.y);
        const selRight = Math.min(activeLayer.x + activeLayer.width, bounds.x + bounds.width);
        const selBottom = Math.min(activeLayer.y + activeLayer.height, bounds.y + bounds.height);

        const selW = Math.max(1, selRight - selLeft);
        const selH = Math.max(1, selBottom - selTop);

        // Helper: build a path for the selection shape on a given context, offset from doc coords
        const buildSelectionPath = (
          pathCtx: CanvasRenderingContext2D,
          offsetX: number,
          offsetY: number
        ) => {
          const sm = state.selectionMask;
          pathCtx.beginPath();
          if (sm.type === 'ellipse' && sm.rect) {
            pathCtx.ellipse(
              sm.rect.x - offsetX + sm.rect.width / 2,
              sm.rect.y - offsetY + sm.rect.height / 2,
              sm.rect.width / 2,
              sm.rect.height / 2,
              0, 0, Math.PI * 2
            );
          } else if (sm.type === 'lasso' && sm.points.length >= 3) {
            pathCtx.moveTo(sm.points[0].x - offsetX, sm.points[0].y - offsetY);
            for (let i = 1; i < sm.points.length; i++) {
              pathCtx.lineTo(sm.points[i].x - offsetX, sm.points[i].y - offsetY);
            }
            pathCtx.closePath();
          } else {
            // rect (or fallback)
            pathCtx.rect(selLeft - offsetX, selTop - offsetY, selW, selH);
          }
        };

        // 1. Extract floating content snapshot
        const floatingCanvas = createCanvas(selW, selH);
        const fCtx = floatingCanvas.getContext('2d');
        if (fCtx) {
          // Draw the layer pixels in the selection area
          fCtx.drawImage(
            activeLayer.canvas,
            selLeft - activeLayer.x,
            selTop - activeLayer.y,
            selW,
            selH,
            0,
            0,
            selW,
            selH
          );
          // Keep only the pixels inside the selection shape via destination-in
          fCtx.globalCompositeOperation = 'destination-in';
          fCtx.fillStyle = 'rgba(0,0,0,1)';
          buildSelectionPath(fCtx, selLeft, selTop);
          fCtx.fill();
        }

        // 2. Prepare original layer rest: copy full layer then punch out the selection
        const restCanvas = createCanvas(activeLayer.width, activeLayer.height);
        const rCtx = restCanvas.getContext('2d');
        if (rCtx) {
          rCtx.drawImage(activeLayer.canvas, 0, 0);
          // Erase the selection area by filling with destination-out
          rCtx.globalCompositeOperation = 'destination-out';
          rCtx.fillStyle = 'rgba(0,0,0,1)';
          buildSelectionPath(rCtx, activeLayer.x, activeLayer.y);
          rCtx.fill();
        }

        set({
          transformState: {
            active: true,
            target: 'selection-content',
            layerId: activeLayer.id,
            originalSnapshot: floatingCanvas,
            originalLayerRest: restCanvas,
            x: selLeft,
            y: selTop,
            width: selW,
            height: selH,
            rotation: 0,
            scaleX: 1,
            scaleY: 1,
          },
        });
        return;
      }

      if (target === 'selection-bounds' && hasSelection) {
        const bounds = state.selectionMask.getBounds();
        if (!bounds) return;
        set({
          transformState: {
            active: true,
            target: 'selection-bounds',
            layerId: activeLayer.id,
            originalSnapshot: null,
            x: bounds.x,
            y: bounds.y,
            width: bounds.width,
            height: bounds.height,
            rotation: 0,
            scaleX: 1,
            scaleY: 1,
          },
        });
        return;
      }

      // Default: Whole layer transform
      const snapshot = createCanvas(activeLayer.width, activeLayer.height);
      const sCtx = snapshot.getContext('2d');
      if (sCtx) {
        sCtx.drawImage(activeLayer.canvas, 0, 0);
      }

      const maxPreviewSide = 480;
      const longest = Math.max(activeLayer.width, activeLayer.height);
      let previewSnapshot: HTMLCanvasElement = snapshot;
      if (longest > maxPreviewSide) {
        const scale = maxPreviewSide / longest;
        const pw = Math.max(1, Math.round(activeLayer.width * scale));
        const ph = Math.max(1, Math.round(activeLayer.height * scale));
        const prev = createCanvas(pw, ph);
        const pCtx = prev.getContext('2d');
        if (pCtx) {
          pCtx.drawImage(snapshot, 0, 0, pw, ph);
        }
        previewSnapshot = prev;
      }

      const initialQuad: Quad = [
        { x: activeLayer.x, y: activeLayer.y },
        { x: activeLayer.x + activeLayer.width, y: activeLayer.y },
        { x: activeLayer.x + activeLayer.width, y: activeLayer.y + activeLayer.height },
        { x: activeLayer.x, y: activeLayer.y + activeLayer.height },
      ];
      const initialWarp = createWarpGrid(
        activeLayer.width,
        activeLayer.height,
        3,
        3,
        activeLayer.x,
        activeLayer.y
      );

      set({
        transformState: {
          active: true,
          target: 'layer',
          layerId: activeLayer.id,
          originalSnapshot: snapshot,
          previewSnapshot,
          x: activeLayer.x,
          y: activeLayer.y,
          width: activeLayer.width,
          height: activeLayer.height,
          rotation: 0,
          scaleX: 1,
          scaleY: 1,
          mode: requestedMode,
          quad: initialQuad,
          warpGrid: initialWarp,
          warpPreset: 'none',
          warpBend: 0.25,
        },
      });
    },

    startTransformSelection: () => {
      get().startTransform('selection-bounds');
    },

    setTransformMode: (mode: 'free' | 'perspective' | 'warp') => {
      const state = get();
      const ts = state.transformState;
      if (!ts.active || ts.target !== 'layer') return;
      const layer = state.layers.find((l) => l.id === ts.layerId);
      if (!layer) return;
      if ((mode === 'perspective' || mode === 'warp') && perspectiveBlocker(layer)) return;

      const quad: Quad = ts.quad ?? [
        { x: ts.x, y: ts.y },
        { x: ts.x + ts.width, y: ts.y },
        { x: ts.x + ts.width, y: ts.y + ts.height },
        { x: ts.x, y: ts.y + ts.height },
      ];
      const warpGrid =
        ts.warpGrid ?? createWarpGrid(ts.width, ts.height, 3, 3, ts.x, ts.y);

      set({
        transformState: {
          ...ts,
          mode,
          quad,
          warpGrid,
          warpPreset: ts.warpPreset ?? 'none',
          warpBend: ts.warpBend ?? 0.25,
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
      if (!transformState.active) {
        set({ transformState: defaultTransformState });
        return;
      }

      const layer = state.layers.find((l) => l.id === transformState.layerId);
      if (!layer || layer.locked) {
        set({ transformState: defaultTransformState });
        return;
      }

      // Case 1: Transform Selection Bounds only (marching ants outline)
      if (transformState.target === 'selection-bounds') {
        const nw = Math.max(1, Math.round(Math.abs(transformState.width * transformState.scaleX)));
        const nh = Math.max(1, Math.round(Math.abs(transformState.height * transformState.scaleY)));
        state.selectionMask.setRect(transformState.x, transformState.y, nw, nh);
        set({
          transformState: defaultTransformState,
          selectionMask: state.selectionMask,
        });
        state.pushHistory('Transform selection');
        return;
      }

      // Case 2: Transform Selection Content (float & stamp onto layer)
      if (transformState.target === 'selection-content') {
        if (!transformState.originalSnapshot || !transformState.originalLayerRest) {
          set({ transformState: defaultTransformState });
          return;
        }

        const nw = Math.max(1, Math.round(Math.abs(transformState.width * transformState.scaleX)));
        const nh = Math.max(1, Math.round(Math.abs(transformState.height * transformState.scaleY)));
        const rad = transformState.rotation;

        layer.clear();
        layer.ctx.drawImage(transformState.originalLayerRest, 0, 0);

        layer.ctx.save();
        const localX = transformState.x - layer.x;
        const localY = transformState.y - layer.y;
        const cx = localX + nw / 2;
        const cy = localY + nh / 2;
        const tanX = Math.tan(transformState.skewX || 0);
        const tanY = Math.tan(transformState.skewY || 0);
        layer.ctx.translate(cx, cy);
        if (rad) {
          layer.ctx.rotate(rad);
        }
        if (tanX || tanY) {
          layer.ctx.transform(1, tanY, tanX, 1, 0, 0);
        }
        layer.ctx.imageSmoothingEnabled = true;
        layer.ctx.imageSmoothingQuality = 'high';
        layer.ctx.drawImage(transformState.originalSnapshot, -nw / 2, -nh / 2, nw, nh);
        layer.ctx.restore();

        // Update selection mask to follow the new transformed bounds
        state.selectionMask.setRect(
          Math.round(transformState.x),
          Math.round(transformState.y),
          nw,
          nh
        );

        set({
          transformState: defaultTransformState,
          layers: [...state.layers],
          selectionMask: state.selectionMask,
        });
        state.pushHistory(`Transform selection (${layer.name})`);
        return;
      }

      // Case 3: Transform Whole Layer
      if (!transformState.originalSnapshot) {
        set({ transformState: defaultTransformState });
        return;
      }

      // Case 3a: On-canvas Perspective Transform
      if (transformState.mode === 'perspective' && transformState.quad) {
        const localQuad = transformState.quad.map((p) => ({
          x: p.x - layer.x,
          y: p.y - layer.y,
        })) as Quad;
        applyPerspectiveToLayer(layer, localQuad);
        set({
          transformState: defaultTransformState,
          layers: [...state.layers],
        });
        state.pushHistory(`Perspective ${layer.name}`);
        return;
      }

      // Case 3b: On-canvas Warp Grid Transform
      if (transformState.mode === 'warp' && transformState.warpGrid) {
        const localGrid = {
          cols: transformState.warpGrid.cols,
          rows: transformState.warpGrid.rows,
          points: transformState.warpGrid.points.map((p) => ({
            x: p.x - layer.x,
            y: p.y - layer.y,
          })),
        };
        applyWarpGridToLayer(layer, localGrid);
        set({
          transformState: defaultTransformState,
          layers: [...state.layers],
        });
        state.pushHistory(`Warp ${layer.name}`);
        return;
      }

      const rad = transformState.rotation || 0;
      const tanX = Math.tan(transformState.skewX || 0);
      const tanY = Math.tan(transformState.skewY || 0);
      const nw = Math.max(1, Math.round(Math.abs(transformState.width * transformState.scaleX)));
      const nh = Math.max(1, Math.round(Math.abs(transformState.height * transformState.scaleY)));

      if (Math.abs(rad) < 0.001 && Math.abs(tanX) < 0.001 && Math.abs(tanY) < 0.001) {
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
        const corners = [
          [-nw / 2, -nh / 2],
          [nw / 2, -nh / 2],
          [nw / 2, nh / 2],
          [-nw / 2, nh / 2],
        ];
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;

        for (const [ccx, ccy] of corners) {
          const kx = ccx + tanX * ccy;
          const ky = ccy + tanY * ccx;
          const rx = kx * cos - ky * sin;
          const ry = kx * sin + ky * cos;
          if (rx < minX) minX = rx;
          if (rx > maxX) maxX = rx;
          if (ry < minY) minY = ry;
          if (ry > maxY) maxY = ry;
        }

        const bbW = Math.max(1, Math.ceil(maxX - minX));
        const bbH = Math.max(1, Math.ceil(maxY - minY));
        const newCanvas = createCanvas(bbW, bbH);
        const nCtx = newCanvas.getContext('2d');
        if (nCtx) {
          nCtx.imageSmoothingEnabled = true;
          nCtx.imageSmoothingQuality = 'high';
          nCtx.translate(bbW / 2, bbH / 2);
          if (rad) nCtx.rotate(rad);
          if (tanX || tanY) nCtx.transform(1, tanY, tanX, 1, 0, 0);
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

      layer.invalidateRenderCache();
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
        state.pushHistory('Clear layer');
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
      state.pushHistory('Clear selection');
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

    initDocument: ({ name = 'PhotoEditooo-canvas-1', width, height, fillWhite = true }) => {
      const state = get();
      const currentDocs = syncCurrentSession(state);
      state.resetDocumentState();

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
      const docHistory = new HistoryManager(25);
      docHistory.pushState('New document', layers, bgLayer.id, width, height);
      history = docHistory;

      const newId = createDocumentId('doc');
      const newSession: DocumentSession = {
        id: newId,
        name,
        width,
        height,
        zoom: 1.0,
        pan: { x: 40, y: 30 },
        layers,
        activeLayerId: bgLayer.id,
        selectedLayerIds: [bgLayer.id],
        isDirty: false,
        history: docHistory,
        historyEntries: docHistory.getEntries(),
        guides: [],
        lastSavedAt: Date.now(),
      };

      set({
        documents: [...currentDocs, newSession],
        activeDocumentId: newId,
        document: {
          id: newId,
          name,
          width,
          height,
          zoom: 1.0,
          pan: { x: 40, y: 30 },
          activeLayerId: bgLayer.id,
        },
        layers,
        activeLayerId: bgLayer.id,
        selectedLayerIds: [bgLayer.id],
        history: docHistory,
        historyEntries: docHistory.getEntries(),
        hasDocument: true,
        isWelcomeScreen: false,
        activeTool: 'move',
        isDirty: false,
        lastSavedAt: Date.now(),
        discardConfirmation: null,
      });
      get().captureBeforeSnapshot();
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

    addLayer: (nameOrLayer) => {
      const state = get();
      if (state.transformState.active) {
        state.commitTransform();
      }

      const count = state.layers.length;
      let layer: Layer;
      if (nameOrLayer instanceof Layer) {
        layer = nameOrLayer;
      } else {
        layer = new Layer({
          name: nameOrLayer || `Layer ${count + 1}`,
          width: state.document.width,
          height: state.document.height,
        });
      }

      const activeIdx = state.layers.findIndex((l) => l.id === state.activeLayerId);
      const newLayers = [...state.layers];
      if (activeIdx >= 0) {
        // Insert directly above active layer
        newLayers.splice(activeIdx + 1, 0, layer);
      } else {
        newLayers.push(layer);
      }

      history.pushState(`New layer: ${layer.name}`, newLayers, layer.id);

      set({
        layers: newLayers,
        activeLayerId: layer.id,
        selectedLayerIds: [layer.id],
        historyEntries: history.getEntries(),
        isDirty: true,
      });

      return layer;
    },

    duplicateLayer: (id) => {
      const state = get();
      if (state.transformState.active) {
        state.commitTransform();
      }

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
        selectedLayerIds: [clone.id],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    duplicateSelectedLayers: () => {
      const state = get();
      if (state.transformState.active) {
        state.commitTransform();
      }
      const selectedSet = new Set(normalizeSelectedLayerIds(state.layers, state.activeLayerId, state.selectedLayerIds));
      const targets = state.layers.filter((l) => selectedSet.has(l.id));
      if (targets.length === 0) return;
      if (targets.length === 1) {
        get().duplicateLayer(targets[0].id);
        return;
      }

      const topIndex = state.layers.reduce((max, l, idx) => (selectedSet.has(l.id) ? idx : max), -1);
      const clones = targets.map((t) => t.clone());
      const newLayers = [...state.layers];
      newLayers.splice(topIndex + 1, 0, ...clones);

      const cloneIds = clones.map((c) => c.id);
      const nextActiveId = cloneIds[cloneIds.length - 1];
      history.pushState(`Duplicate ${clones.length} layers`, newLayers, nextActiveId);

      set({
        layers: newLayers,
        activeLayerId: nextActiveId,
        selectedLayerIds: cloneIds,
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    deleteLayer: (id) => {
      const state = get();
      if (state.layers.length <= 1) return; // Keep at least one layer

      const newLayers = state.layers.filter((l) => l.id !== id);
      const remainingSelected = state.selectedLayerIds.filter(
        (sid) => sid !== id && newLayers.some((l) => l.id === sid)
      );
      const fallbackActive =
        state.activeLayerId !== id && newLayers.some((l) => l.id === state.activeLayerId)
          ? state.activeLayerId
          : remainingSelected[remainingSelected.length - 1] ??
            newLayers[Math.max(0, newLayers.length - 1)].id;
      const nextSelected = normalizeSelectedLayerIds(newLayers, fallbackActive, remainingSelected);

      history.pushState('Delete layer', newLayers, fallbackActive);

      set({
        layers: newLayers,
        activeLayerId: fallbackActive,
        selectedLayerIds: nextSelected,
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    deleteSelectedLayers: () => {
      const state = get();
      if (state.layers.length <= 1) return;
      const selectedSet = new Set(normalizeSelectedLayerIds(state.layers, state.activeLayerId, state.selectedLayerIds));
      if (selectedSet.size <= 1) {
        const targetId = Array.from(selectedSet)[0] ?? state.activeLayerId;
        if (targetId) get().deleteLayer(targetId);
        return;
      }

      let newLayers = state.layers.filter((l) => !selectedSet.has(l.id));
      // Always keep at least one layer in the document.
      if (newLayers.length === 0) {
        newLayers = [state.layers[0]];
      }
      const deletedCount = state.layers.length - newLayers.length;
      if (deletedCount === 0) return;

      const newActive = newLayers[Math.max(0, newLayers.length - 1)].id;
      history.pushState(`Delete ${deletedCount} layers`, newLayers, newActive);

      set({
        layers: newLayers,
        activeLayerId: newActive,
        selectedLayerIds: [newActive],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    selectLayer: (id, mode = 'single') => {
      const state = get();
      const targetExists = state.layers.some((l) => l.id === id);
      if (!targetExists) return;

      const currentSelected = normalizeSelectedLayerIds(
        state.layers,
        state.activeLayerId,
        state.selectedLayerIds
      );

      if (mode === 'single') {
        set({ activeLayerId: id, selectedLayerIds: [id] });
        return;
      }

      if (mode === 'toggle') {
        if (currentSelected.includes(id)) {
          // Never deselect the last remaining layer.
          if (currentSelected.length <= 1) return;
          const remaining = currentSelected.filter((sid) => sid !== id);
          const nextActive =
            state.activeLayerId === id ? remaining[remaining.length - 1] : state.activeLayerId;
          set({
            activeLayerId: nextActive,
            selectedLayerIds: remaining,
          });
        } else {
          set({
            activeLayerId: id,
            selectedLayerIds: [...currentSelected, id],
          });
        }
        return;
      }

      // Range selection from the active layer to `id`.
      const activeIdx = state.layers.findIndex((l) => l.id === state.activeLayerId);
      const targetIdx = state.layers.findIndex((l) => l.id === id);
      if (activeIdx === -1 || targetIdx === -1) {
        set({ activeLayerId: id, selectedLayerIds: [id] });
        return;
      }
      const start = Math.min(activeIdx, targetIdx);
      const end = Math.max(activeIdx, targetIdx);
      const rangeIds = state.layers.slice(start, end + 1).map((l) => l.id);
      set({
        activeLayerId: id,
        selectedLayerIds: rangeIds,
      });
    },

    setLayerVisibility: (id, visible) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (layer) {
        layer.setVisible(visible);
        const newLayers = [...state.layers];
        history.pushState(
          `${visible ? 'Show' : 'Hide'} layer (${layer.name})`,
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

    toggleSelectedLayersVisibility: (visible) => {
      const state = get();
      const selectedIds = normalizeSelectedLayerIds(
        state.layers,
        state.activeLayerId,
        state.selectedLayerIds
      );
      const selectedLayers = state.layers.filter((l) => selectedIds.includes(l.id));
      if (selectedLayers.length === 0) return;

      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId) ?? selectedLayers[0];
      const nextVisible = visible ?? !activeLayer.visible;
      for (const layer of selectedLayers) {
        layer.setVisible(nextVisible);
      }

      const newLayers = [...state.layers];
      const label =
        selectedLayers.length > 1
          ? `${nextVisible ? 'Show' : 'Hide'} ${selectedLayers.length} Layers`
          : `${nextVisible ? 'Show' : 'Hide'} Layer (${selectedLayers[0].name})`;
      history.pushState(label, newLayers, state.activeLayerId);
      set({
        layers: newLayers,
        historyEntries: history.getEntries(),
        isDirty: true,
      });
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
          `Blend mode: ${blendMode} (${layer.name})`,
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
          `${locked ? 'Lock' : 'Unlock'} layer (${layer.name})`,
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

    setLayerLockTransparent: (id, lock) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (layer) {
        layer.setLockTransparent(lock);
        set({ layers: [...state.layers], isDirty: true });
      }
    },

    setLayerLockPixels: (id, lock) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (layer) {
        layer.setLockPixels(lock);
        set({ layers: [...state.layers], isDirty: true });
      }
    },

    setLayerLockPosition: (id, lock) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (layer) {
        layer.setLockPosition(lock);
        set({ layers: [...state.layers], isDirty: true });
      }
    },

    setLayerPosition: (id, x, y, commitHistory = true) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === id);
      if (!layer || layer.locked || layer.lockPosition) return;
      const nextX = Math.round(Number.isFinite(x) ? x : layer.x);
      const nextY = Math.round(Number.isFinite(y) ? y : layer.y);
      if (nextX === layer.x && nextY === layer.y && !commitHistory) return;
      layer.setPosition(nextX, nextY);
      set({ layers: [...state.layers], isDirty: true });
      if (commitHistory) {
        get().pushHistory(`Position layer (${layer.name})`);
      }
    },

    flipLayer: (direction, id) => {
      const state = get();
      const targetId = id || state.activeLayerId;
      const layer = state.layers.find((l) => l.id === targetId);
      if (!layer || layer.locked || layer.lockPixels) return;

      flipLayerPixels(layer, direction);
      keepShapeInStep(layer, { flip: direction });

      set({ layers: [...state.layers], isDirty: true });
      get().pushHistory(`Flip ${direction === 'horizontal' ? 'horizontal' : 'vertical'} (${layer.name})`);
    },

    rotateLayer90: (clockwise = true, id) => {
      const state = get();
      const targetId = id || state.activeLayerId;
      const layer = state.layers.find((l) => l.id === targetId);
      if (!layer || layer.locked || layer.lockPixels) return;

      // Counter-clockwise is three clockwise quarter turns; the mask turns too.
      for (let i = 0; i < (clockwise ? 1 : 3); i++) rotateLayerPixelsCW(layer);
      keepShapeInStep(layer, { turns: clockwise ? 1 : 3 });

      set({ layers: [...state.layers], isDirty: true });
      get().pushHistory(`Rotate 90° ${clockwise ? 'clockwise' : 'counterclockwise'} (${layer.name})`);
    },

    alignLayer: (type) => {
      const { activeLayerId, layers, document } = get();
      const layer = layers.find((l) => l.id === activeLayerId);
      if (!layer || layer.locked || layer.lockPosition) return;

      let newX = layer.x;
      let newY = layer.y;

      if (type === 'left') newX = 0;
      else if (type === 'center-h') newX = Math.round((document.width - layer.width) / 2);
      else if (type === 'right') newX = document.width - layer.width;
      else if (type === 'top') newY = 0;
      else if (type === 'center-v') newY = Math.round((document.height - layer.height) / 2);
      else if (type === 'bottom') newY = document.height - layer.height;

      layer.setPosition(newX, newY);
      set({ layers: [...layers], isDirty: true });
      get().pushHistory(`Align layer (${type})`);
    },

    distributeLayers: (axis) => {
      const { layers } = get();
      // Groups have no pixels of their own; distributing them would be misleading.
      const targets = layers.filter((l) => !l.isGroup && l.type !== 'group');
      if (targets.length < 3) return;

      const centerOf = (layer: Layer) =>
        axis === 'horizontal' ? layer.x + layer.width / 2 : layer.y + layer.height / 2;

      const sorted = [...targets].sort((a, b) => centerOf(a) - centerOf(b));
      const firstCenter = centerOf(sorted[0]);
      const lastCenter = centerOf(sorted[sorted.length - 1]);
      const step = (lastCenter - firstCenter) / (sorted.length - 1);
      if (!Number.isFinite(step) || step === 0) return;

      let moved = 0;
      for (let i = 1; i < sorted.length - 1; i++) {
        const layer = sorted[i];
        if (layer.locked || layer.lockPosition) continue;
        const targetCenter = Math.round(firstCenter + step * i);
        if (axis === 'horizontal') {
          const nextX = Math.round(targetCenter - layer.width / 2);
          if (nextX !== layer.x) {
            layer.setPosition(nextX, layer.y);
            moved++;
          }
        } else {
          const nextY = Math.round(targetCenter - layer.height / 2);
          if (nextY !== layer.y) {
            layer.setPosition(layer.x, nextY);
            moved++;
          }
        }
      }

      if (moved === 0) return;
      set({ layers: [...get().layers], isDirty: true });
      get().pushHistory(
        `Distribute ${axis === 'horizontal' ? 'Horizontally' : 'Vertically'} (${sorted.length} layers)`
      );
    },

    saveSelection: (name) => {
      const state = get();
      if (!state.hasDocument || !state.selectionMask.hasSelection()) return false;

      const { width, height } = state.document;
      const mask = state.selectionMask.getMaskData(width, height);
      const entry: SavedSelection = {
        id: 'sel_' + Math.random().toString(36).substring(2, 9),
        name: name?.trim() || `Selection ${state.savedSelections.length + 1}`,
        mask,
        width,
        height,
        createdAt: Date.now(),
      };

      set({
        savedSelections: [...state.savedSelections, entry],
        isDirty: true,
      });
      return true;
    },

    loadSelection: (id) => {
      const state = get();
      const entry = state.savedSelections.find((selection) => selection.id === id);
      if (!entry) return false;

      const { width, height } = state.document;
      // Saved selections belong to the document they were captured on.
      if (entry.width !== width || entry.height !== height) return false;

      state.selectionMask.syncFromMaskData(new Uint8Array(entry.mask), width, height);
      set({ selectionMask: state.selectionMask, isDirty: true });
      get().pushHistory(`Load selection (${entry.name})`);
      return true;
    },

    deleteSavedSelection: (id) => {
      set((state) => ({
        savedSelections: state.savedSelections.filter((selection) => selection.id !== id),
      }));
    },

    addSmartFilter: (layerId, filter, params = {}, name) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === layerId);
      if (!layer || layer.locked) return false;

      const entry: SmartFilter = {
        id: 'fx_' + Math.random().toString(36).substring(2, 9),
        filter,
        params: { ...params },
        enabled: true,
        name: name ?? filter.replace(/-/g, ' '),
      };
      layer.addFilter(entry);

      set({ layers: [...state.layers], isDirty: true });
      state.pushHistory(`Smart filter (${entry.name})`);
      return true;
    },

    setSmartFilterEnabled: (layerId, filterId, enabled) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === layerId);
      if (!layer || layer.locked) return;

      layer.setFilterEnabled(filterId, enabled);
      set({ layers: [...state.layers], isDirty: true });
      state.pushHistory(`${enabled ? 'Enable' : 'Disable'} smart filter`);
    },

    editSmartFilter: (layerId, filterId) => {
      const layer = get().layers.find((l) => l.id === layerId);
      if (!layer || layer.locked) return;
      if (!layer.filters.some((filter) => filter.id === filterId)) return;

      set({
        activeLayerId: layerId,
        selectedLayerIds: [layerId],
        smartFilterEdit: { layerId, filterId },
        modalOpen: 'filter-gallery',
        isSidebarOpen: false,
      });
    },

    updateSmartFilter: (layerId, filterId, params) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === layerId);
      if (!layer || layer.locked) return;
      const existing = layer.filters.find((filter) => filter.id === filterId);
      if (!existing) return;

      layer.updateFilterParams(filterId, params);
      set({ layers: [...state.layers], isDirty: true });
      state.pushHistory(`Edit smart filter (${existing.name ?? existing.filter})`);
    },

    removeSmartFilters: (layerId) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === layerId);
      if (!layer || layer.locked || layer.filters.length === 0) return;

      layer.clearFilters();
      set({ layers: [...state.layers], isDirty: true });
      state.pushHistory('Remove smart filters');
    },

    createGradientFillLayer: () => {
      const { addLayer, toolOptions, document, foregroundColor, backgroundColor } = get();
      const newLayer = addLayer('Gradient Fill 1');
      const gradTool = new GradientTool({
        type: toolOptions.gradientType,
        opacity: toolOptions.gradientOpacity,
        reverse: toolOptions.gradientReverse,
        blendMode: toolOptions.gradientBlendMode,
        dither: toolOptions.gradientDither,
      });
      gradTool.render(
        { x: 0, y: 0 },
        { x: document.width, y: document.height },
        newLayer,
        [
          { offset: 0, color: foregroundColor },
          { offset: 1, color: backgroundColor },
        ]
      );
      set({ layers: [...get().layers], isDirty: true });
      get().pushHistory('New gradient fill layer');
    },

    addLayerMask: (layerId, fillWhite = true) => {
      const state = get();
      const id = layerId || state.activeLayerId;
      const target = state.layers.find((l) => l.id === id);
      if (!target || target.maskCanvas) return;

      target.addMask(fillWhite);
      history.pushState(`Add layer mask (${target.name})`, state.layers, target.id);
      set({
        layers: [...state.layers],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    removeLayerMask: (layerId) => {
      const state = get();
      const id = layerId || state.activeLayerId;
      const target = state.layers.find((l) => l.id === id);
      if (!target || !target.maskCanvas) return;

      target.removeMask();
      history.pushState(`Delete layer mask (${target.name})`, state.layers, target.id);
      set({
        layers: [...state.layers],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    toggleLayerMaskEnabled: (layerId) => {
      const state = get();
      const id = layerId || state.activeLayerId;
      const target = state.layers.find((l) => l.id === id);
      if (!target || !target.maskCanvas) return;

      target.setMaskEnabled(!target.maskEnabled);
      history.pushState(
        `${target.maskEnabled ? 'Enable' : 'Disable'} layer mask (${target.name})`,
        state.layers,
        target.id
      );
      set({
        layers: [...state.layers],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    setLayerEditingTarget: (layerId, target) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === layerId);
      if (layer) {
        layer.setEditingTarget(target);
        set({ layers: [...state.layers] });
      }
    },

    toggleClippingMask: (layerId) => {
      const state = get();
      const id = layerId || state.activeLayerId;
      const target = state.layers.find((l) => l.id === id);
      if (!target) return;

      target.setClippingMask(!target.clippingMask);
      history.pushState(
        `${target.clippingMask ? 'Create' : 'Release'} clipping mask (${target.name})`,
        state.layers,
        target.id
      );
      set({
        layers: [...state.layers],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    createLayerGroup: (name) => {
      const state = get();
      const count = state.layers.filter((l) => l.isGroup).length;
      const groupLayer = new Layer({
        name: name || `Group ${count + 1}`,
        width: state.document.width,
        height: state.document.height,
        isGroup: true,
        type: 'group',
      });

      const activeIndex = state.layers.findIndex((l) => l.id === state.activeLayerId);
      const newLayers = [...state.layers];
      if (activeIndex !== -1) {
        newLayers.splice(activeIndex + 1, 0, groupLayer);
      } else {
        newLayers.push(groupLayer);
      }

      history.pushState(`New group (${groupLayer.name})`, newLayers, groupLayer.id);
      set({
        layers: newLayers,
        activeLayerId: groupLayer.id,
        selectedLayerIds: [groupLayer.id],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
      return groupLayer;
    },

    groupSelectedLayers: () => {
      const state = get();
      const selectedIds = normalizeSelectedLayerIds(
        state.layers,
        state.activeLayerId,
        state.selectedLayerIds
      );
      const targets = state.layers.filter((l) => selectedIds.includes(l.id));
      if (targets.length === 0) return;

      const count = state.layers.filter((l) => l.isGroup).length;
      const groupLayer = new Layer({
        name: `Group ${count + 1}`,
        width: state.document.width,
        height: state.document.height,
        isGroup: true,
        type: 'group',
      });

      const selectedSet = new Set(targets.map((t) => t.id));
      let topIndex = -1;
      for (let i = 0; i < state.layers.length; i++) {
        if (selectedSet.has(state.layers[i].id)) {
          state.layers[i].groupId = groupLayer.id;
          topIndex = i;
        }
      }

      const newLayers = [...state.layers];
      newLayers.splice(topIndex + 1, 0, groupLayer);

      history.pushState(`Group layers (${groupLayer.name})`, newLayers, groupLayer.id);
      set({
        layers: newLayers,
        activeLayerId: groupLayer.id,
        selectedLayerIds: [groupLayer.id],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    toggleGroupExpanded: (groupId) => {
      const state = get();
      const group = state.layers.find((l) => l.id === groupId);
      if (group) {
        group.expanded = !group.expanded;
        set({ layers: [...state.layers] });
      }
    },

    addAdjustmentLayer: (type, params = {}) => {
      const state = get();
      const count = state.layers.filter((l) => l.type === 'adjustment').length;
      const typeLabels: Record<string, string> = {
        'brightness-contrast': 'Brightness/Contrast',
        'hue-saturation': 'Hue/Saturation',
        'levels': 'Levels',
        'curves': 'Curves',
        'invert': 'Invert',
        'black-white': 'Black & White',
        'sepia': 'Sepia',
        'threshold': 'Threshold',
        'posterize': 'Posterize',
      };
      const label = typeLabels[type] || 'Adjustment';

      const adjLayer = new Layer({
        name: `${label} ${count + 1}`,
        width: state.document.width,
        height: state.document.height,
        type: 'adjustment',
        adjustment: {
          type,
          params,
        },
      });

      // Adjustment layers come with a layer mask automatically
      adjLayer.addMask(true);

      const activeIndex = state.layers.findIndex((l) => l.id === state.activeLayerId);
      const newLayers = [...state.layers];
      if (activeIndex !== -1) {
        newLayers.splice(activeIndex + 1, 0, adjLayer);
      } else {
        newLayers.push(adjLayer);
      }

      history.pushState(`New adjustment layer (${adjLayer.name})`, newLayers, adjLayer.id);
      set({
        layers: newLayers,
        activeLayerId: adjLayer.id,
        selectedLayerIds: [adjLayer.id],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
      return adjLayer;
    },

    setLayerColorLabel: (layerId, label) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === layerId);
      if (layer) {
        layer.setColorLabel(label);
        set({ layers: [...state.layers], isDirty: true });
      }
    },

    reorderLayers: (startIndex, endIndex) => {
      const state = get();
      const newLayers = [...state.layers];
      const [removed] = newLayers.splice(startIndex, 1);
      newLayers.splice(endIndex, 0, removed);

      history.pushState('Reorder layers', newLayers, state.activeLayerId);

      set({
        layers: newLayers,
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    bringForward: (id?: string) => {
      const state = get();
      const targetId = id || state.activeLayerId;
      const idx = state.layers.findIndex((l) => l.id === targetId);
      if (idx < 0 || idx >= state.layers.length - 1) return;
      get().reorderLayers(idx, idx + 1);
    },

    sendBackward: (id?: string) => {
      const state = get();
      const targetId = id || state.activeLayerId;
      const idx = state.layers.findIndex((l) => l.id === targetId);
      if (idx <= 0) return;
      get().reorderLayers(idx, idx - 1);
    },

    bringToFront: (id?: string) => {
      const state = get();
      const targetId = id || state.activeLayerId;
      const idx = state.layers.findIndex((l) => l.id === targetId);
      if (idx < 0 || idx === state.layers.length - 1) return;
      get().reorderLayers(idx, state.layers.length - 1);
    },

    sendToBack: (id?: string) => {
      const state = get();
      const targetId = id || state.activeLayerId;
      const idx = state.layers.findIndex((l) => l.id === targetId);
      if (idx <= 0) return;
      get().reorderLayers(idx, 0);
    },

    mergeVisibleLayers: () => {
      const state = get();
      if (state.layers.length <= 1) return;
      const visibleLayers = state.layers.filter((l) => l.visible);
      if (visibleLayers.length <= 1) return;

      const docW = state.document.width;
      const docH = state.document.height;

      const mergedLayer = new Layer({
        name: 'Merged Layers',
        width: docW,
        height: docH,
        x: 0,
        y: 0,
        opacity: 1,
        blendMode: 'source-over',
      });

      Compositor.compositeLayers(visibleLayers, mergedLayer.ctx, docW, docH, true);

      const firstVisibleIdx = state.layers.findIndex((l) => l.visible);
      const newLayers: Layer[] = [];

      for (let i = 0; i < state.layers.length; i++) {
        const l = state.layers[i];
        if (i === firstVisibleIdx) {
          newLayers.push(mergedLayer);
        } else if (!l.visible) {
          newLayers.push(l);
        }
      }

      history.pushState('Merge visible', newLayers, mergedLayer.id);
      set({
        layers: newLayers,
        activeLayerId: mergedLayer.id,
        selectedLayerIds: [mergedLayer.id],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    mergeSelectedLayers: () => {
      const state = get();
      const selectedIds = normalizeSelectedLayerIds(
        state.layers,
        state.activeLayerId,
        state.selectedLayerIds
      );
      if (selectedIds.length < 2) return;

      const selectedSet = new Set(selectedIds);
      const selectedLayers = state.layers.filter((l) => selectedSet.has(l.id));
      if (selectedLayers.length < 2) return;

      const docW = state.document.width;
      const docH = state.document.height;
      const bottomSelectedIdx = state.layers.findIndex((l) => selectedSet.has(l.id));
      const bottomLayer = state.layers[bottomSelectedIdx];

      const mergedLayer = new Layer({
        name: bottomLayer ? `${bottomLayer.name} (Merged)` : 'Merged Layers',
        width: docW,
        height: docH,
        x: 0,
        y: 0,
        opacity: 1,
        blendMode: 'source-over',
      });

      Compositor.compositeLayers(selectedLayers, mergedLayer.ctx, docW, docH, true);

      const newLayers: Layer[] = [];
      for (let i = 0; i < state.layers.length; i++) {
        const l = state.layers[i];
        if (i === bottomSelectedIdx) {
          newLayers.push(mergedLayer);
        } else if (!selectedSet.has(l.id)) {
          newLayers.push(l);
        }
      }

      history.pushState(`Merge ${selectedLayers.length} layers`, newLayers, mergedLayer.id);
      set({
        layers: newLayers,
        activeLayerId: mergedLayer.id,
        selectedLayerIds: [mergedLayer.id],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    flattenImage: () => {
      const state = get();
      if (state.layers.length === 0) return;

      const docW = state.document.width;
      const docH = state.document.height;

      const flatLayer = new Layer({
        name: 'Background',
        width: docW,
        height: docH,
        x: 0,
        y: 0,
        opacity: 1,
        blendMode: 'source-over',
      });

      flatLayer.ctx.fillStyle = '#ffffff';
      flatLayer.ctx.fillRect(0, 0, docW, docH);

      Compositor.compositeLayers(state.layers, flatLayer.ctx, docW, docH, false);

      const newLayers = [flatLayer];
      history.pushState('Flatten image', newLayers, flatLayer.id);
      set({
        layers: newLayers,
        activeLayerId: flatLayer.id,
        selectedLayerIds: [flatLayer.id],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    copyLayerStyles: (id?: string) => {
      const state = get();
      const targetId = id || state.activeLayerId;
      const layer = state.layers.find((l) => l.id === targetId);
      if (!layer || !layer.styles) return;
      set({ copiedLayerStyles: JSON.parse(JSON.stringify(layer.styles)) });
    },

    pasteLayerStyles: (id?: string) => {
      const state = get();
      if (!state.copiedLayerStyles) return;
      const targetId = id || state.activeLayerId;
      const layer = state.layers.find((l) => l.id === targetId);
      if (!layer || layer.locked) return;
      layer.styles = JSON.parse(JSON.stringify(state.copiedLayerStyles));
      Compositor.clearStrokeCache(layer);
      history.pushState(`Paste layer style (${layer.name})`, [...state.layers], layer.id);
      set({
        layers: [...state.layers],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    clearLayerStyles: (id?: string) => {
      const state = get();
      const targetId = id || state.activeLayerId;
      const layer = state.layers.find((l) => l.id === targetId);
      if (!layer || layer.locked || !layer.styles) return;
      layer.styles = {};
      Compositor.clearStrokeCache(layer);
      history.pushState(`Clear layer style (${layer.name})`, [...state.layers], layer.id);
      set({
        layers: [...state.layers],
        historyEntries: history.getEntries(),
        isDirty: true,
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
        selectedLayerIds: [bottom.id],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    layerViaCopy: () => {
      const state = get();
      if (state.transformState.active) {
        state.commitTransform();
      }

      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer) return;

      if (!state.selectionMask.hasSelection()) {
        state.duplicateLayer(activeLayer.id);
        return;
      }

      const bounds = state.selectionMask.getBounds();
      if (!bounds) return;

      // Clip selection bounds to activeLayer's bounding box
      const selLeft = Math.max(activeLayer.x, bounds.x);
      const selTop = Math.max(activeLayer.y, bounds.y);
      const selRight = Math.min(activeLayer.x + activeLayer.width, bounds.x + bounds.width);
      const selBottom = Math.min(activeLayer.y + activeLayer.height, bounds.y + bounds.height);

      const selW = Math.max(1, Math.round(selRight - selLeft));
      const selH = Math.max(1, Math.round(selBottom - selTop));

      if (selRight <= selLeft || selBottom <= selTop) {
        return;
      }

      // Create tightly-bounded layer (only allocates memory for the selected area)
      const newLayer = new Layer({
        name: `${activeLayer.name} copy`,
        width: selW,
        height: selH,
        x: selLeft,
        y: selTop,
        opacity: activeLayer.opacity,
        blendMode: activeLayer.blendMode,
      });

      newLayer.ctx.save();
      // Apply selection mask clip translated to newLayer coordinates (0, 0 is at selLeft, selTop)
      state.selectionMask.applyClip(newLayer.ctx, selLeft, selTop);
      // Draw activeLayer content offset so that (selLeft, selTop) lines up with newLayer (0, 0)
      newLayer.ctx.drawImage(
        activeLayer.canvas,
        -(selLeft - activeLayer.x),
        -(selTop - activeLayer.y)
      );
      newLayer.ctx.restore();

      // Clear selection mask after copy so the new layer can be manipulated immediately without obstruction
      state.selectionMask.clear();

      const activeIdx = state.layers.findIndex((l) => l.id === activeLayer.id);
      const newLayers = [...state.layers];
      newLayers.splice(activeIdx + 1, 0, newLayer);

      history.pushState(
        `Layer via copy (${newLayer.name})`,
        newLayers,
        newLayer.id
      );

      set({
        layers: newLayers,
        activeLayerId: newLayer.id,
        selectedLayerIds: [newLayer.id],
        selectionMask: state.selectionMask,
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    layerViaCut: () => {
      const state = get();
      if (state.transformState.active) {
        state.commitTransform();
      }

      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || activeLayer.locked) return;

      if (!state.selectionMask.hasSelection()) {
        return;
      }

      const bounds = state.selectionMask.getBounds();
      if (!bounds) return;

      // Clip selection bounds to activeLayer's bounding box
      const selLeft = Math.max(activeLayer.x, bounds.x);
      const selTop = Math.max(activeLayer.y, bounds.y);
      const selRight = Math.min(activeLayer.x + activeLayer.width, bounds.x + bounds.width);
      const selBottom = Math.min(activeLayer.y + activeLayer.height, bounds.y + bounds.height);

      const selW = Math.max(1, Math.round(selRight - selLeft));
      const selH = Math.max(1, Math.round(selBottom - selTop));

      if (selRight <= selLeft || selBottom <= selTop) {
        return;
      }

      // 1. Create tightly-bounded new layer with copied pixels
      const newLayer = new Layer({
        name: `${activeLayer.name} cut`,
        width: selW,
        height: selH,
        x: selLeft,
        y: selTop,
        opacity: activeLayer.opacity,
        blendMode: activeLayer.blendMode,
      });

      newLayer.ctx.save();
      state.selectionMask.applyClip(newLayer.ctx, selLeft, selTop);
      newLayer.ctx.drawImage(
        activeLayer.canvas,
        -(selLeft - activeLayer.x),
        -(selTop - activeLayer.y)
      );
      newLayer.ctx.restore();

      // 2. Erase cut pixels from source layer
      activeLayer.ctx.save();
      activeLayer.ctx.globalCompositeOperation = 'destination-out';
      state.selectionMask.applyClip(activeLayer.ctx, activeLayer.x, activeLayer.y);
      activeLayer.ctx.fillStyle = '#000000';
      activeLayer.ctx.fillRect(0, 0, activeLayer.width, activeLayer.height);
      activeLayer.ctx.restore();

      // Clear selection mask after cut
      state.selectionMask.clear();

      const activeIdx = state.layers.findIndex((l) => l.id === activeLayer.id);
      const newLayers = [...state.layers];
      newLayers.splice(activeIdx + 1, 0, newLayer);

      history.pushState(
        `Layer via cut (${newLayer.name})`,
        newLayers,
        newLayer.id
      );

      set({
        layers: newLayers,
        activeLayerId: newLayer.id,
        selectedLayerIds: [newLayer.id],
        selectionMask: state.selectionMask,
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    fillSelection: (color?: string) => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || activeLayer.locked) return;

      const fillColor = color || state.foregroundColor;
      activeLayer.ctx.save();
      if (state.selectionMask.hasSelection()) {
        state.selectionMask.applyClip(activeLayer.ctx, activeLayer.x, activeLayer.y);
      }
      activeLayer.ctx.fillStyle = fillColor;
      activeLayer.ctx.fillRect(0, 0, activeLayer.width, activeLayer.height);
      activeLayer.ctx.restore();

      const newLayers = [...state.layers];
      history.pushState(`Fill selection (${fillColor})`, newLayers, state.activeLayerId);
      set({
        layers: newLayers,
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    strokeSelection: (color?: string, strokeWidth: number = 2) => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || activeLayer.locked || !state.selectionMask.hasSelection() || !state.selectionMask.rect) return;

      const strokeColor = color || state.foregroundColor;
      const mask = state.selectionMask;
      const ctx = activeLayer.ctx;

      ctx.save();
      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = strokeWidth;

      const ox = activeLayer.x;
      const oy = activeLayer.y;

      if (mask.type === 'rect' && mask.rect) {
        ctx.strokeRect(mask.rect.x - ox, mask.rect.y - oy, mask.rect.width, mask.rect.height);
      } else if (mask.type === 'ellipse' && mask.rect) {
        const cx = mask.rect.x - ox + mask.rect.width / 2;
        const cy = mask.rect.y - oy + mask.rect.height / 2;
        const rx = mask.rect.width / 2;
        const ry = mask.rect.height / 2;
        ctx.beginPath();
        ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else if (mask.type === 'lasso' && mask.points.length > 2) {
        ctx.beginPath();
        ctx.moveTo(mask.points[0].x - ox, mask.points[0].y - oy);
        for (let i = 1; i < mask.points.length; i++) {
          ctx.lineTo(mask.points[i].x - ox, mask.points[i].y - oy);
        }
        ctx.closePath();
        ctx.stroke();
      }
      ctx.restore();

      const newLayers = [...state.layers];
      history.pushState(`Stroke selection (${strokeWidth}px)`, newLayers, state.activeLayerId);
      set({
        layers: newLayers,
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

    straightenDocument: (angleDeg: number, crop: boolean) => {
      const state = get();
      if (!state.hasDocument || Math.abs(angleDeg) < 0.05) return;
      const size = straightenLayers(state.layers, state.document.width, state.document.height, angleDeg, crop);
      // A selection drawn before would no longer line up with the turned pixels.
      state.selectionMask.clear();
      set({
        document: { ...state.document, width: size.width, height: size.height },
        layers: [...state.layers],
        selectionMask: state.selectionMask,
      });
      state.pushHistory(`Straighten ${angleDeg > 0 ? '+' : ''}${angleDeg.toFixed(1)}°`);
      get().fitToScreen();
    },

    resampleDocument: (newWidth: number, newHeight: number, quality: 'bilinear' | 'nearest' = 'bilinear') => {
      const state = get();
      if (!state.hasDocument) return;
      const oldW = state.document.width;
      const oldH = state.document.height;
      const { width: nw, height: nh } = clampDimensions(newWidth, newHeight);
      if (nw === oldW && nh === oldH) return;

      const scaleX = nw / oldW;
      const scaleY = nh / oldH;

      for (const layer of state.layers) {
        layer.x = Math.round(layer.x * scaleX);
        layer.y = Math.round(layer.y * scaleY);
        layer.resample(Math.max(1, Math.round(layer.width * scaleX)), Math.max(1, Math.round(layer.height * scaleY)), quality);
      }

      // Rescale guides
      const updatedGuides = state.guides.map((g) => ({
        ...g,
        pos: Math.round(g.pos * (g.type === 'v' ? scaleX : scaleY)),
      }));

      // Rescale selection if any
      if (state.selectionMask.hasSelection()) {
        const b = state.selectionMask.getBounds();
        if (b) {
          state.selectionMask.setRect(
            Math.round(b.x * scaleX),
            Math.round(b.y * scaleY),
            Math.max(1, Math.round(b.width * scaleX)),
            Math.max(1, Math.round(b.height * scaleY))
          );
        }
      }

      set({
        document: {
          ...state.document,
          width: nw,
          height: nh,
        },
        layers: [...state.layers],
        guides: updatedGuides,
        selectionMask: state.selectionMask,
        isDirty: true,
      });

      state.pushHistory(`Image size: ${nw}×${nh}`);
      state.fitToScreen();
    },

    trimDocument: (basedOn: 'transparent' | 'top-left' = 'transparent') => {
      const state = get();
      if (!state.hasDocument || state.layers.length === 0) return 'empty';

      const docW = state.document.width;
      const docH = state.document.height;

      const tempCanvas = createCanvas(docW, docH);
      const tempCtx = tempCanvas.getContext('2d', { willReadFrequently: true });
      if (!tempCtx) return 'unchanged';

      Compositor.compositeLayers(state.layers, tempCtx, docW, docH, true);
      const imgData = tempCtx.getImageData(0, 0, docW, docH);
      const u32 = new Uint32Array(imgData.data.buffer);

      let targetPixel = 0;
      if (basedOn === 'top-left') {
        targetPixel = u32[0];
      }

      let minX = docW;
      let minY = docH;
      let maxX = -1;
      let maxY = -1;

      for (let y = 0; y < docH; y++) {
        const rowOffset = y * docW;
        for (let x = 0; x < docW; x++) {
          const pix = u32[rowOffset + x];
          const matches = basedOn === 'transparent' ? (pix >>> 24) > 0 : pix !== targetPixel;
          if (matches) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            if (y < minY) minY = y;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX < minX || maxY < minY) {
        return 'empty';
      }

      const nw = maxX - minX + 1;
      const nh = maxY - minY + 1;

      if (nw === docW && nh === docH && minX === 0 && minY === 0) {
        return 'unchanged';
      }

      for (const layer of state.layers) {
        if (layer.width === docW && layer.height === docH && layer.x === 0 && layer.y === 0) {
          const newCanvas = createCanvas(nw, nh);
          const nCtx = newCanvas.getContext('2d');
          if (nCtx) {
            nCtx.drawImage(layer.canvas, -minX, -minY);
            layer.canvas = newCanvas;
            layer.ctx = nCtx;
            layer.width = nw;
            layer.height = nh;
          }
          if (layer.maskCanvas) {
            const newMC = createCanvas(nw, nh);
            const mCtx = newMC.getContext('2d');
            if (mCtx) {
              mCtx.fillStyle = '#ffffff';
              mCtx.fillRect(0, 0, nw, nh);
              mCtx.drawImage(layer.maskCanvas, -minX, -minY);
              layer.maskCanvas = newMC;
              layer.maskCtx = mCtx;
            }
          }
          layer.invalidateRenderCache();
        } else {
          layer.x -= minX;
          layer.y -= minY;
        }
      }

      const newGuides = state.guides
        .map((g) => ({
          ...g,
          pos: g.type === 'v' ? g.pos - minX : g.pos - minY,
        }))
        .filter((g) => g.pos >= 0 && g.pos <= (g.type === 'v' ? nw : nh));

      state.selectionMask.clear();

      set({
        document: {
          ...state.document,
          width: nw,
          height: nh,
        },
        layers: [...state.layers],
        guides: newGuides,
        selectionMask: state.selectionMask,
        isDirty: true,
      });

      state.pushHistory(`Trim canvas: ${nw}×${nh}`);
      state.fitToScreen();
      return 'trimmed';
    },

    copyMerged: async () => {
      const state = get();
      if (!state.hasDocument || state.layers.length === 0) return;

      const docW = state.document.width;
      const docH = state.document.height;

      let sx = 0;
      let sy = 0;
      let sw = docW;
      let sh = docH;
      if (state.selectionMask.hasSelection()) {
        const b = state.selectionMask.getBounds();
        if (b) {
          sx = Math.max(0, b.x);
          sy = Math.max(0, b.y);
          sw = Math.min(docW - sx, b.width);
          sh = Math.min(docH - sy, b.height);
        }
      }

      if (sw <= 0 || sh <= 0) return;

      const compCanvas = createCanvas(docW, docH);
      const compCtx = compCanvas.getContext('2d');
      if (!compCtx) return;
      Compositor.compositeLayers(state.layers, compCtx, docW, docH, true);

      const cropCanvas = createCanvas(sw, sh);
      const cropCtx = cropCanvas.getContext('2d');
      if (!cropCtx) return;

      if (state.selectionMask.hasSelection()) {
        state.selectionMask.applyClip(cropCtx, sx, sy);
      }
      cropCtx.drawImage(compCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

      const clipLayer = new Layer({
        name: 'Merged Paste',
        width: sw,
        height: sh,
        x: sx,
        y: sy,
      });
      clipLayer.ctx.drawImage(cropCanvas, 0, 0);
      window.__PHOTOEDITOOO_CLIPBOARD_LAYER__ = clipLayer;

      try {
        cropCanvas.toBlob((blob) => {
          if (blob && navigator.clipboard && window.ClipboardItem) {
            navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]).catch(() => {});
          }
        }, 'image/png');
      } catch {}
    },

    pasteInPlace: async () => {
      const clipLayer = window.__PHOTOEDITOOO_CLIPBOARD_LAYER__;
      if (!clipLayer) return;

      const state = get();
      const newLayer = clipLayer.clone('Layer Paste');
      const newLayers = [...state.layers, newLayer];
      history.pushState(`Paste in place (${newLayer.name})`, newLayers, newLayer.id);
      set({
        layers: newLayers,
        activeLayerId: newLayer.id,
        selectedLayerIds: [newLayer.id],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    openTextEditor: (layerId?: string) => {
      const state = get();
      const id = layerId || state.activeLayerId;
      const target = state.layers.find((l) => l.id === id);
      if (target && target.type === 'text') {
        set({
          editingTextLayerId: target.id,
          modalOpen: 'text-editor',
        });
      } else {
        const newId = state.addTextLayer(
          'PhotoEditooo',
          Math.round(state.document.width * 0.1),
          Math.round(state.document.height * 0.2)
        );
        set({
          editingTextLayerId: newId,
          modalOpen: 'text-editor',
        });
      }
    },

    addTextLayer: (text?: string, x?: number, y?: number, options?: Partial<TextData>) => {
      const state = get();
      const textCount = state.layers.filter((l) => l.type === 'text').length;
      const initialText = text || 'PhotoEditooo';
      const fontSize = options?.fontSize ?? state.toolOptions.fontSize ?? 36;
      const fontFamily = options?.fontFamily ?? state.toolOptions.fontFamily ?? 'Arial, sans-serif';
      const color = options?.color ?? state.toolOptions.textColor ?? state.foregroundColor ?? '#ffffff';

      const textData: TextData = {
        text: initialText,
        fontSize,
        fontFamily,
        color,
        bold: options?.bold ?? state.toolOptions.textBold ?? false,
        italic: options?.italic ?? state.toolOptions.textItalic ?? false,
        align: options?.align ?? state.toolOptions.textAlign ?? 'left',
        lineHeight: options?.lineHeight ?? Math.round(fontSize * 1.25),
        curve: options?.curve,
        strokeColor: options?.strokeColor ?? state.toolOptions.textStrokeColor,
        strokeWidth: options?.strokeWidth ?? state.toolOptions.textStrokeWidth,
        shadowColor: options?.shadowColor ?? state.toolOptions.textShadowColor,
        shadowBlur: options?.shadowBlur ?? state.toolOptions.textShadowBlur,
        shadowOffsetX: options?.shadowOffsetX,
        shadowOffsetY: options?.shadowOffsetY,
      };

      const posX = x !== undefined ? Math.round(x) : Math.round(state.document.width * 0.1);
      const posY = y !== undefined ? Math.round(y) : Math.round(state.document.height * 0.2);

      const textLayer = new Layer({
        name: initialText.slice(0, 20) || `Text ${textCount + 1}`,
        width: state.document.width,
        height: state.document.height,
        x: posX,
        y: posY,
        type: 'text',
        textData,
      });

      const activeIndex = state.layers.findIndex((l) => l.id === state.activeLayerId);
      const newLayers = [...state.layers];
      const insertIndex = activeIndex !== -1 ? activeIndex + 1 : newLayers.length;
      newLayers.splice(insertIndex, 0, textLayer);

      history.pushState(`New text layer: ${textLayer.name}`, newLayers, textLayer.id);

      set({
        layers: newLayers,
        activeLayerId: textLayer.id,
        selectedLayerIds: [textLayer.id],
        editingTextLayerId: textLayer.id,
        historyEntries: history.getEntries(),
        isDirty: true,
      });

      return textLayer.id;
    },

    updateTextLayer: (layerId: string, updates: Partial<TextData>) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === layerId);
      if (!layer || layer.locked) return;

      layer.setTextData(updates);
      if (updates.text !== undefined && updates.text.trim().length > 0) {
        layer.name = updates.text.slice(0, 20);
      }

      if (updates.fontFamily) {
        loadGoogleFont(updates.fontFamily).then(() => {
          layer.renderTextLayer();
          set({ layers: [...get().layers] });
        });
      }

      history.pushState(`Edit text: ${layer.name}`, state.layers, layer.id);

      set({
        layers: [...state.layers],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
    },

    addShapeLayer: (params) => {
      const state = get();
      const strokeWidth = Math.max(0, params.strokeWidth ?? 0);
      // A line is the drag vector itself: x/y is where it started and
      // width/height how far it went, so the box is padded around both ends.
      const box =
        params.kind === 'line'
          ? lineLayerBox(params.x, params.y, params.x + params.width, params.y + params.height, strokeWidth)
          : {
              x: Math.round(params.width < 0 ? params.x + params.width : params.x),
              y: Math.round(params.height < 0 ? params.y + params.height : params.y),
              width: Math.max(1, Math.round(Math.abs(params.width))),
              height: Math.max(1, Math.round(Math.abs(params.height))),
              lineDirection: undefined,
            };

      const customShapeId =
        params.kind === 'custom' ? getCustomShape(params.customShapeId).id : undefined;
      const baseName = shapeBaseName(params.kind, customShapeId);
      const count =
        state.layers.filter((l) => l.type === 'shape' && l.name.startsWith(baseName)).length + 1;

      const layer = new Layer({
        name: `${baseName} ${count}`,
        width: box.width,
        height: box.height,
        x: box.x,
        y: box.y,
        type: 'shape',
        shapeData: {
          kind: params.kind,
          fill: params.kind === 'line' ? 'transparent' : params.fill ?? state.foregroundColor,
          stroke:
            params.kind === 'line'
              ? params.stroke ?? state.foregroundColor
              : params.stroke ?? 'transparent',
          strokeWidth: params.kind === 'line' ? Math.max(1, strokeWidth) : strokeWidth,
          cornerRadius: Math.max(0, params.cornerRadius ?? 0),
          ...(customShapeId ? { customShapeId } : {}),
          ...(box.lineDirection ? { lineDirection: box.lineDirection } : {}),
        },
      });

      const activeIndex = state.layers.findIndex((l) => l.id === state.activeLayerId);
      const newLayers = [...state.layers];
      newLayers.splice(activeIndex !== -1 ? activeIndex + 1 : newLayers.length, 0, layer);

      history.pushState(`New shape: ${layer.name}`, newLayers, layer.id);

      set({
        layers: newLayers,
        activeLayerId: layer.id,
        selectedLayerIds: [layer.id],
        historyEntries: history.getEntries(),
        isDirty: true,
      });

      return layer;
    },

    updateShapeLayer: (layerId, patch) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === layerId);
      if (!layer || layer.locked || !layer.shapeData) return;

      const before = layer.shapeData;
      layer.setShapeData(patch);
      const after = layer.shapeData;
      // A shape still called by its default name ("Heart 2") takes the new
      // outline's name when its outline changes; a name the user typed stays.
      if (after && after.kind === 'custom' && before.customShapeId !== after.customShapeId) {
        layer.name = renameForShape(layer.name, shapeBaseName(before.kind, before.customShapeId), shapeBaseName(after.kind, after.customShapeId));
      }
      set({ layers: [...state.layers], isDirty: true });
    },

    commitShapeLayer: (layerId, label) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === layerId);
      if (!layer) return;

      history.pushState(label ?? `Edit Shape (${layer.name})`, state.layers, layerId);
      set({ historyEntries: history.getEntries(), isDirty: true });
    },

    rasterizeLayer: (layerId: string) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === layerId);
      if (!layer) return;

      layer.rasterize();
      history.pushState(`Rasterize ${layer.name}`, state.layers, layer.id);

      set({
        layers: [...state.layers],
        historyEntries: history.getEntries(),
        isDirty: true,
      });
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
      const padding = isMobile ? 8 : 16;

      const w = vpW || (typeof window !== 'undefined' ? window.innerWidth - (isMobile ? 36 : 340) : 1000);
      const h = vpH || (typeof window !== 'undefined' ? window.innerHeight - (isMobile ? 136 : 120) : 700);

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
    captureBeforeSnapshot: () => {
      const state = get();
      if (!state.hasDocument || state.layers.length === 0) return;
      const snap = createCanvas(state.document.width, state.document.height);
      const ctx = snap.getContext('2d');
      if (ctx) {
        Compositor.compositeLayers(state.layers, ctx, state.document.width, state.document.height, false);
        set({ beforeSnapshot: snap });
      }
    },
    toggleBeforeAfter: (mode) => {
      const state = get();
      const nextMode =
        mode !== undefined
          ? mode
          : state.beforeAfterMode === 'off'
          ? 'split'
          : 'off';
      if (nextMode !== 'off' && !state.beforeSnapshot) {
        state.captureBeforeSnapshot();
      }
      set({ beforeAfterMode: nextMode });
    },
    setBeforeAfterSplit: (split) => {
      set({ beforeAfterSplit: Math.max(0.01, Math.min(0.99, split)) });
    },

    pushHistory: (description, options) => {
      const state = get();
      const activeLayer = state.layers.find((layer) => layer.id === state.activeLayerId);
      let beforePixels: Map<string, PixelPatchSource> | undefined;
      if (options?.beforeCanvas && activeLayer) {
        beforePixels = new Map([
          [
            activeLayer.id,
            {
              canvas: options.beforeCanvas,
              target: options.beforeTarget ?? 'layer',
            },
          ],
        ]);
      }

      const recorded = history.pushState(
        description,
        state.layers,
        state.activeLayerId,
        state.document.width,
        state.document.height,
        {
          ...(beforePixels ? { beforePixels } : {}),
          selection: state.selectionMask.captureSnapshot(state.document.width, state.document.height),
          skipIfUnchanged: true,
        }
      );
      // Still dirty when nothing was recorded: some edits (paths, guides) live
      // outside history and rely on this call for the unsaved-changes warning.
      set(recorded ? { historyEntries: history.getEntries(), isDirty: true } : { isDirty: true });
    },

    deselect: () => {
      const state = get();
      if (!state.selectionMask.hasSelection()) return;
      state.selectionMask.clear();
      set({ selectionMask: state.selectionMask });
      get().pushHistory('Deselect');
    },

    commitSelection: (label) => {
      const state = get();
      set({ selectionMask: state.selectionMask });
      get().pushHistory(label);
    },

    undo: () => {
      const outgoing = get().layers;
      const snapshot = history.undo();
      if (snapshot) {
        set((state) => {
          const nextW = snapshot.docWidth ?? state.document.width;
          const nextH = snapshot.docHeight ?? state.document.height;
          if (snapshot.selection) {
            state.selectionMask.restoreSnapshot(snapshot.selection, nextW, nextH);
          }
          return {
            document: {
              ...state.document,
              width: nextW,
              height: nextH,
            },
            layers: snapshot.layers,
            activeLayerId: snapshot.activeLayerId,
            selectedLayerIds: normalizeSelectedLayerIds(
              snapshot.layers,
              snapshot.activeLayerId,
              state.selectedLayerIds
            ),
            historyEntries: history.getEntries(),
          };
        });
        // The replaced layers are unreachable: free their canvases instead of
        // leaving them to WebKit's canvas holding area.
        Layer.releaseCanvases(outgoing);
      }
    },

    redo: () => {
      const outgoing = get().layers;
      const snapshot = history.redo();
      if (snapshot) {
        set((state) => {
          const nextW = snapshot.docWidth ?? state.document.width;
          const nextH = snapshot.docHeight ?? state.document.height;
          if (snapshot.selection) {
            state.selectionMask.restoreSnapshot(snapshot.selection, nextW, nextH);
          }
          return {
            document: {
              ...state.document,
              width: nextW,
              height: nextH,
            },
            layers: snapshot.layers,
            activeLayerId: snapshot.activeLayerId,
            selectedLayerIds: normalizeSelectedLayerIds(
              snapshot.layers,
              snapshot.activeLayerId,
              state.selectedLayerIds
            ),
            historyEntries: history.getEntries(),
          };
        });
        Layer.releaseCanvases(outgoing);
      }
    },

    jumpToHistory: (index) => {
      const outgoing = get().layers;
      const snapshot = history.jumpTo(index);
      if (snapshot) {
        set((state) => {
          const nextW = snapshot.docWidth ?? state.document.width;
          const nextH = snapshot.docHeight ?? state.document.height;
          if (snapshot.selection) {
            state.selectionMask.restoreSnapshot(snapshot.selection, nextW, nextH);
          }
          return {
            document: {
              ...state.document,
              width: nextW,
              height: nextH,
            },
            layers: snapshot.layers,
            activeLayerId: snapshot.activeLayerId,
            selectedLayerIds: normalizeSelectedLayerIds(
              snapshot.layers,
              snapshot.activeLayerId,
              state.selectedLayerIds
            ),
            historyEntries: history.getEntries(),
          };
        });
        Layer.releaseCanvases(outgoing);
      }
    },

    // Opening any dialog closes the mobile panel drawer first: the drawer sits at
    // z-150 and would otherwise cover the dialog it just launched.
    openFilterGallery: (filter, params) =>
      set({ modalOpen: 'filter-gallery', filterGalleryPreset: { filter, params }, smartFilterEdit: null, isSidebarOpen: false }),

    openModal: (modal) =>
      set((state) => ({
        modalOpen: modal,
        filterGalleryPreset: null,
        // Leaving the gallery drops any pending "edit this filter" target.
        smartFilterEdit: modal === 'filter-gallery' ? state.smartFilterEdit : null,
        isSidebarOpen: modal ? false : state.isSidebarOpen,
      })),

    selectSubject: async () => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (
        !activeLayer ||
        !canInspectLayerForAi(activeLayer) ||
        activeLayer.width <= 0 ||
        activeLayer.height <= 0 ||
        !state.document
      ) {
        return false;
      }

      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Selecting Subject',
            detail: 'Starting on-device AI segmentation…',
            percent: 8,
            completeDetail: 'Subject selected',
          },
          async ({ report, reportAndYield }) => {
            try {
              const matte = await computeSubjectMatte(activeLayer, (pct, detail) =>
                report(pct, detail)
              );
              if (matte) {
                await reportAndYield(94, 'Building selection mask…');
                const { mask, hasPixels } = matteToDocumentMask(
                  matte,
                  activeLayer.x,
                  activeLayer.y,
                  state.document.width,
                  state.document.height
                );
                if (hasPixels) {
                  const current = get();
                  current.selectionMask.syncFromMaskData(
                    mask,
                    current.document.width,
                    current.document.height
                  );
                  set({ selectionMask: current.selectionMask, isDirty: true });
                  get().pushHistory('Select subject');
                  return true;
                }
              }
              // The models ran and found no clear subject: the classic pass
              // would only guess, so report it instead.
              return false;
            } catch {
              // Model unavailable (offline / old browser) — use the saliency pass.
            }

            await reportAndYield(72, 'Running fallback subject detection…');
            const res = SmartSegmentation.selectSubject(
              activeLayer,
              state.document.width,
              state.document.height
            );
            if (!res || res.bounds.width === 0 || res.bounds.height === 0) {
              return false;
            }

            report(95, 'Applying selection…');
            state.selectionMask.syncFromMaskData(
              res.maskData,
              state.document.width,
              state.document.height
            );
            set({ selectionMask: state.selectionMask, isDirty: true });
            get().pushHistory('Select subject');
            return true;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    removeBackground: async () => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || !canMutateRasterLayerForAi(activeLayer) || !state.document) {
        return false;
      }

      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Removing Background',
            detail: 'Starting on-device AI segmentation…',
            percent: 8,
            completeDetail: 'Background removed',
          },
          async ({ report, reportAndYield }) => {
            try {
              const matte = await computeSubjectMatte(activeLayer, (pct, detail) =>
                report(pct, detail)
              );
              if (matte) {
                await reportAndYield(94, 'Removing background pixels…');
                if (applySubjectMatte(activeLayer, matte)) {
                  set({ layers: [...get().layers], isDirty: true });
                  get().pushHistory('Remove background');
                  return true;
                }
              }
              // The models ran and found no clear subject: the classic pass
              // would only guess, so report it instead.
              return false;
            } catch {
              // Model unavailable (offline / old browser) — use the saliency pass.
            }

            await reportAndYield(72, 'Running fallback background removal…');
            const success = SmartSegmentation.removeBackground(
              activeLayer,
              state.document.width,
              state.document.height
            );
            if (success) {
              report(96, 'Updating layer…');
              set({ layers: [...state.layers], isDirty: true });
              get().pushHistory('Remove background');
            }
            return success;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    contentAwareFill: () => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (
        !activeLayer ||
        !canMutateRasterLayerForAi(activeLayer) ||
        !state.document ||
        !state.selectionMask.hasSelection()
      ) {
        return false;
      }

      const maskData = state.selectionMask.getMaskData(
        state.document.width,
        state.document.height
      );
      const success = SmartSegmentation.contentAwareFill(
        activeLayer,
        maskData,
        state.document.width,
        state.document.height
      );
      if (success) {
        set({ layers: [...state.layers], isDirty: true });
        get().pushHistory('Content-aware fill');
      }
      return success;
    },

    removeObjectArea: (points: Point[], options) => {
      const state = get();
      const layer = state.layers.find((l) => l.id === state.activeLayerId);
      const stroke = options?.strokeRadius !== undefined;
      if (!layer || !canMutateRasterLayerForAi(layer) || points.length < (stroke ? 1 : 3)) return false;
      const { width: W, height: H } = state.document;
      let mask: Uint8Array | Uint8ClampedArray;
      if (stroke) {
        mask = strokeMask(points, options!.strokeRadius!, W, H);
      } else {
        const loop = new SelectionMask();
        loop.setLasso(points);
        mask = loop.getMaskData(W, H);
      }
      // Grow the area a little so the object's soft edge and shadow fringe go too.
      const grown = growMask(mask, W, H, Math.max(0, Math.min(40, Math.round(options?.expand ?? 4))));
      if (!grown) return false;
      const success = SmartSegmentation.contentAwareFill(layer, grown, W, H);
      if (success) {
        layer.invalidateRenderCache();
        const hole = new Uint8Array(layer.width * layer.height);
        let bx0 = layer.width, by0 = layer.height, bx1 = -1, by1 = -1;
        for (let y = 0; y < layer.height; y++)
          for (let x = 0; x < layer.width; x++) {
            const dx = x + layer.x, dy = y + layer.y;
            if (dx >= 0 && dy >= 0 && dx < W && dy < H && grown[dy * W + dx]) {
              hole[y * layer.width + x] = 1;
              if (x < bx0) bx0 = x;
              if (x > bx1) bx1 = x;
              if (y < by0) by0 = y;
              if (y > by1) by1 = y;
            }
          }
        const box = { x: bx0, y: by0, width: bx1 - bx0 + 1, height: by1 - by0 + 1 };
        set({
          layers: [...state.layers],
          isDirty: true,
          lastRemoval: { layerId: layer.id, hole, box, fingerprint: removalFingerprint(layer, hole, box) },
        });
        if (!options?.deferHistory) get().pushHistory('Remove object');
      }
      return success;
    },

    commitRemovalHistory: (removal) => {
      if (liveRemovalLayer(removal)) get().pushHistory('Remove object');
    },

    retryRemovalWithAi: async (removal) => {
      const last = removal ?? get().lastRemoval;
      if (!last || get().aiBusy) return false;
      // The layer must still hold that removal: undo or later painting changes it.
      const target = () => liveRemovalLayer(last);
      const layer = target();
      if (!layer) return false;
      set({ aiBusy: true });
      try {
        return await runWithProgress(
          { label: 'Remove object with AI', detail: 'Preparing…', percent: null, completeDetail: 'Object removed' },
          async ({ reportAndYield }) => {
            await reportAndYield(5, 'Preparing…');
            const result = await aiInpaint(layer.canvas, last.hole);
            const current = target();
            if (!result || !current) return false;
            current.ctx.putImageData(result.pixels, result.box.x, result.box.y);
            current.invalidateRenderCache();
            // A newer removal may have come in meanwhile: keep that one retryable.
            set({
              layers: [...get().layers],
              isDirty: true,
              ...(get().lastRemoval === last ? { lastRemoval: null } : {}),
            });
            get().pushHistory('Remove object with AI');
            return true;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    blurBackground: (radius = 8) => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || !canMutateRasterLayerForAi(activeLayer) || !state.document) {
        return false;
      }
      const success = SmartSegmentation.blurBackground(
        activeLayer,
        state.document.width,
        state.document.height,
        radius
      );
      if (success) {
        set({ layers: [...state.layers], isDirty: true });
        get().pushHistory('Blur background (AI)');
      }
      return success;
    },

    replaceBackground: (r = 240, g = 240, b = 240) => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || !canMutateRasterLayerForAi(activeLayer) || !state.document) {
        return false;
      }
      const success = SmartSegmentation.replaceBackground(
        activeLayer,
        state.document.width,
        state.document.height,
        r,
        g,
        b
      );
      if (success) {
        set({ layers: [...state.layers], isDirty: true });
        get().pushHistory('Replace background (AI)');
      }
      return success;
    },

    blurFaces: async (radius = 12) => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (!activeLayer || !canMutateRasterLayerForAi(activeLayer) || !state.document) {
        return false;
      }

      set({ aiBusy: true });
      try {
        return await runWithProgress(
          {
            label: 'Blurring faces',
            detail: 'Starting on-device face detection…',
            percent: 10,
            completeDetail: 'Faces blurred',
          },
          async ({ report, reportAndYield }) => {
            try {
              const faces = await detectSubjectFaces(activeLayer, (pct, detail) =>
                report(pct, detail)
              );
              if (faces.length === 0) {
                return false;
              }
              await reportAndYield(88, `Blurring ${faces.length} detected face${faces.length > 1 ? 's' : ''}…`);
              if (SmartSegmentation.blurFaceRegions(activeLayer, faces, radius)) {
                set({ layers: [...get().layers], isDirty: true });
                get().pushHistory('Privacy face blur (AI)');
                return true;
              }
              return false;
            } catch {
              // Face detector WASM unavailable — fall back to heuristic skin clustering.
            }

            await reportAndYield(70, 'Running fallback face detection…');
            const success = SmartSegmentation.blurFaces(activeLayer, radius);
            if (success) {
              set({ layers: [...get().layers], isDirty: true });
              get().pushHistory('Privacy face blur');
            }
            return success;
          }
        );
      } finally {
        set({ aiBusy: false });
      }
    },

    createMaskFromSubject: () => {
      const state = get();
      const activeLayer = state.layers.find((l) => l.id === state.activeLayerId);
      if (
        !activeLayer ||
        activeLayer.locked ||
        !canInspectLayerForAi(activeLayer) ||
        !state.document
      ) {
        return false;
      }
      const success = SmartSegmentation.createMaskFromSubject(
        activeLayer,
        state.document.width,
        state.document.height
      );
      if (success) {
        set({ layers: [...state.layers], isDirty: true });
        get().pushHistory('Subject to layer mask');
      }
      return success;
    },
  };
});

if (typeof window !== 'undefined') {
  window.__editorStore = useEditorStore;
}

