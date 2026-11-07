/**
 * Lenient URL normalization for the "Open from URL" field.
 *
 * People paste all sorts of things: bare hosts, protocol-relative URLs, data
 * URIs, blob URLs from other tabs, and search-result pages that wrap the real
 * file in a query parameter. We keep what is loadable and reject the rest so the
 * loader never has to guess.
 */
export function normalizeUrlInput(raw: string): string | null {
  const value = (raw || '').trim();
  if (!value) return null;
  if (/^data:image\//i.test(value)) return value;
  if (/^blob:/i.test(value)) return value;
  if (/^https?:\/\//i.test(value)) return unwrapSearchResultUrl(value);
  if (value.startsWith('//')) return unwrapSearchResultUrl(`https:${value}`);
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#]|$)/i.test(value)) {
    return unwrapSearchResultUrl(`https://${value}`);
  }
  return null;
}

/**
 * Google Images and Bing Images detail pages keep the real file in a query
 * parameter. Pasting such a page should still open the picture, not the HTML.
 */
function unwrapSearchResultUrl(value: string): string {
  try {
    const url = new URL(value);
    if (!/(^|\.)(google\.[a-z.]+|bing\.com)$/i.test(url.hostname)) return value;
    for (const key of ['imgurl', 'mediaurl']) {
      const inner = url.searchParams.get(key);
      if (inner && /^https?:\/\//i.test(inner)) return inner;
    }
    return value;
  } catch {
    return value;
  }
}
