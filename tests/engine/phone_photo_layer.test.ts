import { describe, expect, it } from 'vitest';
import { pickPhotoLayer } from '../../src/components/phone/photoLayer';

const layer = (id: string, over = {}) =>
  ({ id, type: 'raster', locked: false, lockPixels: false, visible: true, width: 100, height: 100, ...over }) as Parameters<
    typeof pickPhotoLayer
  >[0][number];

describe('pickPhotoLayer', () => {
  it('keeps the chosen layer when it holds pixels', () => {
    expect(pickPhotoLayer([layer('photo'), layer('sticker', { width: 10 })], 'sticker')?.id).toBe('sticker');
  });

  it('picks the largest visible photo, the lowest on a tie, when text is chosen', () => {
    const layers = [layer('small', { width: 10 }), layer('photo'), layer('glow'), layer('text', { type: 'text', width: 500 })];
    expect(pickPhotoLayer(layers, 'text')?.id).toBe('photo');
  });

  it('never picks a hidden or locked photo', () => {
    const layers = [layer('hidden', { visible: false }), layer('locked', { locked: true }), layer('text', { type: 'text' })];
    expect(pickPhotoLayer(layers, 'text')).toBeNull();
  });
});
