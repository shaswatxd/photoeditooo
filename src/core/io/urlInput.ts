/**
 * Lenient URL normalization for the "Open from URL" field.
 *
 * People paste all sorts of things: bare hosts, protocol-relative URLs, data
 * URIs, blob URLs from other tabs, and search-result pages that wrap the real
 * file in a query parameter. We keep what is loadable, intelligently unwrap
 * popular photo host page URLs (Pexels, Unsplash, Wikimedia, Imgur, GitHub,
 * Drive, Dropbox, Reddit) to their direct CDN image assets, and reject invalid input.
 */

export interface DetectedPlatformInfo {
  platform: 'pexels' | 'unsplash' | 'wikimedia' | 'imgur' | 'github' | 'drive' | 'dropbox' | 'reddit' | 'direct' | 'search' | 'generic';
  label: string;
  isDirectImage: boolean;
  unwrappedUrl: string;
  tip?: string;
}

export function normalizeUrlInput(raw: string): string | null {
  const value = (raw || '').trim();
  if (!value) return null;
  if (/^data:image\//i.test(value)) return value;
  if (/^blob:/i.test(value)) return value;

  let candidate = value;
  if (/^https?:\/\//i.test(candidate)) {
    // Already has scheme
  } else if (candidate.startsWith('//')) {
    candidate = `https:${candidate}`;
  } else if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#]|$)/i.test(candidate)) {
    candidate = `https://${candidate}`;
  } else {
    return null;
  }

  return unwrapPopularPhotoUrls(candidate);
}

/**
 * Intelligently transforms page URLs from popular photo sites into direct image URLs.
 */
export function unwrapPopularPhotoUrls(value: string): string {
  try {
    const url = new URL(value);
    const host = url.hostname.toLowerCase();

    // 1. Google Drive share link -> uc direct export (check before search engines)
    if (/(^|\.)drive\.google\.com$/i.test(host)) {
      let fileId = url.searchParams.get('id');
      if (!fileId) {
        const match = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i);
        if (match) fileId = match[1];
      }
      if (fileId) {
        return `https://drive.google.com/uc?export=view&id=${fileId}`;
      }
      return value;
    }

    // 2. Search engines (Google Images, Bing, Yahoo, DuckDuckGo)
    if (/(^|\.)(google\.[a-z.]+|bing\.com|search\.yahoo\.com|duckduckgo\.com)$/i.test(host)) {
      for (const key of ['imgurl', 'mediaurl', 'u', 'src', 'image_url']) {
        const inner = url.searchParams.get(key);
        if (inner && /^https?:\/\//i.test(inner)) {
          return unwrapPopularPhotoUrls(decodeURIComponent(inner));
        }
      }
      return value;
    }

    // 3. Pexels photo page -> direct CDN image
    if (/(^|\.)pexels\.com$/i.test(host)) {
      if (host === 'images.pexels.com') return value;
      const match = url.pathname.match(/^\/photo\/(?:[a-zA-Z0-9_-]+-)?(\d+)\/?$/i);
      if (match) {
        const photoId = match[1];
        return `https://images.pexels.com/photos/${photoId}/pexels-photo-${photoId}.jpeg?auto=compress&cs=tinysrgb&w=2560`;
      }
      return value;
    }

    // 4. Unsplash photo page -> direct CDN image
    if (/(^|\.)unsplash\.com$/i.test(host)) {
      if (host === 'images.unsplash.com') {
        // Ensure high-res fit if not specified
        if (!url.searchParams.has('w') && !url.searchParams.has('fit')) {
          url.searchParams.set('auto', 'format');
          url.searchParams.set('fit', 'crop');
          url.searchParams.set('w', '2560');
          url.searchParams.set('q', '85');
          return url.href;
        }
        return value;
      }
      // Only unwrap if it has a verified timestamp numeric ID
      if (url.pathname.startsWith('/photos/')) {
        const slug = url.pathname.replace(/^\/photos\//i, '').replace(/\/download\/?$/i, '').replace(/\/$/, '');
        if (slug) {
          const timestampMatch = slug.match(/(?:photo-)?(\d{10,}-[a-zA-Z0-9_-]+|\d{10,})/);
          if (timestampMatch) {
            return `https://images.unsplash.com/photo-${timestampMatch[1]}?auto=format&fit=crop&w=2560&q=85`;
          }
        }
      }
      return value;
    }

    // 4. Wikimedia Commons / Wikipedia File page -> Special:FilePath
    if (/(^|\.)(wikimedia|wikipedia)\.org$/i.test(host)) {
      if (host === 'upload.wikimedia.org') return value;
      const match = url.pathname.match(/^\/wiki\/File:(.+)$/i);
      if (match) {
        const fileName = decodeURIComponent(match[1]);
        return `https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(fileName)}`;
      }
      return value;
    }

    // 5. Imgur page -> direct image
    if (/(^|\.)imgur\.com$/i.test(host)) {
      if (host === 'i.imgur.com') return value;
      const match = url.pathname.match(/^\/(?:gallery\/|a\/)?([a-zA-Z0-9]{5,8})\/?$/i);
      if (match) {
        return `https://i.imgur.com/${match[1]}.jpg`;
      }
      return value;
    }

    // 6. GitHub blob file -> raw file
    if (host === 'github.com') {
      const match = url.pathname.match(/^\/([^/]+)\/([^/]+)\/blob\/([^/]+)\/(.+\.(?:jpe?g|png|gif|webp|svg|bmp|tiff?|avif))$/i);
      if (match) {
        const [, user, repo, branch, path] = match;
        return `https://raw.githubusercontent.com/${user}/${repo}/${branch}/${path}`;
      }
      return value;
    }

    // 8. Dropbox share link -> raw=1
    if (/(^|\.)dropbox\.com$/i.test(host)) {
      const copy = new URL(url.href);
      copy.searchParams.delete('dl');
      copy.searchParams.set('raw', '1');
      return copy.href;
    }

    // 9. Reddit preview -> i.redd.it
    if (host === 'preview.redd.it') {
      return `https://i.redd.it${url.pathname}`;
    }
    if (/(^|\.)reddit\.com$/i.test(host)) {
      const mediaUrl = url.searchParams.get('url');
      if (mediaUrl && /^https?:\/\//i.test(mediaUrl)) {
        return unwrapPopularPhotoUrls(decodeURIComponent(mediaUrl));
      }
    }

    // 10. Pinterest CDN thumbnail -> full resolution original
    if (host === 'i.pinimg.com') {
      const upgraded = url.pathname.replace(/^\/(236x|474x|564x|736x)\//i, '/originals/');
      if (upgraded !== url.pathname) {
        return `https://i.pinimg.com${upgraded}`;
      }
      return value;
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
      return copy.href;
    }

    // 12. Discord media proxy -> remove low-res width/height clamps
    if (host === 'media.discordapp.net') {
      const copy = new URL(url.href);
      copy.hostname = 'cdn.discordapp.com';
      copy.searchParams.delete('width');
      copy.searchParams.delete('height');
      return copy.href;
    }

    return value;
  } catch {
    return value;
  }
}

/**
 * Inspects a URL and returns detection information for UI feedback.
 */
export function detectUrlPlatform(raw: string): DetectedPlatformInfo | null {
  const normalized = normalizeUrlInput(raw);
  if (!normalized) return null;

  try {
    const url = new URL(normalized);
    const host = url.hostname.toLowerCase();
    const pathname = url.pathname.toLowerCase();
    const isDirectImage = /\.(jpe?g|png|gif|webp|avif|svgz?|tiff?|bmp)$/i.test(pathname) ||
      host === 'images.pexels.com' ||
      host === 'images.unsplash.com' ||
      host === 'i.imgur.com' ||
      host === 'upload.wikimedia.org' ||
      host === 'raw.githubusercontent.com' ||
      url.pathname.includes('/Special:FilePath/');

    if (/(^|\.)pexels\.com$/i.test(host)) {
      return {
        platform: 'pexels',
        label: 'Pexels Photo',
        isDirectImage: true,
        unwrappedUrl: normalized,
        tip: 'Pexels high-res direct image resolved.',
      };
    }

    if (/(^|\.)unsplash\.com$/i.test(host)) {
      const isCdn = host === 'images.unsplash.com' || /(?:photo-)?\d{10,}/.test(url.pathname);
      return {
        platform: 'unsplash',
        label: isCdn ? 'Unsplash Direct Photo' : 'Unsplash Webpage Link',
        isDirectImage: isCdn,
        unwrappedUrl: normalized,
        tip: isCdn
          ? 'Unsplash high-res direct image ready.'
          : 'Tip: Unsplash webpage links cannot be downloaded directly. Right-click photo -> "Copy image" and Ctrl+V here, or search Stock Photos below!',
      };
    }

    if (/(^|\.)(wikimedia|wikipedia)\.org$/i.test(host)) {
      return {
        platform: 'wikimedia',
        label: 'Wikimedia Commons',
        isDirectImage: true,
        unwrappedUrl: normalized,
        tip: 'Wikimedia Commons direct high-res asset resolved.',
      };
    }

    if (/(^|\.)imgur\.com$/i.test(host)) {
      return {
        platform: 'imgur',
        label: 'Imgur',
        isDirectImage: true,
        unwrappedUrl: normalized,
      };
    }

    if (host === 'github.com' || host === 'raw.githubusercontent.com') {
      return {
        platform: 'github',
        label: 'GitHub Asset',
        isDirectImage: true,
        unwrappedUrl: normalized,
      };
    }

    if (/(^|\.)drive\.google\.com$/i.test(host)) {
      return {
        platform: 'drive',
        label: 'Google Drive',
        isDirectImage: false,
        unwrappedUrl: normalized,
        tip: 'Ensure the Drive file is set to "Anyone with the link can view".',
      };
    }

    if (/(^|\.)dropbox\.com$/i.test(host)) {
      return {
        platform: 'dropbox',
        label: 'Dropbox',
        isDirectImage: true,
        unwrappedUrl: normalized,
      };
    }

    if (/(^|\.)(google\.[a-z.]+|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/i.test(host)) {
      return {
        platform: 'search',
        label: 'Search Result',
        isDirectImage,
        unwrappedUrl: normalized,
      };
    }

    if (isDirectImage) {
      return {
        platform: 'direct',
        label: 'Direct image file',
        isDirectImage: true,
        unwrappedUrl: normalized,
      };
    }

    return {
      platform: 'generic',
      label: 'Web Page',
      isDirectImage: false,
      unwrappedUrl: normalized,
      tip: 'This is a webpage link. The editor will look for its main preview image.',
    };
  } catch {
    return null;
  }
}

/**
 * Extracts clean, human-readable keywords from a photo page URL slug to use for stock photo searches.
 */
export function extractKeywordsFromUrl(urlStr: string): string {
  try {
    const url = new URL(urlStr);
    const slug = url.pathname.replace(/^\/photos\//i, '').replace(/^\/photo\//i, '').split('?')[0];
    const parts = slug.split(/[-_]/).filter((p) => p.length > 2 && !/\d/.test(p));
    const stopWords = new Set([
      'a', 'an', 'the', 'of', 'in', 'on', 'at', 'by', 'for', 'with',
      'image', 'photo', 'picture', 'art', 'download', 'under', 'from', 'free'
    ]);
    const meaningful = parts.filter((w) => !stopWords.has(w.toLowerCase()));
    if (meaningful.length > 0) {
      return meaningful.slice(0, 3).join(' ');
    }
  } catch {}
  return '';
}

/** Path parts that say how an image is served rather than what it shows. */
const GENERIC_URL_PARTS = new Set([
  'download', 'downloads', 'raw', 'image', 'images', 'img', 'photo', 'photos', 'media', 'file',
  'files', 'original', 'originals', 'full', 'large', 'medium', 'small', 'thumb', 'thumbnail',
  'id', 'seed', 'upload', 'uploads', 'static', 'assets', 'content', 'public', 'blob', 'view',
]);

/** True for a path part that names something: it has a real word, not just sizes, ids or hashes. */
function isMeaningfulUrlPart(part: string): boolean {
  return part
    .split(/[\s_\-.+:,]+/)
    .some((word) => /^[a-z]{2,}$/i.test(word) && !GENERIC_URL_PARTS.has(word.toLowerCase()));
}

/**
 * A readable layer name for an image URL: the last path part that names
 * something ("My Cat" for /a/My%20Cat.jpg), or the site it came from when
 * every part is a number or an id (picsum.photos/id/1015/800/600).
 */
export function layerNameFromUrl(urlStr: string): string {
  const fallback = 'Image from URL';
  try {
    const url = new URL(urlStr);
    if (!/^https?:$/.test(url.protocol)) return fallback;
    const parts = url.pathname
      .split('/')
      .filter(Boolean)
      .map((part) => {
        try {
          return decodeURIComponent(part);
        } catch {
          return part;
        }
      })
      .map((part) => part.replace(/\.[a-z0-9]{2,5}$/i, '').trim());
    const named = [...parts].reverse().find(isMeaningfulUrlPart);
    if (named) return named.slice(0, 60);
    const host = url.hostname.replace(/^www\./i, '');
    return host ? `Image from ${host}`.slice(0, 60) : fallback;
  } catch {
    return fallback;
  }
}
