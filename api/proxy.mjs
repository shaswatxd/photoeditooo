/**
 * Same-origin image relay used by PhotoEditooo's "Open from URL" flow.
 *
 * Browsers refuse to read pixels from hosts without CORS headers. Instead of
 * sending that URL to a third-party proxy, the app asks this endpoint on its own
 * domain: the image never reaches anyone except the original host and us.
 *
 * Contract:
 *   GET /api/proxy?url=<encoded url>  ->  200 image bytes
 *                                       400 bad input
 *                                       403 blocked target (SSRF guard)
 *                                       404 image not found upstream
 *                                       413 too large
 *                                       415 not an image / page without a photo
 *                                       502/504 upstream failure
 *
 * "Any URL loads" is the goal, so the relay does what a browser does not:
 *   - trusts the bytes, not the Content-Type (many CDNs send octet-stream);
 *   - follows a page link to the photo it advertises (og:image, twitter:image…);
 *   - retries behind hotlink protection by varying Referer/User-Agent.
 */
import { normalizeTarget, resolveSafeHost } from './_lib/target.mjs';
import { isHtmlBody, sniffImageMime } from './_lib/sniff.mjs';
import { extractImageUrl } from './_lib/htmlImage.mjs';
import { isBotWallUrl } from './_lib/botwall.mjs';

const MAX_BYTES = 30 * 1024 * 1024;
const VERCEL_MAX_BYTES = Math.floor(4.3 * 1024 * 1024);
const MAX_PAGE_BYTES = 512 * 1024;
const SNIFF_BYTES = 4096;
const TIMEOUT_MS = 20000;

function getEffectiveMaxBytes() {
  return process.env.VERCEL === '1' ? VERCEL_MAX_BYTES : MAX_BYTES;
}
const MAX_REDIRECTS = 5;
const MAX_PAGE_HOPS = 2;

const DESKTOP_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';
const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36';

const BASE_HEADERS = {
  'User-Agent': DESKTOP_UA,
  // No AVIF on purpose: some Android WebViews and older Safari builds cannot
  // decode it, and "the photo opens" matters more than the smallest byte count.
  Accept: 'image/webp,image/png,image/jpeg,image/gif,image/*;q=0.9,*/*;q=0.5',
  'Accept-Language': 'en-US,en;q=0.9',
  'Cache-Control': 'no-cache',
};

/**
 * Maps CDN subdomains to the parent website Referer that their hotlink guard expects.
 */
function preferredRefererFor(url) {
  const host = url.hostname.toLowerCase();
  if (host === 'i.pinimg.com' || host.endsWith('.pinimg.com')) return 'https://www.pinterest.com/';
  if (host === 'cdn.pixabay.com' || host.endsWith('.pixabay.com')) return 'https://pixabay.com/';
  if (host === 'images.pexels.com') return 'https://www.pexels.com/';
  if (host === 'images.unsplash.com' || host === 'plus.unsplash.com') return 'https://unsplash.com/';
  if (host === 'i.imgur.com') return 'https://imgur.com/';
  if (host === 'pbs.twimg.com') return 'https://x.com/';
  if (host.includes('wixmp.com') || host.endsWith('.deviantart.net')) return 'https://www.deviantart.com/';
  if (host === 'upload.wikimedia.org') return 'https://commons.wikimedia.org/';
  return `${url.origin}/`;
}

/** Hotlink protection keys on Referer/User-Agent/Sec-Fetch; try realistic variants. */
const VARIANTS = [
  { name: 'plain', headers: () => ({ ...BASE_HEADERS }) },
  {
    name: 'parent-referer',
    headers: (url) => ({
      ...BASE_HEADERS,
      Referer: preferredRefererFor(url),
      'Sec-Fetch-Dest': 'image',
      'Sec-Fetch-Mode': 'no-cors',
      'Sec-Fetch-Site': 'cross-site',
    }),
  },
  { name: 'origin-referer', headers: (url) => ({ ...BASE_HEADERS, Referer: `${url.origin}/` }) },
  {
    name: 'mobile',
    headers: (url) => ({
      ...BASE_HEADERS,
      'User-Agent': MOBILE_UA,
      Referer: preferredRefererFor(url),
    }),
  },
];

const RETRY_STATUSES = new Set([401, 403, 406, 429, 451]);

/**
 * Shown when the host answers with a browser-only challenge. The user can still
 * get the photo: the page they already have open can hand them the direct link.
 */
const BOT_WALL_MESSAGE =
  'This host requires a real browser session (bot protection). Right-click the photo and choose "Copy image" (press Ctrl+V here), copy the direct image address, or use "Stock Photos".';

class RelayError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'RelayError';
    this.status = status;
  }
}

function sendError(res, status, message) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify({ error: message }));
}

async function readAtMost(reader, limit) {
  const chunks = [];
  let total = 0;
  while (total < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = Buffer.from(value);
    chunks.push(chunk);
    total += chunk.length;
  }
  return Buffer.concat(chunks);
}

async function fetchFollowingRedirects(startUrl, headersFor, signal) {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await fetch(current, {
      redirect: 'manual',
      signal,
      headers: headersFor(new URL(current)),
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) return { response, finalUrl: current };
      await response.body?.cancel().catch(() => {});

      let next;
      try {
        next = new URL(location, current);
      } catch {
        throw new RelayError(502, 'The image host sent an invalid redirect');
      }

      // Every hop is re-validated: a redirect must not reach a private address.
      const nextTarget = normalizeTarget(next.href);
      if (!nextTarget.ok) throw new RelayError(403, 'Redirected to a blocked host');

      // Photo sites sometimes answer a server with a proof-of-work challenge.
      // The browser passes it because it runs JavaScript; the relay cannot, so
      // say so instead of reporting the challenge page as a broken image.
      if (isBotWallUrl(nextTarget.url)) {
        throw new RelayError(403, BOT_WALL_MESSAGE);
      }
      try {
        await resolveSafeHost(nextTarget.hostname);
      } catch {
        throw new RelayError(403, 'Redirected to a blocked host');
      }

      current = nextTarget.url;
      continue;
    }

    return { response, finalUrl: current };
  }

  throw new RelayError(502, 'The image host redirected too many times');
}

async function fetchWithHotlinkFallbacks(url, signal) {
  let last = null;
  for (const variant of VARIANTS) {
    last = await fetchFollowingRedirects(url, variant.headers, signal);
    if (!RETRY_STATUSES.has(last.response.status)) return last;
    await last.response.body?.cancel().catch(() => {});
  }
  return last;
}
/**
 * Resolves any URL to image bytes: direct image, redirect chain, or the photo a
 * web page advertises. Returns a reader positioned after the sniffed header so
 * the caller streams the rest without buffering the whole file.
 */
async function fetchImage(url, signal, depth) {
  let { response, finalUrl } = await fetchWithHotlinkFallbacks(url, signal);

  // Pinterest /originals/ sometimes 404s on older pins; automatically retry /736x/
  if (
    response.status === 404 &&
    url.hostname.toLowerCase() === 'i.pinimg.com' &&
    url.pathname.startsWith('/originals/')
  ) {
    await response.body?.cancel().catch(() => {});
    const fallbackPinUrl = new URL(url.href);
    fallbackPinUrl.pathname = url.pathname.replace(/^\/originals\//, '/736x/');
    ({ response, finalUrl } = await fetchWithHotlinkFallbacks(fallbackPinUrl, signal));
  }

  if (response.status === 404) {
    throw new RelayError(404, 'That URL is not a reachable image (404)');
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 401 || response.status === 403 || response.status === 451) {
      throw new RelayError(403, 'The image host refuses automated requests (hotlink protection)');
    }
    throw new RelayError(502, `Image host responded with ${response.status}`);
  }

  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const declaredLength = Number(response.headers.get('content-length') || 0);
  const limitBytes = getEffectiveMaxBytes();
  if (declaredLength > limitBytes) {
    await response.body?.cancel().catch(() => {});
    const limitLabel = process.env.VERCEL === '1' ? '4.3 MB' : '30 MB';
    throw new RelayError(
      413,
      `Image is larger than the ${limitLabel} URL relay limit. Save it and use "Open from Computer", or copy-paste with Ctrl+V.`
    );
  }
  if (!response.body) {
    throw new RelayError(502, 'The host returned an empty response');
  }

  const reader = response.body.getReader();
  const head = await readAtMost(reader, SNIFF_BYTES);

  if (isHtmlBody(head, contentType)) {
    const rest = await readAtMost(reader, MAX_PAGE_BYTES - head.length);
    await reader.cancel().catch(() => {});

    if (depth >= MAX_PAGE_HOPS) {
      throw new RelayError(415, 'That page points to another page, not to an image');
    }

    const html = Buffer.concat([head, rest]).toString('utf8');
    const imageUrl = extractImageUrl(html, finalUrl);
    if (!imageUrl) {
      throw new RelayError(
        415,
        'That link is a web page without a preview image — open the image itself instead'
      );
    }

    const nextTarget = normalizeTarget(imageUrl);
    if (!nextTarget.ok) {
      throw new RelayError(415, nextTarget.reason);
    }
    try {
      await resolveSafeHost(nextTarget.hostname);
    } catch {
      throw new RelayError(415, 'That page points to a blocked host');
    }

    return fetchImage(nextTarget.url, signal, depth + 1);
  }

  const mime = sniffImageMime(head) || (/^image\//.test(contentType) ? contentType : null);
  if (!mime) {
    await reader.cancel().catch(() => {});
    throw new RelayError(415, 'That URL is not an image');
  }

  return { reader, head, mime, finalUrl };
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    sendError(res, 405, 'Method not allowed');
    return;
  }

  let requestUrl;
  try {
    requestUrl = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  } catch {
    sendError(res, 400, 'Malformed request');
    return;
  }

  const target = normalizeTarget(requestUrl.searchParams.get('url'));
  if (!target.ok) {
    sendError(res, 400, target.reason);
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    try {
      await resolveSafeHost(target.hostname);
    } catch {
      sendError(res, 403, 'Blocked host');
      return;
    }

    const image = await fetchImage(target.url, controller.signal, 0);

    res.statusCode = 200;
    res.setHeader('Content-Type', image.mime);
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    // The bytes are untrusted: keep them inert if ever opened directly.
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");

    if (req.method === 'HEAD') {
      await image.reader.cancel().catch(() => {});
      res.end();
      return;
    }

    if (image.head.length > 0) res.write(image.head);

    const limitBytes = getEffectiveMaxBytes();
    let received = image.head.length;
    for (;;) {
      const { done, value } = await image.reader.read();
      if (done) break;
      received += value.length;
      if (received > limitBytes) {
        res.destroy();
        return;
      }
      res.write(Buffer.from(value));
    }
    res.end();
  } catch (error) {
    if (res.headersSent) {
      res.destroy();
      return;
    }
    if (error instanceof RelayError) {
      sendError(res, error.status, error.message);
      return;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      sendError(res, 504, 'Image host timed out');
      return;
    }
    if (error instanceof Error && /Blocked/.test(error.message)) {
      sendError(res, 403, 'Blocked host');
      return;
    }
    sendError(res, 502, 'Could not fetch the image');
  } finally {
    clearTimeout(timer);
  }
}

export {
  fetchImage,
  RelayError,
  MAX_BYTES,
  TIMEOUT_MS,
  BOT_WALL_MESSAGE,
};

