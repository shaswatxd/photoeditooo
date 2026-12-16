/**
 * Adds a retry marker to an image address, so the browser asks the server again instead
 * of reusing a failed or stalled response. Attempt 0 leaves the address unchanged.
 */
export function withRetryParam(url: string, attempt: number): string {
  if (attempt <= 0 || /^(data|blob):/i.test(url)) return url;
  const hashAt = url.indexOf('#');
  const base = hashAt === -1 ? url : url.slice(0, hashAt);
  const hash = hashAt === -1 ? '' : url.slice(hashAt);
  const cleaned = base.replace(/([?&])_retry=\d+(&|$)/, (_m, lead: string, tail: string) => (tail ? lead : ''));
  const sep = cleaned.includes('?') ? '&' : '?';
  return `${cleaned}${sep}_retry=${attempt}${hash}`;
}

/** Full-size originals from these hosts are too heavy to use as a card preview. */
const HEAVY_ORIGINAL_HOSTS = ['upload.wikimedia.org', 'commons.wikimedia.org'];

function isHeavyOriginal(url: string): boolean {
  try {
    const host = new URL(url, 'https://local.invalid').hostname;
    return HEAVY_ORIGINAL_HOSTS.includes(host);
  } catch {
    return false;
  }
}

/**
 * The addresses a photo card tries, in order: the preview, the preview again with a fresh
 * request, then the full photo where that is light enough. `round` counts the person's own
 * retries, so each round asks for fresh copies too.
 */
export function previewCandidates(photo: { thumbUrl: string; fullUrl: string }, round = 0): string[] {
  const list = [withRetryParam(photo.thumbUrl, round * 2), withRetryParam(photo.thumbUrl, round * 2 + 1)];
  if (photo.fullUrl && photo.fullUrl !== photo.thumbUrl && !isHeavyOriginal(photo.fullUrl)) {
    list.push(withRetryParam(photo.fullUrl, round));
  }
  return list;
}
