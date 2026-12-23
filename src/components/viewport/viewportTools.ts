import type React from 'react';
import { BrushTool } from '../../core/tools/BrushTool';
import { EraserTool } from '../../core/tools/EraserTool';
import { PaintBucketTool } from '../../core/tools/PaintBucketTool';
import { GradientTool } from '../../core/tools/GradientTool';
import { EyedropperTool } from '../../core/tools/EyedropperTool';
import { ShapeTool } from '../../core/tools/ShapeTool';
import { TextTool } from '../../core/tools/TextTool';
import { TransformTool } from '../../core/tools/TransformTool';
import { CropTool } from '../../core/tools/CropTool';
import { CloneStampTool } from '../../core/tools/CloneStampTool';
import { HistoryBrushTool } from '../../core/tools/HistoryBrushTool';
import { PatchTool } from '../../core/tools/PatchTool';
import { MagicWandTool } from '../../core/tools/MagicWandTool';
import { HealingBrushTool } from '../../core/tools/HealingBrushTool';
import { DodgeBurnTool } from '../../core/tools/DodgeBurnTool';
import { BlurSharpenTool } from '../../core/tools/BlurSharpenTool';
import { PenTool } from '../../core/tools/PenTool';
import { QuickSelectionTool } from '../../core/tools/QuickSelectionTool';

/** One instance of every pointer tool the canvas drives. */
export function createViewportTools() {
  return {
    brush: new BrushTool(),
    eraser: new EraserTool(),
    bucket: new PaintBucketTool(),
    gradient: new GradientTool(),
    eyedropper: new EyedropperTool(),
    shape: new ShapeTool(),
    text: new TextTool(),
    transform: new TransformTool(),
    crop: new CropTool(),
    clone: new CloneStampTool(),
    historyBrush: new HistoryBrushTool(),
    patch: new PatchTool(),
    magicWand: new MagicWandTool(),
    healing: new HealingBrushTool(),
    dodgeBurn: new DodgeBurnTool(),
    blurSharpen: new BlurSharpenTool(),
    pen: new PenTool(),
    quickSelection: new QuickSelectionTool(),
  };
}

export type ViewportTools = ReturnType<typeof createViewportTools>;

/**
 * Stylus pressure for brush dynamics. Only `pointerType === 'pen'` supplies
 * real pen pressure; a mouse reports 0.5 and finger touch often reports low
 * contact values or synthetic 0.5, which would thin and fade normal finger
 * strokes. With no pen pressure the brush paints at full size and opacity.
 */
export function stylusPressure(event: Pick<PointerEvent, 'pointerType' | 'pressure'>): number | undefined {
  if (event.pointerType !== 'pen') return undefined;
  const pressure = event.pressure;
  if (typeof pressure !== 'number' || !Number.isFinite(pressure) || pressure <= 0) {
    return undefined;
  }
  return Math.min(1, pressure);
}

/** Every pointer position bundled into this event, oldest first (fast strokes give several per frame). */
export function strokeSamples(event: React.PointerEvent): PointerEvent[] {
  const native = event.nativeEvent;
  const bundled = native.getCoalescedEvents?.() ?? [];
  return bundled.length > 0 ? bundled : [native];
}
