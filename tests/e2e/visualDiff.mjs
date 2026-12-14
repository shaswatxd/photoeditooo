/**
 * Pure RGBA pixel-diff utility for visual regression testing.
 * Returns mismatch pixel count, mismatch percentage, and a diff RGBA buffer.
 */
export function compareRgbaBuffers(baseline, actual, width, height, channelTolerance = 12) {
  const totalPixels = Math.max(1, width * height);
  const diffRgba = new Uint8ClampedArray(width * height * 4);
  if (baseline.length !== actual.length || baseline.length !== width * height * 4) {
    return {
      mismatchPixels: totalPixels,
      totalPixels,
      mismatchPercent: 100,
      diffRgba,
    };
  }

  let mismatchPixels = 0;
  for (let i = 0; i < baseline.length; i += 4) {
    const dr = Math.abs(baseline[i] - actual[i]);
    const dg = Math.abs(baseline[i + 1] - actual[i + 1]);
    const db = Math.abs(baseline[i + 2] - actual[i + 2]);
    const da = Math.abs(baseline[i + 3] - actual[i + 3]);

    if (
      dr > channelTolerance ||
      dg > channelTolerance ||
      db > channelTolerance ||
      da > channelTolerance
    ) {
      mismatchPixels++;
      diffRgba[i] = 255;
      diffRgba[i + 1] = 0;
      diffRgba[i + 2] = 128;
      diffRgba[i + 3] = 255;
    } else {
      diffRgba[i] = Math.round(actual[i] * 0.25);
      diffRgba[i + 1] = Math.round(actual[i + 1] * 0.25);
      diffRgba[i + 2] = Math.round(actual[i + 2] * 0.25);
      diffRgba[i + 3] = 255;
    }
  }

  return {
    mismatchPixels,
    totalPixels,
    mismatchPercent: (mismatchPixels / totalPixels) * 100,
    diffRgba,
  };
}
