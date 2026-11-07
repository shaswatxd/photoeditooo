/**
 * Finds the "main photo" of an HTML page.
 *
 * People paste whatever they have: an article, a product page, a Pin, an image
 * search result. The relay turns that page into the picture it advertises, in
 * the order a preview card would use: Open Graph, Twitter card, the declared
 * image link, structured data, then the first real <img>.
 */

const NAMED_ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decodeEntities(value) {
  return value.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (match, code) => {
    if (code[0] === '#') {
      const isHex = code[1] === 'x' || code[1] === 'X';
      const digits = isHex ? code.slice(2) : code.slice(1);
      const num = Number.parseInt(digits, isHex ? 16 : 10);
      return Number.isFinite(num) ? String.fromCodePoint(num) : match;
    }
    return NAMED_ENTITIES[code.toLowerCase()] ?? match;
  });
}

function readAttribute(tag, name) {
  const pattern = new RegExp(`\\b${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i');
  const match = tag.match(pattern);
  if (!match) return null;
  return decodeEntities(match[1] ?? match[2] ?? match[3] ?? '').trim();
}

/**
 * Returns an absolute http(s) image URL advertised by the page, or null when
 * the page does not advertise one.
 */
export function extractImageUrl(html, pageUrl) {
  if (typeof html !== 'string' || html.length === 0) return null;

  let base = null;
  try {
    base = new URL(pageUrl);
  } catch {
    base = null;
  }

  const candidates = [];

  const add = (raw, weight) => {
    if (!raw) return;
    const value = raw.trim();
    if (!value || value.startsWith('data:') || value.startsWith('blob:')) return;
    let resolved;
    try {
      resolved = base ? new URL(value, base) : new URL(value);
    } catch {
      return;
    }
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') return;
    candidates.push({ url: resolved.href, weight });
  };

  for (const tag of html.match(/<meta\b[^>]*>/gi) || []) {
    const key = (readAttribute(tag, 'property') || readAttribute(tag, 'name') || '').toLowerCase();
    if (!key) continue;
    const content = readAttribute(tag, 'content');
    if (!content) continue;
    if (key === 'og:image:secure_url') add(content, 100);
    else if (key === 'og:image' || key === 'og:image:url') add(content, 90);
    else if (key === 'twitter:image' || key === 'twitter:image:src') add(content, 80);
    else if (key === 'thumbnailurl' || key === 'thumbnail') add(content, 60);
  }

  for (const tag of html.match(/<link\b[^>]*>/gi) || []) {
    const rel = (readAttribute(tag, 'rel') || '').toLowerCase();
    if (!rel) continue;
    if (rel === 'image_src') add(readAttribute(tag, 'href'), 70);
    else if (rel.split(/\s+/).includes('apple-touch-icon')) add(readAttribute(tag, 'href'), 25);
  }

  // Structured data: "image": "https://..." or "image": ["https://..."].
  const structured = html.match(/"image"\s*:\s*(?:"([^"]+)"|\[\s*"([^"]+)")/i);
  if (structured) add(structured[1] || structured[2], 65);

  // A plain <img> is the last resort, but still better than failing outright.
  for (const tag of html.match(/<img\b[^>]*>/gi) || []) {
    const src =
      readAttribute(tag, 'src') || readAttribute(tag, 'data-src') || readAttribute(tag, 'data-original');
    if (!src) continue;
    if (/(sprite|pixel|tracker|spacer|blank\.|1x1)/i.test(src)) continue;
    add(src, 40);
    break;
  }

  candidates.sort((a, b) => b.weight - a.weight);
  return candidates.length > 0 ? candidates[0].url : null;
}
