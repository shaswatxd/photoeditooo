import { Layer } from '../Layer';
import { Compositor } from '../Compositor';
import { createCanvas, sanitizeFilename } from '../../utils/canvasHelper';

export type ExportFormat = 'png' | 'jpeg' | 'webp';

export class ImageExporter {
  public static getMimeType(format: ExportFormat): string {
    switch (format) {
      case 'jpeg':
        return 'image/jpeg';
      case 'webp':
        return 'image/webp';
      case 'png':
      default:
        return 'image/png';
    }
  }

  /**
   * Generates a data URL of the composite canvas.
   */
  public static exportToDataUrl(
    layers: Layer[],
    width: number,
    height: number,
    format: ExportFormat = 'png',
    quality: number = 0.92
  ): string {
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';

    // If exporting JPEG, fill background with white (since JPEG has no alpha)
    if (format === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }

    Compositor.compositeLayers(layers, ctx, width, height);
    return canvas.toDataURL(this.getMimeType(format), quality);
  }

  /**
   * Triggers browser download of the composite image.
   */
  public static downloadImage(
    layers: Layer[],
    width: number,
    height: number,
    filename: string = 'export',
    format: ExportFormat = 'png'
  ): void {
    const dataUrl = this.exportToDataUrl(layers, width, height, format);
    if (!dataUrl) return;

    const safeName = sanitizeFilename(filename, 'photoeditooo-export');
    const link = document.createElement('a');
    link.download = `${safeName}.${format === 'jpeg' ? 'jpg' : format}`;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
