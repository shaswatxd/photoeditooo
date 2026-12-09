export const LEVELS_MIN_GAMMA = 0.1;
export const LEVELS_MAX_GAMMA = 9.99;

export type InputLevelsHandle = 'black' | 'gamma' | 'white';
export type OutputLevelsHandle = 'outBlack' | 'outWhite';

export interface CurvePoint {
  x: number;
  y: number;
}

const LOG_HALF = Math.log(0.5);
const MIN_MIDTONE_RATIO = Math.pow(0.5, LEVELS_MAX_GAMMA);
const MAX_MIDTONE_RATIO = Math.pow(0.5, LEVELS_MIN_GAMMA);

/** Clamps gamma to [0.1, 9.99] rounded to 2 decimals; non-finite inputs fall back to 1.0. */
export function clampGamma(gamma: number): number {
  if (!Number.isFinite(gamma)) return 1.0;
  const clamped = Math.max(LEVELS_MIN_GAMMA, Math.min(LEVELS_MAX_GAMMA, gamma));
  return Math.round(clamped * 100) / 100;
}

/** Clamps an integer 8-bit level value inside [min, max]. */
export function clampByteLevel(value: number, min = 0, max = 255): number {
  if (!Number.isFinite(value)) return min;
  return Math.max(min, Math.min(max, Math.round(value)));
}

/**
 * Converts gamma into normalized [0, 1] position between input black and white.
 * Matches `createLevelsLut` (`norm^(1 / gamma) = 0.5` at the midtone handle).
 */
export function gammaToMidtoneRatio(gamma: number): number {
  return Math.pow(0.5, clampGamma(gamma));
}

/** Inverse of `gammaToMidtoneRatio`: converts normalized midtone position into gamma. */
export function midtoneRatioToGamma(ratio: number): number {
  if (!Number.isFinite(ratio)) return 1.0;
  const clamped = Math.max(MIN_MIDTONE_RATIO, Math.min(MAX_MIDTONE_RATIO, ratio));
  return clampGamma(Math.log(clamped) / LOG_HALF);
}

/** Returns the 0..255 track position of the midtone handle given black, gamma, and white. */
export function gammaToInputPos(inBlack: number, inGamma: number, inWhite: number): number {
  const span = Math.max(1, inWhite - inBlack);
  return inBlack + gammaToMidtoneRatio(inGamma) * span;
}

/** Converts a 0..255 track position into a clamped gamma value between `inBlack` and `inWhite`. */
export function inputPosToGamma(pos255: number, inBlack: number, inWhite: number): number {
  const span = Math.max(1, inWhite - inBlack);
  return midtoneRatioToGamma((pos255 - inBlack) / span);
}

/** Steps gamma visually left (-1, higher gamma/brighter) or right (+1, lower gamma/darker). */
export function stepGammaByDirection(inGamma: number, direction: -1 | 1, coarse = false): number {
  const delta = (coarse ? 0.25 : 0.05) * (direction === -1 ? 1 : -1);
  return clampGamma(inGamma + delta);
}

/** Picks the nearest input levels handle for a click/pointer position along 0..255. */
export function pickInputLevelsHandle(
  pos255: number,
  inBlack: number,
  inGamma: number,
  inWhite: number
): InputLevelsHandle {
  const midPos = gammaToInputPos(inBlack, inGamma, inWhite);
  if (pos255 <= inBlack) return 'black';
  if (pos255 >= inWhite) return 'white';

  const dBlack = Math.abs(pos255 - inBlack);
  const dMid = Math.abs(pos255 - midPos);
  const dWhite = Math.abs(pos255 - inWhite);

  if (dBlack <= dMid && dBlack <= dWhite) return 'black';
  if (dWhite <= dMid && dWhite < dBlack) return 'white';
  return 'gamma';
}

/** Picks the nearest output levels handle for a click/pointer position along 0..255. */
export function pickOutputLevelsHandle(
  pos255: number,
  outBlack: number,
  outWhite: number
): OutputLevelsHandle {
  if (outBlack === outWhite) {
    if (outBlack === 0) return 'outWhite';
    if (outWhite === 255) return 'outBlack';
    return pos255 < outBlack ? 'outBlack' : 'outWhite';
  }
  return Math.abs(pos255 - outBlack) <= Math.abs(pos255 - outWhite) ? 'outBlack' : 'outWhite';
}

/** Selects an existing control point within `hitRadius`, or inserts a new interior point sorted by x. */
export function insertOrSelectCurvePoint(
  points: CurvePoint[],
  x: number,
  y: number,
  hitRadius = 12
): { points: CurvePoint[]; selectedIndex: number } {
  const cx = clampByteLevel(x, 0, 255);
  const cy = clampByteLevel(y, 0, 255);

  let closestIdx = -1;
  let closestDist = Infinity;
  for (let i = 0; i < points.length; i++) {
    const dist = Math.hypot(points[i].x - cx, points[i].y - cy);
    if (dist <= hitRadius && dist < closestDist) {
      closestDist = dist;
      closestIdx = i;
    }
  }

  if (closestIdx !== -1) {
    return { points, selectedIndex: closestIdx };
  }

  const interiorX = clampByteLevel(cx, 1, 254);
  const existingIdx = points.findIndex((p) => p.x === interiorX);
  if (existingIdx !== -1) {
    const next = points.map((p, idx) => (idx === existingIdx ? { x: interiorX, y: cy } : p));
    return { points: next, selectedIndex: existingIdx };
  }

  const newPoint = { x: interiorX, y: cy };
  const next = [...points, newPoint].sort((a, b) => a.x - b.x);
  const newIdx = next.indexOf(newPoint);
  return { points: next, selectedIndex: newIdx };
}

/**
 * Moves a curve control point while preserving endpoint x-coordinates (0 and 255)
 * and keeping interior points strictly ordered between neighbors so `selectedIndex` stays stable.
 */
export function moveCurvePoint(
  points: CurvePoint[],
  selectedIndex: number,
  x: number,
  y: number
): { points: CurvePoint[]; selectedIndex: number } {
  if (selectedIndex < 0 || selectedIndex >= points.length) {
    return { points, selectedIndex };
  }

  const cy = clampByteLevel(y, 0, 255);
  const isStart = selectedIndex === 0;
  const isEnd = selectedIndex === points.length - 1;

  let nx: number;
  if (isStart) {
    nx = 0;
  } else if (isEnd) {
    nx = 255;
  } else {
    const minX = Math.max(1, points[selectedIndex - 1].x + 1);
    const maxX = Math.min(254, points[selectedIndex + 1].x - 1);
    nx = minX <= maxX ? clampByteLevel(x, minX, maxX) : points[selectedIndex].x;
  }

  const next = points.map((p, idx) => (idx === selectedIndex ? { x: nx, y: cy } : p));
  return { points: next, selectedIndex };
}

/** Nudges the selected curve control point by `(dx, dy)` using `moveCurvePoint` bounds. */
export function nudgeCurvePoint(
  points: CurvePoint[],
  selectedIndex: number,
  dx: number,
  dy: number
): { points: CurvePoint[]; selectedIndex: number } {
  if (selectedIndex < 0 || selectedIndex >= points.length) {
    return { points, selectedIndex };
  }
  const current = points[selectedIndex];
  return moveCurvePoint(points, selectedIndex, current.x + dx, current.y + dy);
}
