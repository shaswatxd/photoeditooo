/** Downloads AI models once and keeps them in Cache Storage. Safe to use in a worker. */
import { AiCancelled, onAiCancel } from './aiCancel';
import { MODEL_BYTES } from './modelSizes';

const MODEL_CACHE_NAME = 'photoeditooo-models-v1';

/** A download that brings nothing for this long has stopped, and would never end by itself. */
const STALL_MS = 30_000;

type OnProgress = (loadedBytes: number, totalBytes: number | null) => void;

/** Reads a file piece by piece and returns its size. Throws when it fails or stops. */
async function download(
  url: string,
  knownBytes: number | undefined,
  onProgress?: OnProgress,
  onChunk?: (chunk: Uint8Array) => void
): Promise<number> {
  const abort = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const alive = () => {
    clearTimeout(timer);
    timer = setTimeout(() => abort.abort(new Error('The download stopped')), STALL_MS);
  };
  const stopListening = onAiCancel(() => abort.abort(new AiCancelled()));
  try {
    alive();
    const response = await fetch(url, { signal: abort.signal });
    if (!response.ok) throw new Error(`Failed to fetch AI model (${response.status})`);
    const totalHeader = Number(response.headers.get('content-length') || 0);
    const totalBytes = knownBytes ?? (totalHeader > 0 ? totalHeader : null);
    const reader = response.body?.getReader();
    let loaded = 0;
    const take = (chunk: Uint8Array) => {
      alive();
      loaded += chunk.byteLength;
      onChunk?.(chunk);
      onProgress?.(loaded, totalBytes);
    };
    if (!reader) take(new Uint8Array(await response.arrayBuffer()));
    else for (let part = await reader.read(); !part.done; part = await reader.read()) take(part.value);
    return loaded;
  } finally {
    stopListening();
    clearTimeout(timer);
  }
}

const fetched = new Set<string>();

/**
 * Downloads an AI engine file (4 MB or more) with progress, before the code that needs it
 * asks for it silently. The browser keeps the file, so that second request is instant.
 */
export async function prefetchEngine(url: string, onProgress?: OnProgress): Promise<void> {
  if (fetched.has(url)) return;
  await download(url, undefined, (loaded) => onProgress?.(loaded, null));
  fetched.add(url);
}

export async function loadCachedModelBuffer(
  url: string,
  onProgress?: OnProgress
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

  // The known size wins: Content-Length is missing or counts compressed bytes.
  const chunks: Uint8Array[] = [];
  const loaded = await download(url, MODEL_BYTES[url.slice(url.lastIndexOf('/') + 1)], onProgress, (chunk) => chunks.push(chunk));
  const bytes = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.byteLength;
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
