import { useEditorStore } from '../../store/useEditorStore';
import type { Layer } from '../Layer';
import { limitToSelection } from './limitToSelection';

/** Writes edited pixels to a layer, keeping the originals outside any selection. */
export function putWithinSelection(layer: Layer, original: ImageData, result: ImageData): void {
  const { selectionMask, document: doc } = useEditorStore.getState();
  if (selectionMask.hasSelection()) {
    const mask = selectionMask.getMaskData(doc.width, doc.height);
    limitToSelection(original.data, result.data, layer, mask, doc.width, doc.height);
  }
  layer.ctx.putImageData(result, 0, 0);
}
