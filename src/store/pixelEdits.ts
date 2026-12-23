import type { Layer } from '../core/Layer';
import { applyPixelEdit, type PixelEdit } from '../core/filters/pixelEdit';
import { putWithinSelection } from '../core/filters/putWithinSelection';
import { filterRunner } from '../core/workers/FilterRunner';
import { emitRecordedAction } from './actionRecorder';
import { useEditorStore } from './useEditorStore';
import { runWithProgress } from './useProgressStore';

function editableLayer(): Layer | null {
  const { layers, activeLayerId } = useEditorStore.getState();
  const layer = layers.find((l) => l.id === activeLayerId);
  return layer && !layer.locked && !layer.isGroup && layer.ctx ? layer : null;
}

/** Tells a running action recording about an edit made straight to the pixels. */
export function recordPixelEdit(edit: PixelEdit, label: string): void {
  // A copy, because dialogs keep changing the objects their settings live in.
  emitRecordedAction({ type: 'edit-pixels', edit: structuredClone(edit), label });
}

function commit(layer: Layer, before: ImageData, after: ImageData, label: string): void {
  putWithinSelection(layer, before, after);
  layer.invalidateRenderCache();
  useEditorStore.setState({ layers: [...useEditorStore.getState().layers], isDirty: true });
  useEditorStore.getState().pushHistory(label);
}

function editLayer(layer: Layer, edit: PixelEdit, label: string): void {
  // Read, change and write in one go, so two quick edits cannot overwrite each other.
  const before = layer.ctx.getImageData(0, 0, layer.width, layer.height);
  const after = layer.ctx.getImageData(0, 0, layer.width, layer.height);
  applyPixelEdit(after, edit);
  commit(layer, before, after, label);
  recordPixelEdit(edit, label);
}

/** Changes the active layer's pixels, inside the selection when there is one, as one undo step. */
export function editPixelsNow(edit: PixelEdit, label: string): boolean {
  const layer = editableLayer();
  if (!layer) return false;
  editLayer(layer, edit, label);
  return true;
}

/** Same as editPixelsNow, with a progress bar. */
export async function editPixels(edit: PixelEdit, label: string): Promise<boolean> {
  const layer = editableLayer();
  if (!layer) return false;
  await runWithProgress(
    { label, detail: 'Changing the layer…', percent: 40, completeDetail: `${label}: done` },
    () => editLayer(layer, edit, label)
  );
  return true;
}

/** Runs a recorded edit again. Slow filters go to the graphics chip or the worker, as in their dialogs. */
export async function replayPixelEdit(edit: PixelEdit, label: string): Promise<void> {
  const layer = editableLayer();
  if (!layer) throw new Error(`"${label}" needs an unlocked image layer. Select one and play the action again.`);
  if (edit.kind !== 'filter') {
    editLayer(layer, edit, label);
    return;
  }
  const before = layer.ctx.getImageData(0, 0, layer.width, layer.height);
  const { pixels } = await filterRunner.run(before.data, layer.width, layer.height, edit);
  commit(layer, before, new ImageData(new Uint8ClampedArray(pixels), layer.width, layer.height), label);
}
