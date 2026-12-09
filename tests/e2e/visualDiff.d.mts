export interface RgbaDiffResult {
  mismatchPixels: number;
  totalPixels: number;
  mismatchPercent: number;
  diffRgba: Uint8ClampedArray;
}

export function compareRgbaBuffers(
  baseline: ArrayLike<number>,
  actual: ArrayLike<number>,
  width: number,
  height: number,
  channelTolerance?: number
): RgbaDiffResult;
