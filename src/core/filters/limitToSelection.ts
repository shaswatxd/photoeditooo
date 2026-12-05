/**
 * Puts the original pixels back outside the selection, blending by mask value so
 * feathered edges stay soft. The mask is document-sized; pixels are layer-sized.
 */
export function limitToSelection(
  original: Uint8ClampedArray,
  filtered: Uint8ClampedArray,
  layer: { width: number; height: number; x: number; y: number },
  mask: Uint8Array,
  docWidth: number,
  docHeight: number
): void {
  for (let y = 0; y < layer.height; y++) {
    const docY = y + Math.round(layer.y);
    for (let x = 0; x < layer.width; x++) {
      const docX = x + Math.round(layer.x);
      const inside = docX >= 0 && docY >= 0 && docX < docWidth && docY < docHeight;
      const keep = inside ? mask[docY * docWidth + docX] / 255 : 0;
      if (keep === 1) continue;
      const i = (y * layer.width + x) * 4;
      for (let c = i; c < i + 4; c++) {
        filtered[c] = original[c] + (filtered[c] - original[c]) * keep;
      }
    }
  }
}
