import { describe, it, expect } from 'vitest';
import { normalizeUrlInput } from '../../src/core/io/urlInput';

describe('URL input normalization', () => {
  it('keeps fully qualified https URLs untouched', () => {
    expect(normalizeUrlInput('https://images.pexels.com/a.jpg')).toBe('https://images.pexels.com/a.jpg');
  });

  it('trims surrounding whitespace', () => {
    expect(normalizeUrlInput('  https://a.com/b.png  ')).toBe('https://a.com/b.png');
  });

  it('adds https to a bare host', () => {
    expect(normalizeUrlInput('example.com/cat.jpg')).toBe('https://example.com/cat.jpg');
    expect(normalizeUrlInput('i.imgur.com/abc.png')).toBe('https://i.imgur.com/abc.png');
  });

  it('promotes protocol-relative URLs', () => {
    expect(normalizeUrlInput('//cdn.example.com/a.png')).toBe('https://cdn.example.com/a.png');
  });

  it('keeps data and blob URLs', () => {
    expect(normalizeUrlInput('data:image/png;base64,AAAA')).toBe('data:image/png;base64,AAAA');
    expect(normalizeUrlInput('blob:https://app.local/123')).toBe('blob:https://app.local/123');
  });

  it('rejects unsupported or ambiguous input', () => {
    expect(normalizeUrlInput('')).toBeNull();
    expect(normalizeUrlInput('   ')).toBeNull();
    expect(normalizeUrlInput('javascript:alert(1)')).toBeNull();
    expect(normalizeUrlInput('ftp://example.com/a.png')).toBeNull();
    expect(normalizeUrlInput('not a url')).toBeNull();
    expect(normalizeUrlInput('data:text/html;base64,AAAA')).toBeNull();
  });
});
