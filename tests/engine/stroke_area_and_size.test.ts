import { describe, expect, it } from 'vitest';
import { strokeArea } from '../../src/core/tools/strokeArea';
import { CloneStampTool } from '../../src/core/tools/CloneStampTool';
import { Layer } from '../../src/core/Layer';
import { MAX_BRUSH_SIZE, sizeKeyFor, sizeToSlider, sliderToSize, stepBrushSize } from '../../src/utils/brushSize';

describe('strokeArea', () => {
  it('fills the line between far apart samples', () => {
    const area = strokeArea([{ x: 5, y: 10 }, { x: 45, y: 10 }], 3, 50, 20);
    for (let x = 5; x <= 45; x++) expect(area[10 * 50 + x]).toBe(1);
    expect(area[15 * 50 + 25]).toBe(0);
  });

  it('marks a disc for a single click and nothing for no points', () => {
    expect(strokeArea([{ x: 5, y: 5 }], 1, 11, 11).reduce((a, b) => a + b, 0)).toBe(5);
    expect(strokeArea([], 4, 11, 11).some(Boolean)).toBe(false);
  });
});

describe('brush size', () => {
  it('survives the trip through the slider and always moves when stepped', () => {
    for (const size of [1, 2, 15, 80, 250, MAX_BRUSH_SIZE]) expect(sliderToSize(sizeToSlider(size))).toBe(size);
    for (let size = 1; size < MAX_BRUSH_SIZE; size++) expect(stepBrushSize(size, true)).toBeGreaterThan(size);
    for (let size = MAX_BRUSH_SIZE; size > 1; size--) expect(stepBrushSize(size, false)).toBeLessThan(size);
    expect(stepBrushSize(1, false)).toBe(1);
  });

  it('belongs to the active tool', () => {
    expect(sizeKeyFor('eraser')).toBe('eraserSize');
    expect(sizeKeyFor('smudge')).toBe('blurSharpenSize');
    expect(sizeKeyFor('clone-stamp')).toBe('brushSize');
  });
});

describe('clone stamp alignment', () => {
  it('keeps its offset when a later stroke is cancelled by a pinch, not when the first one is', () => {
    const layer = new Layer({ name: 'L', width: 100, height: 100 });
    const clone = new CloneStampTool({ size: 10 });
    clone.setSource(20, 20);
    clone.onPointerDown(50, 60, layer);
    clone.reset();
    expect(clone.getOffset()).toBeNull();
    clone.onPointerDown(50, 60, layer);
    clone.onPointerUp(layer);
    clone.onPointerDown(70, 70, layer);
    clone.reset();
    expect(clone.getOffset()).toEqual({ x: -30, y: -40 });
  });
});
