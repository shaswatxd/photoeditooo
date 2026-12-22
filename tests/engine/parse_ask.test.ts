import { describe, expect, it } from 'vitest';
import { parseAsk, splitSteps } from '../../src/core/ask/parseAsk';

const ctx = { width: 2000, height: 1000 };
const kinds = (t: string) => parseAsk(t, ctx).map((a) => a.label);

describe('parseAsk', () => {
  it.each([
    ['make it brighter', 'Brighter'],
    ['a little brighter please', 'Brighter a little'],
    ['make it much darker', 'Darker a lot'],
    ['warmer', 'Warmer'],
    ['more vivid', 'More colorful'],
    ['remove the background', 'Remove background'],
    ['blur the background a lot', 'Blur the background a lot'],
    ['select the sky', 'Select sky'],
    ['select all the people', 'Select people'],
    ['select the subject', 'Select subject'],
    ['make it black and white', 'Black and white'],
    ['sepia', 'Sepia'],
    ['resize to 1080x1350', 'Resize to 1080 × 1350 px'],
    ['resize 1920 by 1080', 'Resize to 1920 × 1080 px'],
    ['crop to square', 'Crop to a square (1:1)'],
    ['crop 16:9', 'Crop to 16:9'],
    ['rotate left', 'Rotate 90° counterclockwise'],
    ['rotate 90', 'Rotate 90° clockwise'],
    ['turn it upside down', 'Rotate 180°'],
    ['mirror it', 'Flip horizontal (mirror)'],
    ['flip vertically', 'Flip vertical'],
    ['upscale 4x', 'Upscale with AI (Smart upscale)'],
    ['smooth the skin', 'Portrait retouch'],
    ['remove that person', 'Remove object tool (circle what to remove)'],
    ['enhance', 'Auto enhance'],
    ['sharpen it', 'Sharpen'],
    ['undo', 'Undo'],
    ['make it vintage', 'Looks (vintage, film, moody…)'],
    ['resize for instagram story', 'Resize for social media'],
    ['save as png', 'Export…'],
  ])('"%s" → %s', (text, label) => {
    expect(kinds(text)[0]).toBe(label);
  });

  it('reads several steps in one sentence, in order', () => {
    expect(kinds('remove the background and crop to square, then make it brighter')).toEqual([
      'Remove background',
      'Crop to a square (1:1)',
      'Brighter',
    ]);
  });

  it('combines light and colour in one step', () => {
    const [a] = parseAsk('brighter warmer more contrast', ctx);
    expect(a).toMatchObject({ kind: 'adjust', opts: { brightness: 30, temperature: 30, contrast: 30 } });
  });

  it('uses the document size for percent and one-side sizes', () => {
    expect(parseAsk('resize to 50%', ctx)[0]).toMatchObject({ kind: 'resize', width: 1000, height: 500 });
    expect(parseAsk('make it 1000 wide', ctx)[0]).toMatchObject({ kind: 'resize', width: 1000, height: 500 });
    expect(parseAsk('half size', ctx)[0]).toMatchObject({ kind: 'resize', width: 1000, height: 500 });
  });

  it('takes an exact percent as the amount', () => {
    expect(parseAsk('brighten by 20%', ctx)[0]).toMatchObject({ kind: 'adjust', opts: { brightness: 20 } });
  });

  it('keeps quoted text whole, even with "and" inside', () => {
    expect(parseAsk('add text "Salt and Pepper"', ctx)[0]).toMatchObject({ kind: 'text', text: 'Salt and Pepper' });
    expect(splitSteps('black and white and sharpen')).toEqual(['black-white', 'sharpen']);
  });

  it('understands nothing in gibberish or a bare tool name', () => {
    expect(parseAsk('qwerty zxcv', ctx)).toEqual([]);
    expect(parseAsk('ab', ctx)).toEqual([]);
  });
});
