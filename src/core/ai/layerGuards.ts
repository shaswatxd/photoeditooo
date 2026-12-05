import type { Layer } from '../Layer';

export type AiLayerGuardTarget = Pick<Layer, 'type' | 'locked' | 'lockPixels'>;

/** Returns true when a layer holds renderable bounds usable for non-destructive AI selection. */
export function canInspectLayerForAi<T extends AiLayerGuardTarget>(
  layer: T | null | undefined
): layer is T {
  return Boolean(layer && layer.type !== 'group' && layer.type !== 'adjustment');
}

/** Returns true when an active layer is an unlocked raster layer safe for pixel-mutating AI edits. */
export function canMutateRasterLayerForAi<T extends AiLayerGuardTarget>(
  layer: T | null | undefined
): layer is T {
  return Boolean(layer && !layer.locked && !layer.lockPixels && layer.type === 'raster');
}
