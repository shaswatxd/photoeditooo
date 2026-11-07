/**
 * Lenient URL normalization for the "Open from URL" field.
 *
 * People paste all sorts of things: bare hosts, protocol-relative URLs, data
 * URIs, blob URLs from other tabs. We keep what is loadable and reject the rest
 * so the loader never has to guess.
 */
export function normalizeUrlInput(raw: string): string | null {
  const value = (raw || '').trim();
  if (!value) return null;
  if (/^(https?:|data:image\/|blob:)/i.test(value)) return value;
  if (value.startsWith('//')) return `https:${value}`;
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([/?#]|$)/i.test(value)) return `https://${value}`;
  return null;
}
