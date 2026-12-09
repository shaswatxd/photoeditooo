/**
 * Shared validation helpers for the same-origin image relay (/api/proxy).
 *
 * The relay exists so PhotoEditooo can load images from hosts that do not send
 * CORS headers without ever involving a third-party proxy. Because the function
 * fetches arbitrary URLs on behalf of the browser, every target is validated:
 * only public http(s) image hosts are allowed, never loopback / private /
 * link-local / cloud-metadata addresses (SSRF protection).
 */
import { lookup, resolve4, resolve6 } from 'node:dns/promises';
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
 * Intelligently transforms page URLs from popular photo sites into direct image URLs.
 */
function unwrapTargetUrl(url) {
  try {
    const host = url.hostname.toLowerCase();

    // 1. Google Drive share link -> uc direct export (check before search engines)
    if (/(^|\.)drive\.google\.com$/i.test(host)) {
      let fileId = url.searchParams.get('id');
      if (!fileId) {
        const match = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i);
        if (match) fileId = match[1];
      }
      if (fileId) {
        return new URL(`https://drive.google.com/uc?export=view&id=${fileId}`);
      }
      return url;
    }

    // 2. Search engines (Google Images, Bing, Yahoo, DuckDuckGo)
    if (/(^|\.)(google\.[a-z.]+|bing\.com|search\.yahoo\.com|duckduckgo\.com)$/i.test(host)) {
      for (const key of ['imgurl', 'mediaurl', 'u', 'src', 'image_url']) {
        const inner = url.searchParams.get(key);
        if (inner && /^https?:\/\//i.test(inner)) {
          return unwrapTargetUrl(new URL(decodeURIComponent(inner)));
        }
      }
      return url;
    }

    // 3. Pexels photo page -> direct CDN image
    if (/(^|\.)pexels\.com$/i.test(host)) {
      if (host === 'images.pexels.com') return url;
      const match = url.pathname.match(/^\/photo\/(?:[a-zA-Z0-9_-]+-)?(\d+)\/?$/i);
      if (match) {
        const photoId = match[1];
        return new URL(`https://images.pexels.com/photos/${photoId}/pexels-photo-${photoId}.jpeg?auto=compress&cs=tinysrgb&w=2560`);
      }
      return url;
    }

    // 4. Unsplash photo page -> direct CDN image
    if (/(^|\.)unsplash\.com$/i.test(host)) {
      if (host === 'images.unsplash.com') {
        return url;
      }
      if (url.pathname.startsWith('/photos/')) {
        const slug = url.pathname.replace(/^\/photos\//i, '').replace(/\/download\/?$/i, '').replace(/\/$/, '');
        if (slug) {
          const timestampMatch = slug.match(/(?:photo-)?(\d{10,}-[a-zA-Z0-9_-]+|\d{10,})/);
          if (timestampMatch) {
            return new URL(`https://images.unsplash.com/photo-${timestampMatch[1]}?auto=format&fit=crop&w=2560&q=85`);
          }
        }
      }
      return url;
    }

    // 4. Wikimedia Commons / Wikipedia File page -> Special:FilePath
    if (/(^|\.)(wikimedia|wikipedia)\.org$/i.test(host)) {
      if (host === 'upload.wikimedia.org') return url;
      const match = url.pathname.match(/^\/wiki\/File:(.+)$/i);
      if (match) {
        const fileName = decodeURIComponent(match[1]);
        return new URL(`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName)}`);
      }
      return url;
    }

    // 5. Imgur page -> direct image
    if (/(^|\.)imgur\.com$/i.test(host)) {
      if (host === 'i.imgur.com') return url;
      const match = url.pathname.match(/^\/(?:gallery\/|a\/)?([a-zA-Z0-9]{5,8})\/?$/i);
      if (match) {
        return new URL(`https://i.imgur.com/${match[1]}.jpg`);
      }
      return url;
    }

    // 6. GitHub blob file -> raw file
    if (host === 'github.com') {
      const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+\.(?:jpe?g|png|gif|webp|svg|bmp|tiff?|avif))$/i);
      if (match) {
        const [, user, repo, branch, path] = match;
        return new URL(`https://raw.githubusercontent.com/${user}/${repo}/${branch}/${path}`);
      }
      return url;
    }

    // 7. Google Drive share link -> uc direct export
    if (/(^|\.)drive\.google\.com$/i.test(host)) {
      let fileId = url.searchParams.get('id');
      if (!fileId) {
        const match = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i);
        if (match) fileId = match[1];
      }
      if (fileId) {
        return new URL(`https://drive.google.com/uc?export=view&id=${fileId}`);
      }
      return url;
    }

    // 8. Dropbox share link -> raw=1
    if (/(^|\.)dropbox\.com$/i.test(host)) {
      const copy = new URL(url.href);
      copy.searchParams.delete('dl');
      copy.searchParams.set('raw', '1');
      return copy;
    }

    // 9. Reddit preview -> i.redd.it
    if (host === 'preview.redd.it') {
      return new URL(`https://i.redd.it${url.pathname}`);
    }
    if (/(^|\.)reddit\.com$/i.test(host)) {
      const mediaUrl = url.searchParams.get('url');
      if (mediaUrl && /^https?:\/\//i.test(mediaUrl)) {
        return unwrapTargetUrl(new URL(decodeURIComponent(mediaUrl)));
      }
    }

    // 10. Pinterest CDN thumbnail -> full resolution original
    if (host === 'i.pinimg.com') {
      const upgraded = url.pathname.replace(/^\/(236x|474x|564x|736x)\//i, '/originals/');
      if (upgraded !== url.pathname) {
        return new URL(`https://i.pinimg.com${upgraded}`);
      }
      return url;
    }

    // 11. Twitter / X media URLs -> ensure format & large resolution
    if (host === 'pbs.twimg.com' && url.pathname.startsWith('/media/')) {
      const copy = new URL(url.href);
      if (!copy.searchParams.has('format') && !/\.(jpe?g|png|webp|gif)$/i.test(copy.pathname)) {
        copy.searchParams.set('format', 'jpg');
      }
      if (!copy.searchParams.has('name')) {
        copy.searchParams.set('name', 'large');
      }
      return copy;
    }

    // 12. Discord media proxy -> remove low-res width/height clamps
    if (host === 'media.discordapp.net') {
      const copy = new URL(url.href);
      copy.hostname = 'cdn.discordapp.com';
      copy.searchParams.delete('width');
      copy.searchParams.delete('height');
      return copy;
    }

    return url;
  } catch {
    return url;
  }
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

  url = unwrapTargetUrl(url);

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

  let records;
  try {
    records = await lookup(hostname, { all: true, verbatim: true });
  } catch (err) {
    if (err && (err.code === 'ERR_NOT_IMPLEMENTED' || /not implemented/i.test(err.message))) {
      const [v4Res, v6Res] = await Promise.allSettled([
        resolve4(hostname),
        resolve6(hostname),
      ]);
      const addrs = [];
      if (v4Res.status === 'fulfilled') {
        for (const addr of v4Res.value) addrs.push({ address: addr, family: 4 });
      }
      if (v6Res.status === 'fulfilled') {
        for (const addr of v6Res.value) addrs.push({ address: addr, family: 6 });
      }
      if (addrs.length === 0) {
        throw new Error('Could not resolve host');
      }
      records = addrs;
    } else {
      throw err;
    }
  }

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
