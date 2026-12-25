/** Downloads AI models once and keeps them in Cache Storage. Safe to use in a worker. */
import { MODEL_BYTES } from './modelSizes';

const MODEL_CACHE_NAME = 'photoeditooo-models-v1';

export async function loadCachedModelBuffer(
  url: string,
  onProgress?: (loadedBytes: number, totalBytes: number | null) => void
): Promise<Uint8Array> {
  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      const cached = await cache.match(url);
      if (cached && cached.ok) {
        const buf = new Uint8Array(await cached.arrayBuffer());
        return buf;
      }
    } catch {
      // Cache Storage unavailable (e.g. private browsing) — fetch directly.
    }
  }

  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Failed to fetch AI model (${response.status})`);
  }

  const totalHeader = Number(response.headers.get('content-length') || 0);
  // The known size wins: Content-Length is missing or counts compressed bytes.
  const knownBytes = MODEL_BYTES[url.slice(url.lastIndexOf('/') + 1)];
  const totalBytes = knownBytes ?? (totalHeader > 0 ? totalHeader : null);
  let bytes: Uint8Array;

  if (response.body) {
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        onProgress?.(loaded, totalBytes);
      }
    }
    bytes = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    bytes = new Uint8Array(await response.arrayBuffer());
    onProgress?.(bytes.byteLength, bytes.byteLength);
  }

  if (typeof caches !== 'undefined') {
    try {
      const cache = await caches.open(MODEL_CACHE_NAME);
      await cache.put(
        url,
        new Response(bytes.slice().buffer, {
          headers: { 'Content-Type': 'application/octet-stream' },
        })
      );
    } catch {
      // Ignore cache write errors (quota/private mode).
    }
  }

  return bytes;
}
