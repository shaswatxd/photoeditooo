export type ToolType =
  | 'move'
  | 'magic-wand'
  | 'marquee-rect'
  | 'marquee-ellipse'
  | 'lasso'
  | 'crop'
  | 'eyedropper'
  | 'healing'
  | 'brush'
  | 'clone-stamp'
  | 'eraser'
  | 'dodge'
  | 'burn'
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
  | 'hand'
  | 'zoom';

export type BlendMode =
  | 'source-over'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion';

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

export interface LayerStyles {
  dropShadow?: DropShadowStyle;
  stroke?: StrokeStyle;
}

export interface Guide {
  id: string;
  type: 'h' | 'v';
  pos: number;
}

export interface LayerData {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0 to 1
  blendMode: BlendMode;
  x: number;
  y: number;
  width: number;
  height: number;
  imageData?: ImageData;
}

export interface PathAnchor {
  x: number;
  y: number;
  cp1?: Point; // In-handle control point
  cp2?: Point; // Out-handle control point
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
  eraserSize: number;
  tolerance: number; // For paint bucket
  wandTolerance: number; // For magic wand
  wandContiguous: boolean; // For magic wand
  healingSize: number; // For Spot Healing Brush
  dodgeBurnRange: 'shadows' | 'midtones' | 'highlights';
  dodgeBurnExposure: number; // 0.05 to 1.0 (5% to 100%)
  fontSize: number;
  fontFamily: string;
  textColor: string;
  shapeFillColor: string;
  shapeStrokeColor: string;
  shapeStrokeWidth: number;
  cropAspect: 'free' | '1:1' | '16:9' | '4:3';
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
}

export type TransformTarget = 'layer' | 'selection-content' | 'selection-bounds';

export interface TransformState {
  active: boolean;
  target?: TransformTarget;
  layerId: string;
  originalSnapshot: HTMLCanvasElement | null;
  originalLayerRest?: HTMLCanvasElement | null;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number; // In radians
  scaleX: number;
  scaleY: number;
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

export interface ContextMenuItem {
  label?: string;
  shortcut?: string;
  disabled?: boolean;
  divider?: boolean;
  header?: boolean;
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
