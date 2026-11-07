import { describe, it, expect } from 'vitest';
import { matteToDocumentMask, type SubjectMatte } from '../../src/core/ai/SubjectMatte';

function matte(alpha: number[], width: number, height: number): SubjectMatte {
  return {
    alpha: Uint8ClampedArray.from(alpha),
    width,
    height,
    engine: 'selfie-multiclass',
    coverage: 0.5,
  };
}

describe('Subject matte → document selection', () => {
  it('maps layer pixels to document coordinates with the layer offset', () => {
    // 2x2 matte: top-left and bottom-right are foreground.
    const source = matte([255, 0, 0, 255], 2, 2);
    const { mask, hasPixels } = matteToDocumentMask(source, 10, 5, 20, 20);

    expect(hasPixels).toBe(true);
    expect(mask[5 * 20 + 10]).toBe(255);
    expect(mask[6 * 20 + 11]).toBe(255);
    expect(mask[5 * 20 + 11]).toBe(0);
    expect(mask[6 * 20 + 10]).toBe(0);
  });

  it('treats soft alpha below 50% as background', () => {
    const source = matte([127, 128], 2, 1);
    const { mask } = matteToDocumentMask(source, 0, 0, 2, 1);

    expect(mask[0]).toBe(0);
    expect(mask[1]).toBe(255);
  });

  it('never writes outside the document bounds', () => {
    const source = matte([255, 255, 255, 255], 2, 2);
    const { mask, hasPixels } = matteToDocumentMask(source, -1, -1, 2, 2);

    expect(mask.length).toBe(4);
    // Only the bottom-right matte pixel (layer 1,1) lands inside the document.
    expect(mask[0]).toBe(255);
    expect(hasPixels).toBe(true);
  });

  it('reports an empty result when the matte sits completely off-canvas', () => {
    const source = matte([255, 255, 255, 255], 2, 2);
    const { mask, hasPixels } = matteToDocumentMask(source, 50, 50, 4, 4);

    expect(hasPixels).toBe(false);
    expect(mask.every((value) => value === 0)).toBe(true);
  });
});
