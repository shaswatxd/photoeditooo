/**
 * Same-origin image relay used by PhotoEditooo's "Open from URL" flow.
 *
 * Browsers refuse to read pixels from hosts without CORS headers. Instead of
 * sending that URL to a third-party proxy, the app asks this endpoint on its own
 * domain.
 *
 * Contract:
 *   GET /api/proxy?url=<encoded url>  ->  200 image bytes
 *                                       400 bad input
 *                                       403 blocked origin, SSRF guard, or upstream refusal
 *                                       404 image not found upstream
 *                                       413 too large
 *                                       415 not an image / page without a photo
 *                                       429 rate limited
 *                                       502/504 upstream failure
 */
import { normalizeTarget, resolveSafeHost } from './_lib/target.mjs';
import { isHtmlBody, sniffImageMime } from './_lib/sniff.mjs';
import { extractImageUrl } from './_lib/htmlImage.mjs';
import { isBotWallUrl } from './_lib/botwall.mjs';
import { isAllowedRelayRequest } from './_lib/originGuard.mjs';
import { pinnedFetch } from './_lib/pinnedFetch.mjs';
import {
  createDefaultRateLimiter,
  createMemoryTokenBucket,
  createUpstashRateLimiter,
  getClientIp,
} from './_lib/rateLimit.mjs';

const MAX_BYTES = 30 * 1024 * 1024;
const VERCEL_MAX_BYTES = Math.floor(4.3 * 1024 * 1024);
const MAX_PAGE_BYTES = 512 * 1024;
const SNIFF_BYTES = 4096;
const TIMEOUT_MS = 20000;
const MAX_REDIRECTS = 5;
const MAX_PAGE_HOPS = 2;

const USER_AGENT = 'PhotoEditooo-ImageRelay/2.1 (+https://photoeditooo.vercel.app)';

const REQUEST_HEADERS = {
  'User-Agent': USER_AGENT,
  // No AVIF on purpose: some Android WebViews and older Safari builds cannot decode it.
  Accept: 'image/webp,image/png,image/jpeg,image/gif,image/*;q=0.9,*/*;q=0.5',
  'Accept-Language': 'en-US,en;q=0.9',
  'Cache-Control': 'no-cache',
};

const BOT_WALL_MESSAGE =
  'This host requires a browser session (bot protection). Right-click the photo, choose "Copy image", and paste it with Ctrl+V, or save it and use "Open from computer".';

let activeRateLimiter = createDefaultRateLimiter();

function setRateLimiter(limiter) {
  activeRateLimiter = limiter;
}

// Upstream requests connect only to addresses vetted by the SSRF guard (see
// _lib/pinnedFetch.mjs). Tests swap this out to simulate upstream hosts.
let upstreamFetch = pinnedFetch;

function setUpstreamFetch(fetchImpl) {
  upstreamFetch = fetchImpl ?? pinnedFetch;
}

function getEffectiveMaxBytes() {
  return process.env.VERCEL === '1' ? VERCEL_MAX_BYTES : MAX_BYTES;
}

function getEffectiveLimitLabel() {
  return process.env.VERCEL === '1' ? '4.3 MB' : '30 MB';
}

class RelayError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'RelayError';
    this.status = status;
  }
}

function sendError(res, status, message, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(JSON.stringify({ error: message }));
}

async function readAtMost(reader, limit, truncate = false) {
  const chunks = [];
  let total = 0;
  while (total < limit) {
    const { done, value } = await reader.read();
    if (done) break;
    const raw = Buffer.from(value);
    const remaining = limit - total;
    const chunk = truncate && raw.length > remaining ? raw.subarray(0, remaining) : raw;
    chunks.push(chunk);
    total += chunk.length;
  }
  return Buffer.concat(chunks);
}

async function fetchFollowingRedirects(startUrl, signal) {
  let current = startUrl;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const response = await upstreamFetch(current, {
      redirect: 'manual',
      signal,
      headers: REQUEST_HEADERS,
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

      // Re-validate every redirect hop against the SSRF guard.
      const nextTarget = normalizeTarget(next.href);
      if (!nextTarget.ok) throw new RelayError(403, 'Redirected to a blocked host');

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

/**
 * Resolves a URL to image bytes: direct image, redirect chain, or the preview image
 * advertised by a web page. Returns a reader positioned after the sniffed header.
 */
async function fetchImage(url, signal, depth) {
  let { response, finalUrl } = await fetchFollowingRedirects(url, signal);

  // Pinterest /originals/ sometimes 404s on older pins; retry /736x/.
  if (
    response.status === 404 &&
    url.hostname.toLowerCase() === 'i.pinimg.com' &&
    url.pathname.startsWith('/originals/')
  ) {
    await response.body?.cancel().catch(() => {});
    const fallbackPinUrl = new URL(url.href);
    fallbackPinUrl.pathname = url.pathname.replace(/^\/originals\//, '/736x/');
    ({ response, finalUrl } = await fetchFollowingRedirects(fallbackPinUrl, signal));
  }

  if (response.status === 404) {
    throw new RelayError(404, 'Image not found at that URL (HTTP 404). Check the address and try again.');
  }
  if (!response.ok) {
    await response.body?.cancel().catch(() => {});
    if (response.status === 401 || response.status === 403 || response.status === 451) {
      throw new RelayError(
        403,
        `The image host refused automated access (HTTP ${response.status}). Save the image to your device and use "Open from computer", or copy and paste it with Ctrl+V.`
      );
    }
    throw new RelayError(502, `Image host responded with HTTP ${response.status}.`);
  }

  const contentType = (response.headers.get('content-type') || '').split(';')[0].trim().toLowerCase();
  const declaredLength = Number(response.headers.get('content-length') || 0);
  const limitBytes = getEffectiveMaxBytes();
  if (declaredLength > limitBytes) {
    await response.body?.cancel().catch(() => {});
    throw new RelayError(
      413,
      `Image exceeds the ${getEffectiveLimitLabel()} URL relay limit. Save it to your device and use "Open from computer", or paste it with Ctrl+V.`
    );
  }
  if (!response.body) {
    throw new RelayError(502, 'The image host returned an empty response.');
  }

  const reader = response.body.getReader();
  const head = await readAtMost(reader, SNIFF_BYTES);

  if (isHtmlBody(head, contentType)) {
    const rest = await readAtMost(reader, MAX_PAGE_BYTES - head.length, true);
    await reader.cancel().catch(() => {});

    if (depth >= MAX_PAGE_HOPS) {
      throw new RelayError(415, 'That page links to another web page rather than an image file.');
    }

    const html = Buffer.concat([head, rest]).toString('utf8');
    const imageUrl = extractImageUrl(html, finalUrl);
    if (!imageUrl) {
      throw new RelayError(
        415,
        'That link is a web page without a preview image. Copy the direct image address instead.'
      );
    }

    const nextTarget = normalizeTarget(imageUrl);
    if (!nextTarget.ok) {
      throw new RelayError(415, nextTarget.reason);
    }
    try {
      await resolveSafeHost(nextTarget.hostname);
    } catch {
      throw new RelayError(415, 'That page points to a blocked host.');
    }

    return fetchImage(nextTarget.url, signal, depth + 1);
  }

  const mime = sniffImageMime(head) || (/^image\//.test(contentType) ? contentType : null);
  if (!mime) {
    await reader.cancel().catch(() => {});
    throw new RelayError(415, 'That URL does not point to a supported image file.');
  }

  return { reader, head, mime, finalUrl };
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    sendError(res, 405, 'Method not allowed');
    return;
  }

  const originCheck = isAllowedRelayRequest(req);
  if (!originCheck.ok) {
    sendError(res, 403, originCheck.reason);
    return;
  }

  const clientIp = getClientIp(req);
  const rate = await activeRateLimiter.consume(clientIp);
  if (!rate.allowed) {
    sendError(
      res,
      429,
      'Too many image relay requests. Wait a moment and try again.',
      { 'Retry-After': String(rate.retryAfterSeconds) }
    );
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
      sendError(res, 504, 'Image host timed out.');
      return;
    }
    if (error instanceof Error && /Blocked/.test(error.message)) {
      sendError(res, 403, 'Blocked host');
      return;
    }
    sendError(res, 502, 'Could not fetch the image.');
  } finally {
    clearTimeout(timer);
  }
}

export {
  fetchImage,
  RelayError,
  MAX_BYTES,
  VERCEL_MAX_BYTES,
  TIMEOUT_MS,
  BOT_WALL_MESSAGE,
  USER_AGENT,
  setRateLimiter,
  setUpstreamFetch,
  createMemoryTokenBucket,
  createUpstashRateLimiter,
  createDefaultRateLimiter,
  isAllowedRelayRequest,
};
