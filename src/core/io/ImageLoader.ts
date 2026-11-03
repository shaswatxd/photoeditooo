import { Layer } from '../Layer';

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
          const layer = new Layer({
            name: layerName,
            width: img.width,
            height: img.height,
          });

          layer.ctx.drawImage(img, 0, 0);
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
   * Loads an image from a URL or Base64 string.
   */
  public static async loadUrlToLayer(url: string, name: string = 'Sample Layer'): Promise<Layer> {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const layer = new Layer({
          name,
          width: img.width,
          height: img.height,
        });

        layer.ctx.drawImage(img, 0, 0);
        resolve(layer);
      };
      img.onerror = () => reject(new Error('Failed to load image from URL'));
      img.src = url;
    });
  }
}
