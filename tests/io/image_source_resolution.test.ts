import { describe, it, expect } from 'vitest';
import { isHtmlBody, sniffImageMime } from '../../api/_lib/sniff.mjs';
import { extractImageUrl } from '../../api/_lib/htmlImage.mjs';
import { normalizeUrlInput } from '../../src/core/io/urlInput';

const bytes = (values: number[]) => new Uint8Array(values);
const encoded = (value: string) => new TextEncoder().encode(value);

describe('image relay byte sniffing', () => {
  it('recognises real image bytes regardless of the declared content type', () => {
    expect(sniffImageMime(bytes([0xff, 0xd8, 0xff, 0xe0]))).toBe('image/jpeg');
    expect(sniffImageMime(bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe('image/png');
    expect(sniffImageMime(encoded('GIF89a'))).toBe('image/gif');
    expect(sniffImageMime(encoded('RIFF0000WEBP'))).toBe('image/webp');
    expect(sniffImageMime(bytes([0x42, 0x4d, 0x00, 0x00]))).toBe('image/bmp');
  });

  it('recognises ISO-BMFF still formats', () => {
    expect(sniffImageMime(encoded('0000ftypavif'))).toBe('image/avif');
    expect(sniffImageMime(encoded('0000ftypheic'))).toBe('image/heic');
  });

  it('recognises SVG text', () => {
    expect(sniffImageMime(encoded('<svg xmlns="http://www.w3.org/2000/svg"></svg>'))).toBe(
      'image/svg+xml'
    );
  });

  it('does not claim HTML or junk is an image', () => {
    expect(sniffImageMime(encoded('<!DOCTYPE html><html><body>x</body></html>'))).toBeNull();
    expect(sniffImageMime(bytes([0x00, 0x01, 0x02, 0x03]))).toBeNull();
    expect(sniffImageMime(bytes([]))).toBeNull();
  });

  it('detects HTML from the header or from the bytes', () => {
    expect(isHtmlBody(bytes([]), 'text/html; charset=utf-8')).toBe(true);
    expect(isHtmlBody(encoded('<!doctype html><html>'), null)).toBe(true);
    expect(isHtmlBody(bytes([0xff, 0xd8, 0xff]), 'application/octet-stream')).toBe(false);
  });
});

describe('page to image resolution', () => {
  const page = 'https://example.com/articles/one';

  it('prefers Open Graph, then Twitter, then the rest', () => {
    const html = `
      <html><head>
        <meta name="twitter:image" content="https://cdn.example.com/twitter.jpg">
        <meta property="og:image" content="https://cdn.example.com/og.jpg">
        <link rel="image_src" href="https://cdn.example.com/link.jpg">
      </head></html>`;
    expect(extractImageUrl(html, page)).toBe('https://cdn.example.com/og.jpg');
  });

  it('resolves relative URLs and decodes entities', () => {
    const html = `<meta property="og:image" content="/media/photo.jpg?w=1200&amp;h=800">`;
    expect(extractImageUrl(html, page)).toBe('https://example.com/media/photo.jpg?w=1200&h=800');
  });

  it('falls back to declared image links, structured data and <img>', () => {
    expect(extractImageUrl('<link rel="image_src" href="https://cdn.example.com/a.jpg">', page)).toBe(
      'https://cdn.example.com/a.jpg'
    );
    expect(
      extractImageUrl('<script type="application/ld+json">{"image":["https://cdn.example.com/ld.jpg"]}</script>', page)
    ).toBe('https://cdn.example.com/ld.jpg');
    expect(extractImageUrl('<img src="/img/hero.jpg" alt="hero">', page)).toBe(
      'https://example.com/img/hero.jpg'
    );
  });

  it('skips tracking pixels and data URIs', () => {
    const html = `
      <img src="https://cdn.example.com/pixel/1x1.gif">
      <img data-src="https://cdn.example.com/real.jpg">
      <meta property="og:image" content="data:image/png;base64,AAAA">`;
    expect(extractImageUrl(html, page)).toBe('https://cdn.example.com/real.jpg');
  });

  it('returns null when the page has no picture at all', () => {
    expect(extractImageUrl('<html><body><p>No media here</p></body></html>', page)).toBeNull();
    expect(extractImageUrl('', page)).toBeNull();
  });
});

describe('search-result URL unwrapping', () => {
  it('opens the real file behind a Google Images result', () => {
    const wrapped =
      'https://www.google.com/imgres?imgurl=https%3A%2F%2Fcdn.example.com%2Fcat.jpg&tbnid=abc';
    expect(normalizeUrlInput(wrapped)).toBe('https://cdn.example.com/cat.jpg');
  });

  it('opens the real file behind a Bing Images result', () => {
    const wrapped =
      'https://www.bing.com/images/search?mediaurl=https%3A%2F%2Fcdn.example.com%2Fdog.png&view=detail';
    expect(normalizeUrlInput(wrapped)).toBe('https://cdn.example.com/dog.png');
  });

  it('leaves ordinary image URLs alone', () => {
    expect(normalizeUrlInput('https://cdn.example.com/a.jpg?w=1')).toBe(
      'https://cdn.example.com/a.jpg?w=1'
    );
    expect(normalizeUrlInput('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
  });
});
