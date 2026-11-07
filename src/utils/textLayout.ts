export interface CurvedGlyph {
  char: string;
  /** Centre point of the glyph on the arc. */
  x: number;
  y: number;
  rotation: number;
  width: number;
}

/**
 * Lays out single characters along a circular arc.
 *
 * @param curve -100..100. Positive arches the text upward, negative downward.
 *              `curve = 0` is not handled here (draw straight text instead).
 * @param centerX Horizontal centre of the arc.
 * @param baseline Vertical anchor for the middle of the text run.
 */
export function layoutCurvedText(
  chars: string[],
  widths: number[],
  curve: number,
  centerX: number,
  baseline: number
): CurvedGlyph[] {
  const clamped = Math.max(-100, Math.min(100, curve));
  if (clamped === 0 || chars.length === 0) return [];

  const total = widths.reduce((sum, width) => sum + width, 0);
  if (total <= 0) return [];

  const span = (Math.abs(clamped) / 100) * Math.PI;
  const radius = total / span;
  const direction = clamped > 0 ? 1 : -1;

  const glyphs: CurvedGlyph[] = [];
  let traveled = 0;

  for (let i = 0; i < chars.length; i++) {
    const width = widths[i] ?? 0;
    const midpoint = traveled + width / 2;
    traveled += width;

    const theta = (midpoint / total - 0.5) * span;
    glyphs.push({
      char: chars[i],
      x: centerX + Math.sin(theta) * radius,
      y: baseline + direction * radius * (1 - Math.cos(theta)),
      rotation: direction * theta,
      width,
    });
  }

  return glyphs;
}
