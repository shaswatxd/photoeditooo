const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));

/**
 * A "16:9" style label for a size whose sides reduce to small whole numbers,
 * or null when the ratio has no short name (A4, most phone screens).
 */
export function aspectLabel(width: number, height: number, maxTerm = 32): string | null {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width <= 0 || height <= 0) return null;
  const d = gcd(width, height);
  const a = width / d;
  const b = height / d;
  return a <= maxTerm && b <= maxTerm ? `${a}:${b}` : null;
}
