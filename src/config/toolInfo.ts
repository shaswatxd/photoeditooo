import { ToolType } from '../types/editor';

export interface ToolInfo {
  /** Short name shown in tooltips, menus and the options bar. */
  name: string;
  /** What the tool does, in one line. */
  description: string;
  /** How to use it, shown in the status bar while the tool is active. */
  howTo: string;
}

const SELECTION_KEYS = 'Hold Shift to add to the selection, Alt to remove from it.';

/**
 * Plain-language names and help for every tool. Keep the hints true to the code:
 * each modifier key named here is handled in DocumentViewport or useKeyboardShortcuts.
 */
export const TOOL_INFO: Record<ToolType, ToolInfo> = {
  move: {
    name: 'Move',
    description: 'Move a layer or the selected pixels',
    howTo: 'Drag to move the layer. Drag a corner handle to resize; hold Shift to keep its proportions.',
  },
  'marquee-rect': {
    name: 'Rectangle select',
    description: 'Select a rectangular area',
    howTo: `Drag to select an area; drag inside it to move it. ${SELECTION_KEYS}`,
  },
  'marquee-ellipse': {
    name: 'Ellipse select',
    description: 'Select an oval or round area',
    howTo: `Drag to select an area; drag inside it to move it. ${SELECTION_KEYS}`,
  },
  lasso: {
    name: 'Lasso',
    description: 'Select an area by placing points around it',
    howTo: 'Click to place points around the area. Press Enter to close the selection, Esc to start over.',
  },
  'magic-wand': {
    name: 'Magic wand',
    description: 'Select pixels of a similar color',
    howTo: `Click a color to select similar pixels. ${SELECTION_KEYS}`,
  },
  'quick-selection': {
    name: 'Quick selection',
    description: 'Paint over an object to select it',
    howTo: `Drag over the object you want to select. ${SELECTION_KEYS}`,
  },
  'object-select': {
    name: 'Object select',
    description: 'Click an object to select it with on-device AI',
    howTo: `Click any object: a person, pet, product or thing. ${SELECTION_KEYS}`,
  },
  crop: {
    name: 'Crop',
    description: 'Cut the image to a new size',
    howTo: 'Drag the corners or edges, or draw a new box. Press Enter to crop, Esc to cancel.',
  },
  eyedropper: {
    name: 'Eyedropper',
    description: 'Pick a color from the image',
    howTo: 'Click the image to use that color as the foreground color.',
  },
  healing: {
    name: 'Spot healing',
    description: 'Remove spots and small marks',
    howTo: 'Paint over a spot to blend it into the area around it. Press [ or ] to change the size.',
  },
  patch: {
    name: 'Patch',
    description: 'Replace an area with pixels from another part',
    howTo: 'Select the area to fix with Lasso or Rectangle select, then drag the selection onto a clean part.',
  },
  'remove-object': {
    name: 'Remove object',
    description: 'Draw around or paint over something to make it disappear',
    howTo: 'Draw a loose loop around the thing to remove and let go, or switch to Brush and paint over it. Press [ or ] to change the brush size.',
  },
  brush: {
    name: 'Brush',
    description: 'Paint with the foreground color',
    howTo: 'Drag to paint. Press [ or ] to change the brush size.',
  },
  'history-brush': {
    name: 'History brush',
    description: 'Paint an earlier version of the photo back in',
    howTo: 'Paint to bring back the layer as it was at the history step marked with the brush in the History panel (the first step unless you pick one).',
  },
  'clone-stamp': {
    name: 'Clone stamp',
    description: 'Copy one part of the image onto another',
    howTo: 'Alt+click to choose the source, then paint to copy from it.',
  },
  eraser: {
    name: 'Eraser',
    description: 'Erase pixels to transparency',
    howTo: 'Drag to erase. Press [ or ] to change the size.',
  },
  'magic-eraser': {
    name: 'Magic eraser',
    description: 'Erase an area of similar color in one click',
    howTo: 'Click a color to erase it, for example a plain background. Raise Tolerance to erase more shades.',
  },
  dodge: {
    name: 'Dodge',
    description: 'Lighten areas where you paint',
    howTo: 'Drag over an area to lighten it.',
  },
  burn: {
    name: 'Burn',
    description: 'Darken areas where you paint',
    howTo: 'Drag over an area to darken it.',
  },
  sponge: {
    name: 'Sponge',
    description: 'Make colors stronger or weaker where you paint',
    howTo: 'Drag over an area to change how strong its colors are.',
  },
  blur: {
    name: 'Blur',
    description: 'Soften details where you paint',
    howTo: 'Drag over an area to soften it.',
  },
  sharpen: {
    name: 'Sharpen',
    description: 'Make details crisper where you paint',
    howTo: 'Drag over an area to sharpen it.',
  },
  smudge: {
    name: 'Smudge',
    description: 'Push pixels around like wet paint',
    howTo: 'Drag to smear the pixels in the direction you move.',
  },
  gradient: {
    name: 'Gradient',
    description: 'Fill with a smooth blend of two colors',
    howTo: 'Drag to blend from the foreground color to the background color.',
  },
  'paint-bucket': {
    name: 'Paint bucket',
    description: 'Fill an area of similar color',
    howTo: 'Click an area to fill it with the foreground color.',
  },
  pen: {
    name: 'Pen',
    description: 'Draw precise paths and curves',
    howTo: 'Click to add points. Drag to make a curve.',
  },
  text: {
    name: 'Type',
    description: 'Add text',
    howTo: 'Click the canvas to add text.',
  },
  'shape-rect': {
    name: 'Rectangle',
    description: 'Draw a rectangle',
    howTo: 'Drag to draw a rectangle.',
  },
  'shape-ellipse': {
    name: 'Ellipse',
    description: 'Draw an ellipse or circle',
    howTo: 'Drag to draw an ellipse.',
  },
  'shape-line': {
    name: 'Line',
    description: 'Draw a straight line',
    howTo: 'Drag to draw a line.',
  },
  'shape-custom': {
    name: 'Custom shape',
    description: 'Draw a ready-made shape',
    howTo: 'Pick a shape in the options bar, then drag to draw it.',
  },
  hand: {
    name: 'Hand',
    description: 'Move around the image',
    howTo: 'Drag to move around the image. With any tool, hold Space and drag to do the same.',
  },
  zoom: {
    name: 'Zoom',
    description: 'Zoom in and out',
    howTo: 'Click to zoom in, Alt+click to zoom out. You can also scroll to zoom.',
  },
};
