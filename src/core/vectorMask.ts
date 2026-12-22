/**
 * Renders a layer's vector mask (a closed path in document coordinates) into
 * its layer mask. Everything that reads masks (compositing, export, PSD,
 * thumbnails) keeps working unchanged, and the mask is redrawn sharp from the
 * path whenever the path changes.
 */
import type { Layer } from './Layer';
import type { PathAnchor, VectorMaskData } from '../types/editor';
import { PenTool } from './tools/PenTool';

/** Largest soft edge, in px. */
export const MAX_VECTOR_FEATHER = 250;

export function makeVectorMask(anchors: PathAnchor[], pathId: string | null): VectorMaskData {
  return {
    anchors: anchors.map((a) => ({ x: a.x, y: a.y, cp1: a.cp1 ? { ...a.cp1 } : undefined, cp2: a.cp2 ? { ...a.cp2 } : undefined })),
    pathId,
    feather: 0,
    invert: false,
  };
}

/** Draws `layer.vectorMask` into the layer mask (creating it). Returns false when there is nothing to draw. */
export function renderVectorMask(layer: Layer): boolean {
  const vm = layer.vectorMask;
  if (!vm || vm.anchors.length < 3) return false;
  if (!layer.maskCanvas || !layer.maskCtx) {
    layer.addMask(true);
    // Painting a vector-masked layer edits its pixels, not the mask.
    layer.editingTarget = 'layer';
  }
  const ctx = layer.maskCtx;
  if (!ctx) return false;
  const feather = Math.max(0, Math.min(MAX_VECTOR_FEATHER, vm.feather || 0));
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = vm.invert ? '#ffffff' : '#000000';
  ctx.fillRect(0, 0, layer.width, layer.height);
  if (feather > 0 && 'filter' in ctx) ctx.filter = `blur(${feather / 2}px)`;
  ctx.fillStyle = vm.invert ? '#000000' : '#ffffff';
  PenTool.tracePath(ctx, vm.anchors, true, layer.x, layer.y);
  ctx.fill();
  ctx.restore();
  layer.maskEnabled = true;
  layer.invalidateRenderCache();
  return true;
}
