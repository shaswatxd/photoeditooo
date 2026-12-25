import type { Layer } from '../../core/Layer';
import { canMutateRasterLayerForAi } from '../../core/ai/layerGuards';

type Candidate = Pick<Layer, 'id' | 'type' | 'locked' | 'lockPixels' | 'visible' | 'width' | 'height'>;

/**
 * The layer a photo command should work on: the chosen one when it holds pixels,
 * otherwise the largest visible photo. On a phone the layer list is out of sight,
 * so "Remove background" must not fail because a caption is selected.
 */
export function pickPhotoLayer<T extends Candidate>(layers: readonly T[], activeId: string | null | undefined): T | null {
  const active = layers.find((l) => l.id === activeId);
  if (canMutateRasterLayerForAi(active)) return active;
  let best: T | null = null;
  for (const layer of layers) {
    if (!layer.visible || !canMutateRasterLayerForAi(layer)) continue;
    // The list runs from the bottom up, so on a tie the photo wins over effects painted above it.
    if (!best || layer.width * layer.height > best.width * best.height) best = layer;
  }
  return best;
}
