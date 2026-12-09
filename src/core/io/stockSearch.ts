export interface WikimediaPhoto {
  id: string;
  title: string;
  author: string;
  authorUrl?: string;
  source: string;
  license: string;
  thumbUrl: string;
  fullUrl: string;
  width: number;
  height: number;
}

interface WikimediaPage {
  pageid: number;
  title?: string;
  imageinfo?: Array<{
    url?: string;
    thumburl?: string;
    descriptionurl?: string;
    mime?: string;
    width?: number;
    height?: number;
    extmetadata?: Record<string, { value?: string } | undefined>;
  }>;
}

/** extmetadata values are HTML fragments; keep only their text. */
function plainText(html: string | undefined): string {
  return (html ?? '')
    .replace(/<[^>]*>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();
}

export function parseWikimediaPages(pages: unknown): WikimediaPhoto[] {
  if (!pages || typeof pages !== 'object') return [];
  const results: WikimediaPhoto[] = [];
  for (const page of Object.values(pages as Record<string, WikimediaPage>)) {
    const info = page?.imageinfo?.[0];
    if (!info?.url || !info.mime?.startsWith('image/')) continue;
    if (info.mime === 'image/svg+xml' || info.mime === 'image/tiff') continue;
    const title = (page.title || 'Wikimedia Photo').replace(/^File:/i, '').replace(/\.[^.]+$/, '');
    results.push({
      id: `wiki-${page.pageid}`,
      title: title.length > 32 ? `${title.slice(0, 32)}...` : title,
      author: plainText(info.extmetadata?.Artist?.value) || 'Unknown author',
      authorUrl: info.descriptionurl,
      source: 'Wikimedia Commons',
      license: plainText(info.extmetadata?.LicenseShortName?.value) || 'See file page',
      thumbUrl: info.thumburl || info.url,
      fullUrl: info.url,
      width: info.width || 1920,
      height: info.height || 1080,
    });
  }
  return results;
}

export async function searchWikimedia(
  query: string,
  options: { offset?: number; limit?: number; signal?: AbortSignal } = {}
): Promise<WikimediaPhoto[]> {
  const params = new URLSearchParams({
    action: 'query',
    generator: 'search',
    gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`,
    gsroffset: String(options.offset ?? 0),
    gsrlimit: String(options.limit ?? 20),
    prop: 'imageinfo',
    iiprop: 'url|size|mime|extmetadata',
    iiextmetadatafilter: 'Artist|LicenseShortName',
    iiurlwidth: '500',
    format: 'json',
    origin: '*',
  });
  const res = await fetch(`https://commons.wikimedia.org/w/api.php?${params}`, { signal: options.signal });
  if (!res.ok) throw new Error('Wikimedia search failed');
  const data = await res.json();
  return parseWikimediaPages(data?.query?.pages);
}
