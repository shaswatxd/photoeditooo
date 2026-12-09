import { describe, it, expect } from 'vitest';
import { sanitizeSvg } from '../../src/utils/sanitizeSvg';

describe('sanitizeSvg', () => {
  it('preserves valid SVG geometry and internal fragment references', () => {
    const input =
      '<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">' +
      '<defs><linearGradient id="g1"><stop offset="0%" stop-color="#ff0000"/></linearGradient></defs>' +
      '<rect x="10" y="10" width="80" height="80" fill="url(#g1)"/>' +
      '<use href="#g1"/>' +
      '</svg>';
    const out = sanitizeSvg(input);
    expect(out).toContain('<rect');
    expect(out).toContain('fill="url(#g1)"');
    expect(out).toContain('href="#g1"');
  });

  it('strips script tags and their contents', () => {
    const input =
      '<svg viewBox="0 0 10 10"><script>alert("xss")</script><circle cx="5" cy="5" r="4"/></svg>';
    const out = sanitizeSvg(input);
    expect(out).not.toMatch(/<script/i);
    expect(out).not.toContain('alert');
    expect(out).toContain('<circle');
  });

  it('strips inline event handlers like onload and onclick', () => {
    const input =
      '<svg onload="alert(1)" viewBox="0 0 10 10"><rect onclick="evil()" onmouseover=\'x()\' width="10" height="10"/></svg>';
    const out = sanitizeSvg(input);
    expect(out).not.toMatch(/\bonload\b/i);
    expect(out).not.toMatch(/\bonclick\b/i);
    expect(out).not.toMatch(/\bonmouseover\b/i);
    expect(out).toContain('<rect');
  });

  it('strips foreignObject and embedded HTML', () => {
    const input =
      '<svg viewBox="0 0 100 100"><foreignObject width="100" height="100"><body xmlns="http://www.w3.org/1999/xhtml"><iframe src="https://evil.example"></iframe></body></foreignObject><path d="M0 0h10v10z"/></svg>';
    const out = sanitizeSvg(input);
    expect(out).not.toMatch(/foreignObject/i);
    expect(out).not.toMatch(/iframe/i);
    expect(out).toContain('<path');
  });

  it('strips external href, xlink:href, and javascript: URIs', () => {
    const input =
      '<svg viewBox="0 0 100 100">' +
      '<image href="https://evil.example/tracker.png" width="10" height="10"/>' +
      '<use xlink:href="https://evil.example/sprite.svg#icon"/>' +
      '<a href="javascript:alert(1)"><rect width="10" height="10"/></a>' +
      '</svg>';
    const out = sanitizeSvg(input);
    expect(out).not.toContain('evil.example');
    expect(out).not.toMatch(/javascript:/i);
  });

  it('returns empty string for empty or non-string input', () => {
    expect(sanitizeSvg('')).toBe('');
    expect(sanitizeSvg('   ')).toBe('');
  });
});
