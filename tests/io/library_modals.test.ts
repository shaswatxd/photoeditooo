import { describe, it, expect } from 'vitest';
import { fitWithin } from '../../src/core/io/placeLayer';
import { applySvgTint, contrastColor, isDarkArtwork, ensureSvgNamespace, MONO_PREVIEW_COLOR } from '../../src/core/io/svgPrepare';
import { parseWikimediaPages } from '../../src/core/io/stockSearch';
import { layerNameFromUrl } from '../../src/core/io/urlInput';

describe('library modal fixes', () => {
  it('fits an oversized image inside the canvas and centres it', () => {
    expect(fitWithin(1920, 1280, 1080, 1080)).toEqual({ width: 1080, height: 720, x: 0, y: 180 });
  });

  it('centres a small image without upscaling it', () => {
    expect(fitWithin(100, 50, 500, 500)).toEqual({ width: 100, height: 50, x: 200, y: 225 });
  });

  it('adds a missing SVG namespace exactly once', () => {
    const fixed = ensureSvgNamespace('<svg viewBox="0 0 1 1"></svg>');
    expect(fixed).toContain('xmlns="http://www.w3.org/2000/svg"');
    expect(ensureSvgNamespace(fixed)).toBe(fixed);
  });

  it('tints fill-only art by its first colour and keeps the others', () => {
    const svg = '<svg><path fill="#ff0000"/><text fill="#ffffff">A</text></svg>';
    const out = applySvgTint(svg, true, '#00ff00');
    expect(out).toContain('<path fill="#00ff00"/>');
    expect(out).toContain('<text fill="#ffffff">');
  });

  it('tints single-colour icons completely', () => {
    const svg = `<svg><path fill="${MONO_PREVIEW_COLOR}"/></svg>`;
    expect(applySvgTint(svg, true, '#123456')).toContain('fill="#123456"');
  });

  it('picks an icon colour that contrasts with the canvas', () => {
    expect(contrastColor(new Uint8ClampedArray([255, 255, 255, 255]))).toBe('#1f2937');
    expect(contrastColor(new Uint8ClampedArray([0, 0, 0, 255]))).toBe('#f8fafc');
    expect(contrastColor(new Uint8ClampedArray([0, 0, 0, 0]))).toBe('#1f2937');
  });

  it('flags only all-dark artwork for a light thumbnail', () => {
    expect(isDarkArtwork('<svg><path fill="#3f3f3f" stroke="#000"/></svg>')).toBe(true);
    expect(isDarkArtwork('<svg><path d="M0 0"/></svg>')).toBe(true);
    expect(isDarkArtwork('<svg><path fill="#000"/><path fill="#ffcc00"/></svg>')).toBe(false);
    expect(isDarkArtwork('<svg><path fill="url(#g)"/></svg>')).toBe(false);
  });

  it('tints every part of all-dark artwork, including implicit black', () => {
    const out = applySvgTint('<svg><path fill="#3f3f3f" stroke="#000"/><path d="M0 0"/></svg>', true, '#ff00ff');
    expect(out).toBe('<svg fill="#ff00ff"><path fill="#ff00ff" stroke="#ff00ff"/><path d="M0 0"/></svg>');
  });

  it('reads the real author and licence from Wikimedia metadata', () => {
    const [photo] = parseWikimediaPages({
      '1': {
        pageid: 1,
        title: 'File:Hill.jpg',
        imageinfo: [
          {
            url: 'https://upload.wikimedia.org/hill.jpg',
            mime: 'image/jpeg',
            extmetadata: { Artist: { value: '<a href="#">Jane Roe</a>' }, LicenseShortName: { value: 'CC BY-SA 4.0' } },
          },
        ],
      },
    });
    expect(photo.author).toBe('Jane Roe');
    expect(photo.license).toBe('CC BY-SA 4.0');
  });

  it('names a layer after the file in the URL', () => {
    expect(layerNameFromUrl('https://example.com/a/My%20Cat.jpg?w=1')).toBe('My Cat');
    expect(layerNameFromUrl('data:image/png;base64,AAAA')).toBe('Image from URL');
  });

  it('skips sizes, ids and generic parts when naming a URL layer', () => {
    expect(layerNameFromUrl('https://picsum.photos/id/1015/800/600')).toBe('Image from picsum.photos');
    expect(layerNameFromUrl('https://www.example.com/sunset-beach/1920x1080/download')).toBe('sunset-beach');
    expect(
      layerNameFromUrl('https://images.unsplash.com/photo-1501785888041-af3ef285b470?w=1200')
    ).toBe('Image from images.unsplash.com');
    expect(layerNameFromUrl('https://cdn.example.org/u/IMG_2041.JPG')).toBe('Image from cdn.example.org');
    expect(layerNameFromUrl('https://example.com/%E0%A4%A')).toBe('Image from example.com');
  });
});
