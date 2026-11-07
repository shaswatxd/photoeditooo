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
 *                                       413 too large
 *                                       415 not an image
 *                                       502 upstream failure
 */
import { normalizeTarget, resolveSafeHost } from './_lib/target.mjs';

const MAX_BYTES = 30 * 1024 * 1024;
const TIMEOUT_MS = 15000;
const MAX_REDIRECTS = 3;

const UPSTREAM_HEADERS = {
  // Some CDNs refuse requests without a browser-ish UA / Accept header.
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36',
  Accept: 'image/png,image/jpeg,image/webp,image/gif,image/*;q=0.8,*/*;q=0.5',
  'Accept-Language': 'en-US,en;q=0.9',
  'Cache-Control': 'no-cache',
};

function sendError(res, status, message) {
  const body = JSON.stringify({ error: message });
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(body);
}

function isImageType(type) {
  if (/^image\//i.test(type)) return true;
  // Some hosts serve images as generic binaries.
  return /^application\/octet-stream/i.test(type) && type.length > 0;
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
    // Validate the first hop.
    await resolveSafeHost(target.hostname);

    let current = target.url;
    let upstream;

    // Follow redirects manually so every hop is re-validated (no DNS rebinding
    // straight into a private network through a redirect).
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      upstream = await fetch(current, {
        redirect: 'manual',
        signal: controller.signal,
        headers: UPSTREAM_HEADERS,
      });

      if (upstream.status >= 300 && upstream.status < 400) {
        const location = upstream.headers.get('location');
        if (!location) break;
        const next = new URL(location, current);
        const nextTarget = normalizeTarget(next.href);
        if (!nextTarget.ok) {
          sendError(res, 403, 'Redirected to a blocked host');
          return;
        }
        await resolveSafeHost(nextTarget.hostname);
        current = nextTarget.url;
        continue;
      }
      break;
    }

    if (!upstream) {
      sendError(res, 502, 'Could not reach the image host');
      return;
    }

    if (upstream.status === 404) {
      sendError(res, 404, 'Image not found (404)');
      return;
    }
    if (!upstream.ok) {
      sendError(res, 502, `Image host responded with ${upstream.status}`);
      return;
    }

    const contentType = upstream.headers.get('content-type') || '';
    if (/^text\/html/i.test(contentType)) {
      sendError(res, 415, 'That link is a web page, not an image — copy the direct image address.');
      return;
    }
    if (!isImageType(contentType) && contentType) {
      sendError(res, 415, 'That URL is not an image');
      return;
    }

    const declaredLength = Number(upstream.headers.get('content-length') || 0);
    if (declaredLength > MAX_BYTES) {
      sendError(res, 413, 'Image is larger than the 30 MB limit');
      return;
    }

    res.statusCode = 200;
    res.setHeader('Content-Type', contentType || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Disposition', 'inline');
    // The bytes are untrusted: keep them inert if ever opened directly.
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");

    if (req.method === 'HEAD' || !upstream.body) {
      res.end();
      return;
    }

    let received = 0;
    for await (const chunk of upstream.body) {
      received += chunk.length;
      if (received > MAX_BYTES) {
        res.destroy();
        return;
      }
      res.write(chunk);
    }
    res.end();
  } catch (error) {
    if (res.headersSent) {
      res.destroy();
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
