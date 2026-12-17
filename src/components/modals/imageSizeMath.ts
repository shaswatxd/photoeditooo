/** Size arithmetic for the Image size dialog, kept apart so it can be tested. */

export type SizeUnit = 'px' | '%';

interface Size {
  width: number;
  height: number;
}

/**
 * Pixel size the two fields ask for, before the canvas limit is applied. An
 * empty or zero field keeps that side as it is, rather than shrinking it to 1 px.
 */
export function requestedImageSize(unit: SizeUnit, width: string, height: string, doc: Size): Size {
  const w = Number(width);
  const h = Number(height);
  if (unit === '%') {
    return {
      width: Math.round((doc.width * (w > 0 ? w : 100)) / 100),
      height: Math.round((doc.height * (h > 0 ? h : 100)) / 100),
    };
  }
  return { width: w > 0 ? Math.round(w) : doc.width, height: h > 0 ? Math.round(h) : doc.height };
}

/**
 * The other field's value when proportions are kept and one side changes, or
 * null while the typed value is not a usable number yet (so clearing a field
 * to retype it doesn't wipe the other one).
 */
export function linkedSide(unit: SizeUnit, value: string, doc: Size, changed: 'width' | 'height'): string | null {
  const n = Number(value);
  if (!(n > 0)) return null;
  if (unit === '%') return value;
  const ratio = doc.width / (doc.height || 1);
  const other = changed === 'width' ? n / ratio : n * ratio;
  return String(Math.max(1, Math.round(other)));
}
