/**
 * The editor store's shape and the small types its actions share. Kept apart
 * from useEditorStore.ts so the slices in ./slices can be typed against it.
 */
import type { FilterId, FilterParams } from '../core/workers/filterJob';
import type { Layer } from '../core/Layer';
import type { HistoryManager, HistoryEntry } from '../core/HistoryManager';
import type { SelectionMask } from '../core/SelectionMask';
import type { CanvasAnchor } from '../core/canvasReframe';
import type {
  ToolType,
  BlendMode,
  ToolOptions,
  DocumentState,
  Point,
  Rect,
  ContextMenuState,
  TransformState,
  TransformTarget,
  TransformMode,
  Guide,
  SmartGuide,
  LayerStyles,
  DiscardConfirmationState,
  PromptModalState,
  VectorPath,
  PathAnchor,
  LayerColorLabel,
  AdjustmentData,
  TextData,
  ShapeData,
  ShapeKind,
  DocumentSession,
} from '../types/editor';
import type { BooleanPathOp } from '../core/vector/pathBoolean';
import type { StoreApi } from 'zustand';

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
  /**
   * Guides as they were before an edit that changed the canvas size and moved
   * them, so undo can put them back.
   */
  guidesBefore?: readonly Guide[];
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
  createNewDocumentTab: (params: {
    name?: string;
    width: number;
    height: number;
    fillWhite?: boolean;
  }) => void;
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
  /** The look chosen before the Looks dialog opened. */
  looksPreset: import('../core/filters/looks').LookId | null;
  /** Settings the Adjustments dialog starts with, from a saved look. */
  adjustmentsPreset: Partial<import('../core/workers/filterJob').ProAdjustmentParams> | null;
  openAdjustments: (settings: Partial<import('../core/workers/filterJob').ProAdjustmentParams>) => void;
  openLooks: (look: import('../core/filters/looks').LookId) => void;
  openFilterGallery: (filter: FilterId, params: FilterParams) => void;
  modalOpen:
    | 'new-doc'
    | 'adjustments'
    | 'detail-enhance'
    | 'watermark'
    | 'textures'
    | 'color-match-lut'
    | 'smart-upscale'
    | 'depth-blur'
    | 'portrait-retouch'
    | 'raw-develop'
    | 'puppet-warp'
    | 'background-studio'
    | 'batch-process'
    | 'stickers'
    | 'canvas-size'
    | 'levels'
    | 'curves'
    | 'looks'
    | 'layer-styles'
    | 'about'
    | 'credits'
    | 'filter-gallery'
    | 'text-editor'
    | 'color-range'
    | 'image-size'
    | 'fill'
    | 'shortcuts'
    | 'settings'
    | 'stock-photos'
    | 'open-url'
    | 'color-grading'
    | 'select-and-mask'
    | 'liquify'
    | 'export-as'
    | 'social-resizer'
    | 'perspective'
    | 'straighten'
    | null;
  stockPhotosInitialQuery: string | null;
  setStockPhotosInitialQuery: (query: string | null) => void;
  editingTextLayerId: string | null;
  openTextEditor: (layerId?: string) => void;
  addTextLayer: (text?: string, x?: number, y?: number, options?: Partial<TextData>) => string;
  updateTextLayer: (layerId: string, updates: Partial<TextData>) => void;
  rasterizeLayer: (layerId: string) => void;
  convertToSmartObject: (layerId?: string) => void;
  resetSmartObjectSize: (layerId?: string) => void;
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
  /** Gives the active layer a vector mask from a closed path (the active one by default). */
  addVectorMaskFromPath: (pathId?: string) => 'added' | 'no-path' | 'not-closed' | 'no-layer';
  /** Changes the active layer's vector mask feather or invert. */
  setVectorMaskOptions: (patch: { feather?: number; invert?: boolean }) => void;
  /** Removes the vector mask; `keepPixels` keeps what it drew as a normal (paintable) mask. */
  removeVectorMask: (keepPixels: boolean) => void;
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
  /**
   * Changes the canvas to `width`×`height` and scales every layer to match:
   * 'fit' shows the whole picture with empty borders, 'fill' covers the canvas
   * and cuts the edges. Both keep the picture centred.
   */
  fitDocumentToSize: (width: number, height: number, mode: 'fit' | 'fill', historyLabel: string) => void;
  /**
   * Changes the canvas to `width`×`height` without scaling anything. `anchor`
   * says where the old picture sits on the new canvas; the added area is
   * transparent and the cut-off area is removed.
   */
  resizeCanvas: (width: number, height: number, anchor: CanvasAnchor) => void;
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
  /**
   * Selects the object under a document point with the click-to-segment model,
   * combined with the current selection by `mode`. Resolves to 'selected',
   * 'none' (nothing clear there) or 'unavailable' (no model on this device).
   */
  selectObjectAt: (
    docX: number,
    docY: number,
    mode: import('../types/editor').SelectionMode
  ) => Promise<'selected' | 'none' | 'unavailable'>;
  /** Selects the sky (from on-device depth), combined with the selection by `mode`. */
  selectSky: (mode?: import('../types/editor').SelectionMode) => Promise<'selected' | 'none' | 'unavailable'>;
  /** Selects every person in the active layer, combined with the selection by `mode`. */
  selectPeople: (mode?: import('../types/editor').SelectionMode) => Promise<'selected' | 'none' | 'unavailable'>;
  /**
   * Blurs the active layer by depth: `focus` (0 near .. 1 far) stays sharp,
   * blur grows with distance from it up to `radius` px.
   */
  applyDepthBlur: (focus: number, radius: number) => Promise<'applied' | 'changed' | 'unavailable'>;
  /** Smooths, evens and brightens skin on the active layer. */
  applyPortraitRetouch: (
    settings: import('../core/filters/portraitRetouch').RetouchSettings
  ) => Promise<'applied' | 'no-skin' | 'unavailable'>;
  removeBackground: () => Promise<boolean>;
  blurBackground: (radius?: number) => Promise<boolean>;
  replaceBackground: (r?: number, g?: number, b?: number) => Promise<boolean>;
  blurFaces: (radius?: number) => Promise<boolean>;
  createMaskFromSubject: () => Promise<boolean>;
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

export type EditorSet = StoreApi<EditorStore>['setState'];
export type EditorGet = StoreApi<EditorStore>['getState'];
