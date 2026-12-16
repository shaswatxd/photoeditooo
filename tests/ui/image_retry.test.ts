import { describe, it, expect } from 'vitest';
import { previewCandidates, withRetryParam } from '../../src/utils/imageRetry';

describe('withRetryParam', () => {
  it('leaves the first attempt unchanged', () => {
    expect(withRetryParam('/stock/thumbs/a.jpg', 0)).toBe('/stock/thumbs/a.jpg');
  });

  it('adds a retry marker, keeping the query and hash', () => {
    expect(withRetryParam('/stock/thumbs/a.jpg', 2)).toBe('/stock/thumbs/a.jpg?_retry=2');
    expect(withRetryParam('https://x.test/p.jpg?w=500#top', 1)).toBe('https://x.test/p.jpg?w=500&_retry=1#top');
  });

  it('replaces an earlier marker instead of stacking them', () => {
    expect(withRetryParam('https://x.test/p.jpg?_retry=1', 3)).toBe('https://x.test/p.jpg?_retry=3');
    expect(withRetryParam('https://x.test/p.jpg?_retry=1&w=5', 2)).toBe('https://x.test/p.jpg?w=5&_retry=2');
  });

  it('never touches data or blob addresses', () => {
    expect(withRetryParam('data:image/png;base64,AAA', 4)).toBe('data:image/png;base64,AAA');
    expect(withRetryParam('blob:https://x.test/1', 4)).toBe('blob:https://x.test/1');
  });
});

describe('previewCandidates', () => {
  it('tries the preview, a fresh preview, then the light full photo', () => {
    const list = previewCandidates({
      thumbUrl: 'https://picsum.photos/id/1/480/340',
      fullUrl: 'https://picsum.photos/id/1/1920/1280',
    });
    expect(list).toEqual([
      'https://picsum.photos/id/1/480/340',
      'https://picsum.photos/id/1/480/340?_retry=1',
      'https://picsum.photos/id/1/1920/1280',
    ]);
  });

  it('skips heavy Wikimedia originals', () => {
    const list = previewCandidates({
      thumbUrl: 'https://upload.wikimedia.org/thumb/a.jpg/500px-a.jpg',
      fullUrl: 'https://upload.wikimedia.org/a.jpg',
    });
    expect(list).toHaveLength(2);
  });

  it('asks for fresh copies on every manual retry round', () => {
    const first = previewCandidates({ thumbUrl: '/t.jpg', fullUrl: '/f.jpg' }, 0);
    const second = previewCandidates({ thumbUrl: '/t.jpg', fullUrl: '/f.jpg' }, 1);
    for (const url of second) expect(first).not.toContain(url);
  });
});
