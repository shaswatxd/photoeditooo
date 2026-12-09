/**
 * Same-origin guard for /api/proxy.
 *
 * Ensures only this deployment (or local development) can invoke the relay,
 * preventing third-party websites or scripts from abusing it as an open proxy.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

function parseHost(hostHeader) {
  if (typeof hostHeader !== 'string' || !hostHeader.trim()) return '';
  return hostHeader.split(',')[0].trim().toLowerCase();
}

function isLocalHost(hostWithPort) {
  const hostOnly = hostWithPort.startsWith('[')
    ? hostWithPort.slice(0, hostWithPort.indexOf(']') + 1)
    : hostWithPort.split(':')[0];
  return LOCAL_HOSTS.has(hostOnly);
}

function originMatchesHost(originHeader, requestHost) {
  try {
    const parsed = new URL(originHeader);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
    const originHost = parsed.host.toLowerCase();
    if (requestHost && originHost === requestHost) return true;
    if (isLocalHost(originHost) && isLocalHost(requestHost)) return true;

    const extraAllowed = (process.env.ALLOWED_ORIGINS || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    if (extraAllowed.includes(parsed.origin.toLowerCase())) return true;
    return false;
  } catch {
    return false;
  }
}

export function isAllowedRelayRequest(req) {
  const headers = req.headers || {};
  const requestHost = parseHost(headers['x-forwarded-host'] || headers.host || '');
  const fetchSite = typeof headers['sec-fetch-site'] === 'string'
    ? headers['sec-fetch-site'].trim().toLowerCase()
    : '';
  const origin = typeof headers.origin === 'string' ? headers.origin.trim() : '';
  const referer = typeof headers.referer === 'string' ? headers.referer.trim() : '';

  // Reject explicit cross-origin browser fetches immediately.
  if (fetchSite && fetchSite !== 'same-origin') {
    if (!(fetchSite === 'none' && isLocalHost(requestHost))) {
      return { ok: false, reason: 'Cross-origin requests are not allowed' };
    }
  }

  // If Origin is present, it must match this deployment (or local dev).
  if (origin) {
    if (!originMatchesHost(origin, requestHost)) {
      return { ok: false, reason: 'Origin is not allowed' };
    }
    return { ok: true };
  }

  // Browser same-origin GET requests often omit Origin but include Sec-Fetch-Site: same-origin.
  if (fetchSite === 'same-origin') {
    return { ok: true };
  }

  // Fallback for older browsers sending Referer without Sec-Fetch-Site.
  if (referer && originMatchesHost(referer, requestHost)) {
    return { ok: true };
  }

  // Allow direct local tooling / smoke tests on localhost.
  if (isLocalHost(requestHost) && process.env.VERCEL !== '1') {
    return { ok: true };
  }

  return { ok: false, reason: 'Requests must originate from this application' };
}
