/** What the AI models need to know about WebGPU on this device. */

interface AdapterLike {
  features?: { has(name: string): boolean };
  info?: { isFallbackAdapter?: boolean };
}
export interface GpuNavigator {
  gpu?: { requestAdapter(): Promise<AdapterLike | null> };
  connection?: { saveData?: boolean };
  userAgentData?: { mobile?: boolean };
  userAgent?: string;
  maxTouchPoints?: number;
}

const currentNavigator = () => (typeof navigator !== 'undefined' ? (navigator as unknown as GpuNavigator) : undefined);

/**
 * True when the browser offers a real WebGPU adapter with every listed feature.
 * A software adapter does not count: it is slower than the CPU models.
 */
export async function hasWebGpu(features: string[] = [], nav = currentNavigator()): Promise<boolean> {
  if (!nav?.gpu) return false;
  try {
    const adapter = await nav.gpu.requestAdapter();
    if (!adapter || adapter.info?.isFallbackAdapter) return false;
    return features.every((name) => adapter.features?.has(name) ?? false);
  } catch {
    return false;
  }
}

/** Phones, tablets and data-saver connections, where a larger download is not worth the speed. */
export function prefersSmallDownloads(nav = currentNavigator()): boolean {
  if (!nav) return true;
  if (nav.connection?.saveData || nav.userAgentData?.mobile) return true;
  const ua = nav.userAgent ?? '';
  // iPads report themselves as a Mac, but no Mac has a touch screen.
  return /Android|iPhone|iPad|iPod|Mobile/i.test(ua) || (/Macintosh/.test(ua) && (nav.maxTouchPoints ?? 0) > 1);
}
