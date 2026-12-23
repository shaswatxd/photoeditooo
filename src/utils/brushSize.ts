import type { ToolOptions, ToolType } from '../types/editor';

export const MAX_BRUSH_SIZE = 500;

type SizeKey = 'brushSize' | 'eraserSize' | 'healingSize' | 'blurSharpenSize';

/** The option that holds the active tool's size. */
export function sizeKeyFor(tool: ToolType): SizeKey {
  if (tool === 'eraser') return 'eraserSize';
  if (tool === 'healing') return 'healingSize';
  if (tool === 'blur' || tool === 'sharpen' || tool === 'smudge') return 'blurSharpenSize';
  return 'brushSize';
}

export function toolSize(tool: ToolType, options: ToolOptions): number {
  return options[sizeKeyFor(tool)] || 20;
}

/** One step up or down: fine for small brushes, about 10% for big ones. */
export function stepBrushSize(size: number, up: boolean, min = 1): number {
  const step = size < 10 || (!up && size === 10) ? 1 : size <= 30 ? 2 : Math.max(5, Math.round(size / 50) * 5);
  return Math.max(min, Math.min(MAX_BRUSH_SIZE, size + (up ? step : -step)));
}

/** Slider position (0…100) for a size, and back: small sizes get as much room as big ones. */
export function sizeToSlider(size: number, min = 1): number {
  const clamped = Math.max(min, Math.min(MAX_BRUSH_SIZE, size));
  return (100 * Math.log(clamped / min)) / Math.log(MAX_BRUSH_SIZE / min);
}

export function sliderToSize(position: number, min = 1): number {
  return Math.round(min * Math.pow(MAX_BRUSH_SIZE / min, position / 100));
}
