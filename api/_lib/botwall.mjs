/**
 * Bot-wall detection for the image relay.
 *
 * Some photo sites answer automated requests with a proof-of-work / captcha
 * interstitial instead of the page (Anubis, Cloudflare's challenge). Following
 * that redirect wastes a request and produces a useless HTML page, so the relay
 * recognises it and reports something the user can act on.
 */

/** Hosts that only ever serve a challenge, never the asset. */
const BOT_WALL_HOSTS = new Set(['within.website', 'challenges.cloudflare.com']);

/** Hosts whose path-based challenge endpoints are unambiguous. */
const BOT_WALL_PATHS = [/^\/\.within\.website\b/i];

/** True when a URL is a challenge interstitial rather than content. */
export function isBotWallUrl(value) {
  let url;
  try {
    url = value instanceof URL ? value : new URL(String(value));
  } catch {
    return false;
  }

  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (BOT_WALL_HOSTS.has(host)) return true;
  return BOT_WALL_PATHS.some((pattern) => pattern.test(url.pathname));
}

/** True when a response body is the text-only challenge stub. */
export function isBotWallBody(head) {
  if (!head || head.length === 0) return false;
  const text = Buffer.isBuffer(head) ? head.toString('utf8') : Buffer.from(head).toString('utf8');
  const trimmed = text.trim().slice(0, 64);
  return /^authorization required$/i.test(trimmed);
}
