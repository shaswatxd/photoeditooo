import { Layer } from '../Layer';
import { clampDimensions } from '../../utils/canvasHelper';

export class ImageLoader {
  /**
   * Loads an image file and converts it into a new Layer.
   */
  public static async loadFileToLayer(file: File | Blob, name?: string): Promise<Layer> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();

      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const layerName = name || (file instanceof File ? file.name.replace(/\.[^/.]+$/, '') : 'Imported Image');
          const clamped = clampDimensions(img.width, img.height);
          const layer = new Layer({
            name: layerName,
            width: clamped.width,
            height: clamped.height,
          });

          layer.ctx.drawImage(img, 0, 0, clamped.width, clamped.height);
          resolve(layer);
        };
        img.onerror = () => reject(new Error('Failed to load image element'));
        img.src = reader.result as string;
      };

      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.readAsDataURL(file);
    });
  }

  /**
   * Loads an image from a safe URL or Base64 string.
   */
  public static async loadUrlToLayer(url: string, name: string = 'Sample Layer'): Promise<Layer> {
    if (!/^(https?:|data:image\/|blob:)/i.test(url)) {
      throw new Error('Untrusted image URL protocol');
    }

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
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
      img.onerror = () => reject(new Error('Failed to load image from URL'));
      img.src = url;
    });
  }
}
