import { Layer } from '../Layer';
import { clampDimensions, MAX_FILE_SIZE_BYTES } from '../../utils/canvasHelper';
import { normalizeUrlInput } from './urlInput';

/**
 * Thrown when a remote image cannot be loaded directly because the host does not
 * send CORS headers. The caller must explicitly ask the user before retrying
 * through a third-party image proxy, because that sends the URL to another host.
 */
export class ProxyConsentRequiredError extends Error {
  public readonly code = 'PROXY_CONSENT_REQUIRED';
  public readonly sourceUrl: string;
  public readonly proxyHost = 'images.weserv.nl';

  constructor(sourceUrl: string) {
    super(
      `Direct access, CORS fetch and PhotoEditooo's own image relay all failed for this URL. Loading it requires the third-party proxy ${ProxyConsentRequiredError.PROXY_HOST}, which would receive this image URL.`
    );
    this.name = 'ProxyConsentRequiredError';
    this.sourceUrl = sourceUrl;
  }

  public static readonly PROXY_HOST = 'images.weserv.nl';
}

export interface LoadUrlOptions {
  /**
   * Opt-in switch for the third-party image proxy. Defaults to false: local
   * files and direct downloads never leave the browser, and remote URLs are
   * never forwarded to a third party without explicit consent.
   */
  allowThirdPartyProxy?: boolean;
}

export class ImageLoader {
  /**
   * Normalizes whatever the user pasted into a loadable URL.
   * "example.com/cat.jpg" becomes "https://example.com/cat.jpg"; data URIs and
   * blob URLs pass through untouched; anything else (ftp:, javascript:, file:)
   * is rejected.
   */
  public static normalizeUrlInput(raw: string): string | null {
    return normalizeUrlInput(raw);
  }

  /** Absolute URL of the same-origin image relay (/api/proxy), if available. */
  private static relayEndpoint(): string | null {
    if (typeof location === 'undefined' || !/^https?:$/.test(location.protocol)) return null;
    const base = typeof document !== 'undefined' ? document.baseURI : location.href;
    try {
      return new URL('api/proxy', base).href;
    } catch {
      return null;
    }
  }

  /**
   * Loads an image file and converts it into a new Layer using memory-efficient object URLs / ImageBitmap.
   */
  public static async loadFileToLayer(file: File | Blob, name?: string): Promise<Layer> {
    if (file.size > MAX_FILE_SIZE_BYTES) {
      throw new Error(
        `File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds maximum supported limit of 50 MB`
      );
    }

    const layerName =
      name || (file instanceof File ? file.name.replace(/\.[^/.]+$/, '') : 'Imported Image');

    // Fast path: use createImageBitmap if available in the browser environment
    if (typeof createImageBitmap === 'function') {
      let bitmap: ImageBitmap | null = null;
      try {
        bitmap = await createImageBitmap(file);
        const clamped = clampDimensions(bitmap.width, bitmap.height);
        const layer = new Layer({
          name: layerName,
          width: clamped.width,
          height: clamped.height,
        });
        layer.ctx.drawImage(bitmap, 0, 0, clamped.width, clamped.height);
        return layer;
      } catch {
        // Fallback to object URL / Image element if createImageBitmap fails
      } finally {
        // The decode buffer is a full-size copy of the image: release it even
        // when layer creation throws (e.g. the canvas budget is exhausted).
        bitmap?.close?.();
      }
    }

    // Standard memory-efficient Object URL path (avoids Base64 memory expansion)
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const objectUrl = URL.createObjectURL(file);
      try {
        const layer = await this.loadImageElement(objectUrl, layerName);
        return layer;
      } finally {
        setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
      }
    }

    // Fallback: FileReader readAsDataURL for older/headless environments
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        this.loadImageElement(reader.result as string, layerName)
          .then(resolve)
          .catch(reject);
      };
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });
  }

  /**
   * Helper to load an Image element from a given source URL.
   */
  private static loadImageElement(src: string, name: string): Promise<Layer> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const clamped = clampDimensions(img.width, img.height);
        const layer = new Layer({
          name,
          width: clamped.width,
          height: clamped.height,
        });
        layer.ctx.drawImage(img, 0, 0, clamped.width, clamped.height);
        resolve(layer);
      };
      img.onerror = () => reject(new Error('Failed to decode image data'));
      img.src = src;
    });
  }

  /**
   * Loads an image from a URL, Data URI, or Blob string.
   *
   * Privacy model: the browser first requests the URL directly from its host.
   * If the host blocks CORS, a same-origin `fetch` is attempted. Only when both
   * fail do we consider the third-party proxy, and only with explicit opt-in.
   */
  public static async loadUrlToLayer(
    url: string,
    name: string = 'Sample Layer',
    options: LoadUrlOptions = {}
  ): Promise<Layer> {
    const normalized = ImageLoader.normalizeUrlInput(url);
    if (!normalized) {
      throw new Error('Untrusted image URL protocol: only HTTPS, Data URI, or Blob are supported');
    }
    const trimmed = normalized;

    const tryLoad = (src: string, isCors = true): Promise<Layer> => {
      return new Promise((resolve, reject) => {
        const img = new Image();
        // A Referer pointing at the editor is a common hotlink block; a direct
        // visit to the same image sends none.
        img.referrerPolicy = 'no-referrer';
        if (isCors && !src.startsWith('data:') && !src.startsWith('blob:')) {
          img.crossOrigin = 'anonymous';
        }
        img.onload = () => {
          const clamped = clampDimensions(img.width, img.height);
          const layer = new Layer({
            name,
            width: clamped.width,
            height: clamped.height,
          });

          layer.ctx.drawImage(img, 0, 0, clamped.width, clamped.height);
          resolve(layer);
        };
        img.onerror = () => reject(new Error('Failed to load image'));
        img.src = src;
      });
    };

    // 1. Direct attempt (browser -> image host, no third party involved)
    try {
      return await tryLoad(trimmed, true);
    } catch {
      // 2. Direct fetch from the origin host
      if (/^https?:/i.test(trimmed)) {
        try {
          const resp = await fetch(trimmed, {
            mode: 'cors',
            credentials: 'omit',
            referrerPolicy: 'no-referrer',
          });
          if (resp.ok) {
            const blob = await resp.blob();
            const objUrl = URL.createObjectURL(blob);
            try {
              return await tryLoad(objUrl, false);
            } finally {
              URL.revokeObjectURL(objUrl);
            }
          }
        } catch {
          // Fall through to the same-origin relay below
        }

        // 3. Same-origin relay on our own domain (/api/proxy). The image URL
        //    leaves the browser to our own server only — no third party.
        const relay = ImageLoader.relayEndpoint();
        if (relay) {
          try {
            const resp = await fetch(`${relay}?url=${encodeURIComponent(trimmed)}`, {
              credentials: 'omit',
              referrerPolicy: 'no-referrer',
            });
            if (resp.ok) {
              const blob = await resp.blob();
              if (blob.size > MAX_FILE_SIZE_BYTES) {
                throw new Error(
                  `Image size (${(blob.size / (1024 * 1024)).toFixed(1)} MB) exceeds the 50 MB limit`
                );
              }
              const objUrl = URL.createObjectURL(blob);
              try {
                return await tryLoad(objUrl, false);
              } finally {
                URL.revokeObjectURL(objUrl);
              }
            }

            // Semantic failures (bad link, not an image, too big) cannot be
            // rescued by any proxy — surface them instead of asking for consent.
            if ([400, 404, 413, 415].includes(resp.status)) {
              let message = '';
              try {
                const parsed = (await resp.json()) as { error?: string };
                message = parsed?.error || '';
              } catch {
                message = '';
              }
              throw new Error(message || 'That URL is not a reachable image');
            }
          } catch (err) {
            if (err instanceof Error && /not a reachable image|exceeds|web page|not an image/i.test(err.message)) {
              throw err;
            }
            // Network / relay unavailable (e.g. static hosting) — keep going.
          }
        }

        // 4. Third-party proxy: opt-in only, never silent
        if (!options.allowThirdPartyProxy) {
          throw new ProxyConsentRequiredError(trimmed);
        }

        const clean = trimmed.replace(/^https?:\/\//i, '');
        const proxyUrl = `https://${ProxyConsentRequiredError.PROXY_HOST}/?url=${encodeURIComponent(clean)}`;
        try {
          return await tryLoad(proxyUrl, true);
        } catch {
          // The proxy can also transcode, which rescues formats the browser
          // itself cannot decode (HEIC, some AVIF) and awkward colour profiles.
          try {
            return await tryLoad(`${proxyUrl}&output=jpg&q=92`, true);
          } catch {
            throw new Error('Could not load image through the proxy: the host rejected the request.');
          }
        }
      }

      throw new Error(
        'Could not load image: the host blocked access (CORS policy). You can copy the image and paste it with Ctrl+V, or save it and use "Open from Computer".'
      );
    }
  }
}
