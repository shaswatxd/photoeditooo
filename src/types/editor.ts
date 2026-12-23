import type { Layer } from '../core/Layer';
import type { HistoryEntry, HistoryManager } from '../core/HistoryManager';

export type ToolType =
  | 'move'
  | 'magic-wand'
  | 'quick-selection'
  | 'object-select'
  | 'marquee-rect'
  | 'marquee-ellipse'
  | 'lasso'
  | 'crop'
  | 'eyedropper'
  | 'healing'
  | 'patch'
  | 'remove-object'
  | 'brush'
  | 'clone-stamp'
  | 'history-brush'
  | 'eraser'
  | 'magic-eraser'
  | 'dodge'
  | 'burn'
  | 'sponge'
  | 'blur'
  | 'sharpen'
  | 'smudge'
  | 'gradient'
  | 'paint-bucket'
  | 'pen'
  | 'text'
  | 'shape-rect'
  | 'shape-ellipse'
  | 'shape-line'
  | 'shape-custom'
  | 'hand'
  | 'zoom';

export type SelectionMode = 'new' | 'add' | 'subtract' | 'intersect';

export type BlendMode =
  | 'source-over'
  | 'dissolve'
  | 'darken'
  | 'multiply'
  | 'color-burn'
  | 'linear-burn'
  | 'darker-color'
  | 'lighten'
  | 'screen'
  | 'color-dodge'
  | 'linear-dodge'
  | 'lighter-color'
  | 'overlay'
  | 'soft-light'
  | 'hard-light'
  | 'vivid-light'
  | 'linear-light'
  | 'pin-light'
  | 'hard-mix'
  | 'difference'
  | 'exclusion'
  | 'subtract'
  | 'divide'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity';

export interface Point {
  x: number;
  y: number;
}

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface DropShadowStyle {
  enabled: boolean;
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
  opacity: number;
}

export interface StrokeStyle {
  enabled: boolean;
  color: string;
  size: number;
  opacity: number;
}

export type LayerType = 'raster' | 'group' | 'adjustment' | 'text' | 'shape' | 'smart-object';

export type LayerColorLabel = 'none' | 'red' | 'orange' | 'yellow' | 'green' | 'blue' | 'violet' | 'gray';

export interface AdjustmentData {
  type:
    | 'brightness-contrast'
    | 'levels'
    | 'curves'
    | 'hue-saturation'
    | 'invert'
    | 'black-white'
    | 'sepia'
    | 'threshold'
    | 'posterize'
    | 'color-balance'
    | 'channel-mixer'
    | 'selective-color'
    | 'gradient-map'
    | 'lookup';
  params: Record<string, unknown>;
}

export interface InnerShadowStyle {
  enabled: boolean;
  color: string;
  blur: number;
  offsetX: number;
  offsetY: number;
  opacity: number;
}

export interface OuterGlowStyle {
  enabled: boolean;
  color: string;
  blur: number;
  opacity: number;
}

export interface InnerGlowStyle {
  enabled: boolean;
  color: string;
  blur: number;
  opacity: number;
}

export interface SatinStyle {
  enabled: boolean;
  color: string;
  blur: number;
  distance: number;
  angle: number;
  opacity: number;
}

export interface BevelEmbossStyle {
  enabled: boolean;
  size: number;
  depth: number;
  angle: number;
  highlightColor: string;
  highlightOpacity: number;
  shadowColor: string;
  shadowOpacity: number;
}

export interface ColorOverlayStyle {
  enabled: boolean;
  color: string;
  opacity: number;
  blendMode?: BlendMode;
}

export interface GradientOverlayStyle {
  enabled: boolean;
  colors: string[];
  angle: number;
  opacity: number;
}

/**
 * One non-destructive filter step applied when a layer is composited. The
 * gallery writes these instead of baking pixels, so a filter can be disabled or
 * removed later without losing the original pixels.
 */
export interface SmartFilter {
  id: string;
  /** Gallery filter id; validated against the supported list when a project loads. */
  filter: string;
  params: Record<string, number | undefined>;
  enabled: boolean;
  name?: string;
}

export interface LayerStyles {
  dropShadow?: DropShadowStyle;
  stroke?: StrokeStyle;
  innerShadow?: InnerShadowStyle;
  outerGlow?: OuterGlowStyle;
  innerGlow?: InnerGlowStyle;
  satin?: SatinStyle;
  bevelEmboss?: BevelEmbossStyle;
  colorOverlay?: ColorOverlayStyle;
  gradientOverlay?: GradientOverlayStyle;
}

export interface Guide {
  id: string;
  type: 'h' | 'v';
  pos: number;
}

export interface SmartGuide {
  type: 'h' | 'v';
  pos: number;
  /** Optional Figma-style pixel distance measurement segment along the orthogonal axis */
  measureFrom?: number;
  measureTo?: number;
  measureLabel?: string;
}

export type TextWarpStyle = 'none' | 'arc' | 'arch' | 'bulge' | 'wave' | 'flag' | 'circle' | 'fisheye';

export interface TextData {
  text: string;
  fontSize: number;
  fontFamily: string;
  color: string;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  lineHeight?: number;
  letterSpacing?: number;
  /** Curved text: -100..100. 0 = straight, positive arches up, negative down. */
  curve?: number;
  /** Pro Text Warp configuration */
  warpStyle?: TextWarpStyle;
  warpBend?: number; // -100..100 bend amount
  warpDistortH?: number; // -100..100 horizontal perspective distortion
  warpDistortV?: number; // -100..100 vertical perspective distortion
  /** Stroke/outline styling */
  strokeColor?: string;
  strokeWidth?: number;
  /** Drop shadow styling */
  shadowColor?: string;
  shadowBlur?: number;
  shadowOffsetX?: number;
  shadowOffsetY?: number;
}

export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'custom';

/** Vector definition of a shape layer. Geometry lives in layer-local coordinates. */
export interface ShapeData {
  kind: ShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
  /** Rounded rectangle corner radius (rect only). */
  cornerRadius?: number;
  /** Which preset outline a custom shape draws (custom only). */
  customShapeId?: string;
  /**
   * Which diagonal of the layer box a line runs along (line only): `down` goes
   * from top-left to bottom-right, `up` from bottom-left to top-right.
   */
  lineDirection?: 'down' | 'up';
  /**
   * How a custom shape's outline has been turned since it was drawn (custom
   * only): mirrored left to right first, then `quarterTurns` clockwise quarter
   * turns. Kept as data so editing its colors or outline redraws it the same
   * way round instead of snapping back upright.
   */
  mirrored?: boolean;
  quarterTurns?: number;
}

export interface LayerData {
  id: string;
  name: string;
  type?: LayerType;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0 to 1
  fillOpacity?: number;
  blendMode: BlendMode;
  x: number;
  y: number;
  width: number;
  height: number;
  styles?: LayerStyles;
  isGroup?: boolean;
  groupId?: string | null;
  expanded?: boolean;
  clippingMask?: boolean;
  colorLabel?: LayerColorLabel;
  maskEnabled?: boolean;
  adjustment?: AdjustmentData;
  textData?: TextData;
  imageData?: ImageData;
  maskData?: ImageData;
}

export interface PathAnchor {
  x: number;
  y: number;
  cp1?: Point; // In-handle control point
  cp2?: Point; // Out-handle control point
}

/**
 * A layer's vector mask: a closed path (document coordinates) rendered into
 * the layer mask, so it stays sharp and can be edited as a path.
 */
export interface VectorMaskData {
  anchors: PathAnchor[];
  /** Path in the Paths panel it follows, if still linked. */
  pathId: string | null;
  /** Soft edge, in px. */
  feather: number;
  /** Show outside the path instead of inside. */
  invert: boolean;
}

export interface VectorPath {
  id: string;
  name: string;
  anchors: PathAnchor[];
  closed: boolean;
}

export interface ToolOptions {
  brushSize: number;
  brushHardness: number;
  brushOpacity: number;
  /** Dab spacing as a fraction of the brush diameter (0.05 = dense, 1 = loose). */
  brushSpacing?: number;
  /** Paint laid down per dab, 0…1. */
  brushFlow?: number;
  /** Brush stroke stabilisation, 0…1. */
  brushSmoothing?: number;
  /** Scale dab size with stylus/touch pressure. */
  brushPressureSize?: boolean;
  /** Symmetry painting mode around canvas center. */
  brushSymmetry?: 'off' | 'vertical' | 'horizontal' | 'quad' | 'radial-6';
  /** Brush tip preset. */
  brushPreset?: 'round' | 'airbrush' | 'calligraphy' | 'chalk' | 'splatter' | 'custom';
  /** Lasso tool interaction mode. */
  lassoMode?: 'freehand' | 'polygonal' | 'magnetic';
  /** Paper-like grain in brush paint; 'none' paints smooth. */
  brushTexture?: 'none' | 'paper' | 'canvas' | 'grain' | 'concrete';
  /** How strongly the texture breaks up the paint, 0…1. */
  brushTextureDepth?: number;
  /** Remove object: draw a loop around the object, or paint over it (uses brushSize). */
  removeObjectMode?: 'loop' | 'brush';
  /** Remove object: px the area grows past what was drawn, to take soft edges and shadows too. */
  removeObjectExpand?: number;
  eraserSize: number;
  eraserOpacity?: number; // 0..1
  eraserHardness?: number; // 0..1
  tolerance: number; // For paint bucket
  wandTolerance: number; // For magic wand
  wandContiguous: boolean; // For magic wand
  magicEraserTolerance?: number; // 0..100
  magicEraserContiguous?: boolean;
  magicEraserSmooth?: boolean;
  selectionMode?: SelectionMode; // Marquee / lasso / wand combine mode
  healingSize: number; // For Spot Healing Brush
  dodgeBurnRange: 'shadows' | 'midtones' | 'highlights';
  dodgeBurnExposure: number; // 0.05 to 1.0 (5% to 100%)
  spongeMode?: 'saturate' | 'desaturate';
  spongeFlow?: number; // 0.05 to 1.0 (5% to 100%)
  fontSize: number;
  fontFamily: string;
  textColor: string;
  textBold?: boolean;
  textItalic?: boolean;
  textAlign?: 'left' | 'center' | 'right';
  textStrokeColor?: string;
  textStrokeWidth?: number;
  textShadowColor?: string;
  textShadowBlur?: number;
  shapeFillColor: string;
  shapeStrokeColor: string;
  shapeStrokeWidth: number;
  /** Create shape layers as editable vector data instead of raster pixels. */
  vectorShapes?: boolean;
  /** Rounded rectangle radius for a vector rectangle. */
  shapeCornerRadius?: number;
  customShapeId?: string;
  cropAspect: 'free' | 'original' | '1:1' | '4:5' | '2:3' | '3:4' | '9:16' | '3:2' | '4:3' | '16:9';
  gradientType: 'linear' | 'radial' | 'angle' | 'reflected' | 'diamond';
  gradientOpacity: number;
  gradientReverse: boolean;
  gradientBlendMode: BlendMode;
  gradientDither?: boolean;
  blurSharpenMode: 'blur' | 'sharpen' | 'smudge';
  blurSharpenSize: number;
  blurSharpenStrength: number;
  transformControls?: boolean;
  autoSelect?: boolean;
  penMode?: 'path' | 'shape';
  cloneAligned?: boolean;
  cloneSample?: 'current' | 'all';
  cloneHardness?: number;
  cloneOpacity?: number;
  patchFeather?: number;
  patchMode?: 'source' | 'destination';
}

export type TransformTarget = 'layer' | 'selection-content' | 'selection-bounds';
export type TransformMode = 'free' | 'skew' | 'distort' | 'perspective' | 'warp';

export interface TransformWarpGrid {
  cols: number;
  rows: number;
  points: Point[];
}

export interface TransformState {
  active: boolean;
  target?: TransformTarget;
  layerId: string;
  originalSnapshot: HTMLCanvasElement | null;
  originalLayerRest?: HTMLCanvasElement | null;
  previewSnapshot?: HTMLCanvasElement | null;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // In radians
  scaleX: number;
  scaleY: number;
  skewX?: number;
  skewY?: number;
  mode?: TransformMode;
  /** Document-space 4 corners [TL, TR, BR, BL] when mode is 'perspective' or 'distort'. */
  quad?: [Point, Point, Point, Point];
  /** Document-space control mesh when mode is 'warp'. */
  warpGrid?: TransformWarpGrid;
  warpPreset?: 'none' | 'arc' | 'arch' | 'bulge' | 'flag' | 'wave' | 'twist';
  warpBend?: number;
}

export interface DocumentState {
  id: string;
  name: string;
  width: number;
  height: number;
  zoom: number; // 1 = 100%
  pan: Point;
  activeLayerId: string;
}

export interface DocumentSession {
  id: string;
  name: string;
  width: number;
  height: number;
  zoom: number;
  pan: Point;
  layers: Layer[];
  activeLayerId: string;
  selectedLayerIds?: string[];
  isDirty?: boolean;
  history?: HistoryManager;
  historyEntries?: HistoryEntry[];
  guides?: Guide[];
  lastSavedAt?: number | null;
  savedSelections?: Array<{
    id: string;
    name: string;
    mask: Uint8Array;
    width: number;
    height: number;
    createdAt: number;
  }>;
  selectionSnapshot?: Uint8Array | null;
  paths?: VectorPath[];
  activePathId?: string | null;
  activeChannel?: 'rgb' | 'red' | 'green' | 'blue';
}

export interface ContextMenuItem {
  label?: string;
  shortcut?: string;
  disabled?: boolean;
  divider?: boolean;
  header?: boolean;
  checked?: boolean;
  colorDot?: string;
  onClick?: () => void;
  submenu?: ContextMenuItem[];
}

export interface ContextMenuState {
  x: number;
  y: number;
  title?: string;
  items: ContextMenuItem[];
  isBrushPicker?: boolean;
}

export interface DiscardConfirmationState {
  isOpen: boolean;
  title?: string;
  message?: string;
  onConfirm: () => void;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: 'danger' | 'warning';
}

export interface PromptModalState {
  isOpen: boolean;
  title: string;
  label?: string;
  defaultValue?: string;
  placeholder?: string;
  confirmText?: string;
  onConfirm: (value: string) => void;
}
