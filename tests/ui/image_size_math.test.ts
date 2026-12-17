import { describe, it, expect } from 'vitest';
import { linkedSide, requestedImageSize } from '../../src/components/modals/imageSizeMath';

const doc = { width: 1600, height: 1064 };

describe('Image size dialog arithmetic', () => {
  it('keeps proportions in pixels', () => {
    expect(linkedSide('px', '800', doc, 'width')).toBe('532');
    expect(linkedSide('px', '532', doc, 'height')).toBe('800');
  });

  it('copies the same percent to the other side', () => {
    expect(linkedSide('%', '50', doc, 'width')).toBe('50');
    expect(requestedImageSize('%', '50', '50', doc)).toEqual({ width: 800, height: 532 });
  });

  it('leaves the other field alone while one is cleared to retype it', () => {
    // It used to set the other side to 1 px as soon as the field was emptied.
    expect(linkedSide('px', '', doc, 'width')).toBeNull();
    expect(linkedSide('px', '0', doc, 'width')).toBeNull();
  });

  it('keeps a side as it is when its field is empty', () => {
    expect(requestedImageSize('px', '', '500', doc)).toEqual({ width: 1600, height: 500 });
    expect(requestedImageSize('%', '', '', doc)).toEqual({ width: 1600, height: 1064 });
  });
});
