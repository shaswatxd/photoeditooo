import { Layer } from '../Layer';
import { clampDimensions, MAX_FILE_SIZE_BYTES } from '../../utils/canvasHelper';

export class ImageLoader {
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
      try {
        const bitmap = await createImageBitmap(file);
        const clamped = clampDimensions(bitmap.width, bitmap.height);
        const layer = new Layer({
          name: layerName,
          width: clamped.width,
          height: clamped.height,
        });
        layer.ctx.drawImage(bitmap, 0, 0, clamped.width, clamped.height);
        bitmap.close();
        return layer;
      } catch {
        // Fallback to object URL / Image element if createImageBitmap fails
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
   * Loads an image from a URL, Data URI, or Blob string with automatic CORS proxy fallback.
   */
  public static async loadUrlToLayer(url: string, name: string = 'Sample Layer'): Promise<Layer> {
    const trimmed = url.trim();
    if (!/^(https?:|data:image\/|blob:)/i.test(trimmed)) {
      throw new Error('Untrusted image URL protocol: only HTTPS, Data URI, or Blob are supported');
    }

    const tryLoad = (src: string, isCors = true): Promise<Layer> => {
      return new Promise((resolve, reject) => {
        const img = new Image();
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

    // 1. Direct attempt
    try {
      return await tryLoad(trimmed, true);
    } catch {
      // 2. If direct load failed and it's HTTP/HTTPS, route through Cloudflare image proxy (strips CORS)
      if (/^https?:/i.test(trimmed)) {
        try {
          const clean = trimmed.replace(/^https?:\/\//i, '');
          const proxyUrl = `https://images.weserv.nl/?url=${encodeURIComponent(clean)}`;
          return await tryLoad(proxyUrl, true);
        } catch {
          // 3. Last fallback: try fetch blob
          try {
            const resp = await fetch(trimmed, { mode: 'cors' });
            if (resp.ok) {
              const blob = await resp.blob();
              const objUrl = URL.createObjectURL(blob);
              try {
                const layer = await tryLoad(objUrl, false);
                return layer;
              } finally {
                URL.revokeObjectURL(objUrl);
              }
            }
          } catch {
            // Ignore and fall through to clear user error
          }
        }
      }

      throw new Error('Could not load image: Host blocked access (CORS policy). You can copy the image and paste it directly with Ctrl+V, or save it and use "Open from Computer".');
    }
  }
}
