import { TextWarpStyle } from '../types/editor';

export interface CurvedGlyph {
  char: string;
  /** Centre point of the glyph on the arc. */
  x: number;
  y: number;
  rotation: number;
  width: number;
  scaleX?: number;
  scaleY?: number;
}

export interface WarpedGlyph extends CurvedGlyph {
  scaleX: number;
  scaleY: number;
}

/**
 * Lays out single characters along a circular arc (legacy / simple curve).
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
      scaleX: 1,
      scaleY: 1,
    });
  }

  return glyphs;
}

/**
 * High-performance, Photoshop/Photopea-grade vector text warp layout engine.
 * Computes exact glyph position, rotation angle, and scale factors at zero latency.
 */
export function layoutWarpedText(
  chars: string[],
  widths: number[],
  style: TextWarpStyle,
  bend: number = 0,
  hDistort: number = 0,
  vDistort: number = 0,
  centerX: number,
  baseline: number,
  fontSize: number = 32
): WarpedGlyph[] {
  if (chars.length === 0 || style === 'none') return [];
  const total = widths.reduce((sum, w) => sum + w, 0);
  if (total <= 0) return [];

  const clampedBend = Math.max(-100, Math.min(100, bend));
  const clampedHDistort = Math.max(-100, Math.min(100, hDistort));
  const clampedVDistort = Math.max(-100, Math.min(100, vDistort));

  const startX = centerX - total / 2;
  const glyphs: WarpedGlyph[] = [];
  let traveled = 0;

  for (let i = 0; i < chars.length; i++) {
    const width = widths[i] ?? 0;
    const midpoint = traveled + width / 2;
    traveled += width;

    const u = total > 0 ? midpoint / total : 0.5; // 0..1
    const t = (u - 0.5) * 2; // -1..1 normalized from center

    // Perspective / trapezoidal distortion scale factors
    const hFactor = 1 + (t * clampedHDistort) / 100 * 0.5;
    const vFactor = 1 + (t * clampedVDistort) / 100 * 0.4;
    let scaleX = Math.max(0.1, hFactor);
    let scaleY = Math.max(0.1, vFactor);

    let x = startX + midpoint;
    let y = baseline;
    let rotation = 0;

    switch (style) {
      case 'arc': {
        const span = (Math.max(1, Math.abs(clampedBend)) / 100) * Math.PI;
        const radius = total / span;
        const dir = clampedBend >= 0 ? 1 : -1;
        const theta = (u - 0.5) * span;

        x = centerX + Math.sin(theta) * radius;
        y = baseline + dir * radius * (1 - Math.cos(theta));
        rotation = dir * theta;
        break;
      }

      case 'arch': {
        // Vertical sides stay upright (rotation = 0), baseline curves smoothly
        const archHeight = -(clampedBend / 100) * (fontSize * 1.5) * (1 - t * t);
        x = startX + midpoint;
        y = baseline + archHeight;
        rotation = 0;
        break;
      }

      case 'bulge': {
        // Middle expands outward, edges contract
        const bulgeFactor = 1 + (clampedBend / 100) * (1 - t * t) * 0.8;
        scaleX *= Math.max(0.2, bulgeFactor * 0.9);
        scaleY *= Math.max(0.2, bulgeFactor);
        x = centerX + (midpoint - total / 2) * (1 + (clampedBend / 100) * (1 - t * t) * 0.2);
        y = baseline;
        rotation = 0;
        break;
      }

      case 'wave': {
        // Sine wave undulation
        const phase = u * Math.PI * 2;
        const amplitude = (clampedBend / 100) * fontSize * 0.85;
        const yOffset = Math.sin(phase) * amplitude;
        const tangent = Math.cos(phase) * amplitude * (Math.PI * 2 / Math.max(1, total));

        x = startX + midpoint;
        y = baseline + yOffset;
        rotation = Math.atan(tangent);
        break;
      }

      case 'flag': {
        // Wave combined with diagonal wind tilt
        const phase = u * Math.PI * 2;
        const amplitude = (clampedBend / 100) * fontSize * 0.65;
        const tilt = (u - 0.5) * (clampedBend / 100) * fontSize * 0.45;
        const yOffset = Math.sin(phase) * amplitude + tilt;
        const tangent = Math.cos(phase) * amplitude * (Math.PI * 2 / Math.max(1, total));

        x = startX + midpoint;
        y = baseline + yOffset;
        rotation = Math.atan(tangent) + (clampedBend / 100) * 0.12;
        break;
      }

      case 'circle': {
        // Full radial circular badge text
        const circleSpan = Math.PI * 1.8;
        const radius = Math.max(total / circleSpan, fontSize * 1.5);
        const dir = clampedBend >= 0 ? 1 : -1;
        const angle = (u - 0.5) * circleSpan * dir - Math.PI / 2;

        x = centerX + Math.cos(angle) * radius;
        y = baseline + Math.sin(angle) * radius + radius * 0.8;
        rotation = angle + Math.PI / 2;
        break;
      }

      case 'fisheye': {
        // Center bulges forward, edges compressed like wide-angle lens
        const eyeFactor = 1 + (clampedBend / 100) * (1 - Math.abs(t)) * 0.7;
        scaleX *= Math.max(0.2, eyeFactor);
        scaleY *= Math.max(0.2, eyeFactor);
        const signedDist = Math.sign(t) * Math.pow(Math.abs(t), Math.max(0.3, 1 - (clampedBend / 100) * 0.4));
        x = centerX + signedDist * (total / 2);
        y = baseline;
        rotation = 0;
        break;
      }
    }

    glyphs.push({
      char: chars[i],
      x,
      y,
      rotation,
      scaleX,
      scaleY,
      width,
    });
  }

  return glyphs;
}
