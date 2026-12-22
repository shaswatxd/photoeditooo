/**
 * Keeps the original bytes of camera RAW files that were opened, so Develop
 * RAW can decode the real sensor data later. Opening shows the camera's
 * embedded preview at once; these bytes are only read if the user develops.
 * Only the last few files are kept, to bound memory.
 */
const MAX_FILES = 3;
const sources = new Map<string, Uint8Array>();

export function rememberRawSource(layerId: string, bytes: Uint8Array): void {
  sources.delete(layerId);
  sources.set(layerId, bytes);
  while (sources.size > MAX_FILES) sources.delete(sources.keys().next().value as string);
}

export function getRawSource(layerId: string | null | undefined): Uint8Array | null {
  return (layerId && sources.get(layerId)) || null;
}

export function hasRawSource(layerId: string | null | undefined): boolean {
  return !!layerId && sources.has(layerId);
}
