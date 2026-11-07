/**
 * Shared validation helpers for the same-origin image relay (/api/proxy).
 *
 * The relay exists so PhotoEditooo can load images from hosts that do not send
 * CORS headers without ever involving a third-party proxy. Because the function
 * fetches arbitrary URLs on behalf of the browser, every target is validated:
 * only public http(s) image hosts are allowed, never loopback / private /
 * link-local / cloud-metadata addresses (SSRF protection).
 */
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

const BLOCKED_HOSTNAMES = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
  'instance-data.ec2.internal',
]);

const BLOCKED_SUFFIXES = ['.localhost', '.local', '.internal'];

/** True when the address must never be fetched from the relay. */
export function isPrivateAddress(ip) {
  if (isIP(ip) === 4) {
    const parts = ip.split('.').map((part) => Number(part));
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) return true;
    const [a, b] = parts;
    if (a === 0) return true; // 0.0.0.0/8            "this host"
    if (a === 10) return true; // 10.0.0.0/8           private
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
    if (a === 127) return true; // 127.0.0.0/8         loopback
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local (cloud metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
    if (a === 192 && b === 0 && parts[2] === 2) return true; // 192.0.2.0/24 TEST-NET
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
    if (a >= 224) return true; // multicast + reserved
    return false;
  }

  if (isIP(ip) === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fe8') || lower.startsWith('fe9') || lower.startsWith('fea') || lower.startsWith('feb')) {
      return true; // fe80::/10 link-local
    }
    if (lower.startsWith('fc') || lower.startsWith('fd')) return true; // fc00::/7 unique local
    if (lower.startsWith('::ffff:')) {
      const mapped = lower.slice(7);
      return isIP(mapped) === 4 ? isPrivateAddress(mapped) : true;
    }
    if (lower.startsWith('2001:db8:')) return true; // documentation range
    return false;
  }

  return true; // not an IP literal at all -> treat as unsafe
}

/**
 * Parses and normalizes a user-supplied URL for the relay.
 * Accepts missing-scheme inputs like "example.com/cat.jpg" (https is assumed),
 * and rejects anything that is not a plain public http(s) resource.
 */
export function normalizeTarget(raw) {
  if (typeof raw !== 'string') {
    return { ok: false, reason: 'Missing image URL' };
  }

  let candidate = raw.trim();
  if (!candidate) {
    return { ok: false, reason: 'Missing image URL' };
  }

  if (/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    const scheme = candidate.slice(0, candidate.indexOf(':')).toLowerCase();
    if (scheme !== 'http' && scheme !== 'https') {
      return { ok: false, reason: `Blocked protocol "${scheme}:"` };
    }
  } else if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  } else if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#]|$)/i.test(candidate)) {
    candidate = `https://${candidate}`;
  } else {
    return { ok: false, reason: 'Not a valid image URL' };
  }

  let url;
  try {
    url = new URL(candidate);
  } catch {
    return { ok: false, reason: 'Not a valid image URL' };
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, reason: 'Only http(s) URLs are supported' };
  }
  if (url.username || url.password) {
    return { ok: false, reason: 'URLs with embedded credentials are not allowed' };
  }
  const hostname = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!hostname || BLOCKED_HOSTNAMES.has(hostname) || BLOCKED_SUFFIXES.some((suffix) => hostname.endsWith(suffix))) {
    return { ok: false, reason: 'Blocked host' };
  }

  return { ok: true, url: new URL(url.href), hostname };
}

/**
 * Resolves every address for a hostname and refuses private ranges.
 * IP literals skip DNS entirely. Throws when the host is not fetchable.
 */
export async function resolveSafeHost(hostname) {
  if (isIP(hostname)) {
    if (isPrivateAddress(hostname)) {
      throw new Error('Blocked address');
    }
    return [{ address: hostname, family: isIP(hostname) }];
  }

  const records = await lookup(hostname, { all: true, verbatim: true });
  if (!records || records.length === 0) {
    throw new Error('Could not resolve host');
  }
  for (const record of records) {
    if (isPrivateAddress(record.address)) {
      throw new Error('Blocked address');
    }
  }
  return records;
}
