import { Layer } from '../Layer';
import { clampDimensions, MAX_FILE_SIZE_BYTES } from '../../utils/canvasHelper';
import { normalizeUrlInput } from './urlInput';
import { convertHeicToPng, decodeTiff, sniffExtraFormat, type ExtraImageFormat } from './imageFormats';
import { extractRawPreview, rawOrientation } from './rawImport';
import { rememberRawSource } from './rawSources';

/**
 * Loads a remote image without ever forwarding its URL to a third party.
 *
 * The browser is asked for the URL directly, then through a CORS `fetch`, and
 * finally through the editor's own same-origin relay (`/api/proxy`) when the
 * deployment provides one. There is no third-party image proxy: if a host
 * blocks every one of those, the user is told so and can paste the image or
 * open the saved file instead.
 */
/** Raised when the relay answers with a specific, human-readable reason. */
class RelayRejection extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'RelayRejection';
  }
}

/** True when a URL points at a page rather than an image file. */
function looksLikePage(url: string): boolean {
  try {
    const { pathname } = new URL(url);
    if (!pathname || pathname === '/' || pathname.endsWith('/')) return true;
    return !/\.(jpe?g|png|gif|webp|avif|bmp|svgz?|tiff?|heic|heif)$/i.test(pathname);
  } catch {
    return false;
  }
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

    const extraFormat = await sniffExtraFormat(file);
    if (extraFormat) return this.loadExtraFormat(file, extraFormat, layerName);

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
   * HEIC and TIFF: Safari decodes both itself, so the browser gets the first try.
   * Elsewhere the matching decoder is downloaded on first use.
   */
  private static async loadExtraFormat(
    file: File | Blob,
    format: ExtraImageFormat,
    layerName: string
  ): Promise<Layer> {
    if (typeof createImageBitmap === 'function') {
      let bitmap: ImageBitmap | null = null;
      try {
        bitmap = await createImageBitmap(file);
        return this.layerFromSource(bitmap, bitmap.width, bitmap.height, layerName);
      } catch {
        // Not supported natively; use the decoder below.
      } finally {
        bitmap?.close?.();
      }
    }

    const label = format === 'heic' ? 'HEIC' : format === 'raw' ? 'RAW' : 'TIFF';
    try {
      if (format === 'heic') {
        const { png } = await convertHeicToPng(file);
        return await this.loadFileToLayer(png, layerName);
      }
      if (format === 'raw') {
        const buffer = await file.arrayBuffer();
        const preview = extractRawPreview(buffer);
        let layer: Layer | null = null;
        if (preview) {
          layer = await this.loadFileToLayer(preview.blob, layerName).catch(() => null);
          if (layer) layer = this.orientLayer(layer, rawOrientation(buffer));
        }
        if (!layer) layer = await this.developRawToLayer(buffer, layerName).catch(() => null);
        if (layer) {
          // Kept so Image > Develop RAW can decode the real sensor data later.
          rememberRawSource(layer.id, new Uint8Array(buffer));
          return layer;
        }
        // Last try: an uncompressed DNG/TIFF RAW the decoder above could not read.
        const pixels = await decodeTiff(buffer);
        const imageData = new ImageData(pixels.rgba, pixels.width, pixels.height);
        const clamped = clampDimensions(pixels.width, pixels.height);
        let tiffLayer: Layer;
        if (clamped.width === pixels.width && clamped.height === pixels.height) {
          tiffLayer = new Layer({ name: layerName, width: pixels.width, height: pixels.height });
          tiffLayer.ctx.putImageData(imageData, 0, 0);
        } else {
          const bitmap = await createImageBitmap(imageData);
          try {
            tiffLayer = this.layerFromSource(bitmap, pixels.width, pixels.height, layerName);
          } finally {
            bitmap.close?.();
          }
        }
        rememberRawSource(tiffLayer.id, new Uint8Array(buffer));
        return tiffLayer;
      }
      const pixels = await decodeTiff(await file.arrayBuffer());
      const imageData = new ImageData(pixels.rgba, pixels.width, pixels.height);
      const clamped = clampDimensions(pixels.width, pixels.height);
      if (clamped.width === pixels.width && clamped.height === pixels.height) {
        const layer = new Layer({ name: layerName, width: pixels.width, height: pixels.height });
        layer.ctx.putImageData(imageData, 0, 0);
        return layer;
      }
      const bitmap = await createImageBitmap(imageData);
      try {
        return this.layerFromSource(bitmap, pixels.width, pixels.height, layerName);
      } finally {
        bitmap.close?.();
      }
    } catch (error) {
      const reason = error instanceof Error && error.message ? ` ${error.message}` : '';
      throw new Error(`Could not open this ${label} file.${reason}`.trim(), { cause: error });
    }
  }

  /** Turns a layer upright for an EXIF orientation (3 = 180°, 6 = 90° clockwise, 8 = 90° counterclockwise). */
  private static orientLayer(layer: Layer, orientation: number): Layer {
    if (orientation !== 3 && orientation !== 6 && orientation !== 8) return layer;
    const swap = orientation !== 3;
    const width = swap ? layer.height : layer.width;
    const height = swap ? layer.width : layer.height;
    const turned = new Layer({ name: layer.name, width, height });
    const ctx = turned.ctx;
    ctx.translate(width / 2, height / 2);
    ctx.rotate(orientation === 3 ? Math.PI : orientation === 6 ? Math.PI / 2 : -Math.PI / 2);
    ctx.drawImage(layer.canvas, -layer.width / 2, -layer.height / 2);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    return turned;
  }

  /** Decodes the sensor data with LibRaw when the file has no preview a browser can show. */
  private static async developRawToLayer(buffer: ArrayBuffer, name: string): Promise<Layer> {
    const [{ decodeRaw }, { developRaw, DEFAULT_DEVELOP }] = await Promise.all([
      import('./rawDecode'),
      import('../filters/rawDevelop'),
    ]);
    const raw = await decodeRaw(`open:${name}:${buffer.byteLength}`, new Uint8Array(buffer));
    const imageData = new ImageData(developRaw(raw, raw.gain, DEFAULT_DEVELOP), raw.width, raw.height);
    const bitmap = await createImageBitmap(imageData);
    try {
      return this.layerFromSource(bitmap, raw.width, raw.height, name);
    } finally {
      bitmap.close?.();
    }
  }

  /** Draws a decoded image into a new layer, scaled down to the canvas limit. */
  private static layerFromSource(
    source: CanvasImageSource,
    width: number,
    height: number,
    name: string
  ): Layer {
    const clamped = clampDimensions(width, height);
    const layer = new Layer({ name, width: clamped.width, height: clamped.height });
    layer.ctx.drawImage(source, 0, 0, clamped.width, clamped.height);
    return layer;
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
   * If the host blocks CORS, a same-origin `fetch` is attempted, then the
   * editor's own relay. The URL never leaves this origin.
   */
  public static async loadUrlToLayer(
    url: string,
    name: string = 'Sample Layer'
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
            if (resp.status >= 400) {
              let message = '';
              try {
                const parsed = (await resp.json()) as { error?: string };
                message = parsed?.error || '';
              } catch {
                message = '';
              }
              if (!message && resp.status === 413) {
                message =
                  'Image is larger than the 4.3 MB URL relay limit. Save it and use "Open from computer", or copy-paste with Ctrl+V.';
              }
              throw new RelayRejection(message || `The image relay could not fetch that URL (${resp.status})`);
            }
          } catch (err) {
            if (err instanceof RelayRejection) {
              throw new Error(err.message, { cause: err });
            }
            if (err instanceof Error && /not a reachable image|exceeds|web page|not an image/i.test(err.message)) {
              throw err;
            }
            // Network / relay unavailable (e.g. static hosting) — keep going.
          }
        }

        // No third-party fallback exists: the URL stays between the browser and
        // hosts this app controls.
      }

      throw new Error(
        looksLikePage(trimmed)
          ? 'Could not load image: that link is a web page, not an image file. Open the photo, right-click it and choose "Copy image address", then paste that direct image link — or save the file and use "Open from computer".'
          : 'Could not load image: the host blocked access (CORS policy). Copy the image and paste it with Ctrl+V, save it and use "Open from computer", or use a direct image URL that the browser can open on its own.'
      );
    }
  }
}
