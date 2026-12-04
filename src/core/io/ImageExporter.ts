import { Layer } from '../Layer';
import { Compositor } from '../Compositor';
import { createCanvas, sanitizeFilename } from '../../utils/canvasHelper';
import { ExportPreset, fitInside, fillCrop, presetSlug } from './exportPresets';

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
   * Renders the document into a preset canvas: the composite is scaled to fit
   * and centred, so nothing is cropped and the aspect ratio never distorts.
   */
  public static renderPresetCanvas(
    layers: Layer[],
    docWidth: number,
    docHeight: number,
    preset: ExportPreset,
    format: ExportFormat = 'png',
    mode: 'fit' | 'fill' = 'fit'
  ): HTMLCanvasElement | null {
    const target = createCanvas(preset.width, preset.height);
    const ctx = target.getContext('2d');
    if (!ctx) return null;

    if (format === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, preset.width, preset.height);
    }

    const source = createCanvas(docWidth, docHeight);
    const sourceCtx = source.getContext('2d');
    if (!sourceCtx) return null;
    Compositor.compositeLayers(layers, sourceCtx, docWidth, docHeight);

    const fit = (mode === 'fill' ? fillCrop : fitInside)(docWidth, docHeight, preset);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    try {
      ctx.drawImage(source, 0, 0, docWidth, docHeight, fit.x, fit.y, fit.width, fit.height);
    } catch {
      return null;
    }

    return target;
  }

  /** Composites the document into a preset size and returns the encoded bytes. */
  public static async exportPresetToBlob(
    layers: Layer[],
    docWidth: number,
    docHeight: number,
    preset: ExportPreset,
    format: ExportFormat = 'png',
    quality: number = 0.92,
    mode: 'fit' | 'fill' = 'fit'
  ): Promise<Blob | null> {
    const canvas = this.renderPresetCanvas(layers, docWidth, docHeight, preset, format, mode);
    if (!canvas) return null;

    if (typeof canvas.toBlob === 'function') {
      return new Promise<Blob | null>((resolve) => {
        canvas.toBlob((blob) => resolve(blob), this.getMimeType(format), quality);
      });
    }
    return null;
  }

  /** Encodes one preset and downloads it as `<name>-<preset>.png|jpg`. */
  public static async downloadPreset(
    layers: Layer[],
    docWidth: number,
    docHeight: number,
    preset: ExportPreset,
    baseName: string,
    format: ExportFormat = 'png',
    mode: 'fit' | 'fill' = 'fit'
  ): Promise<boolean> {
    const blob = await this.exportPresetToBlob(layers, docWidth, docHeight, preset, format, 0.92, mode);
    if (!blob) return false;

    const safeName = sanitizeFilename(baseName, 'photoeditooo-export');
    const ext = format === 'jpeg' ? 'jpg' : format;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.download = `${safeName}-${presetSlug(preset)}.${ext}`;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {}
    }, 1000);
    return true;
  }

  /**
   * Generates a Blob of the composite canvas.
   */
  public static async exportToBlob(
    layers: Layer[],
    width: number,
    height: number,
    format: ExportFormat = 'png',
    quality: number = 0.92
  ): Promise<Blob | null> {
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    // If exporting JPEG, fill background with white (since JPEG has no alpha)
    if (format === 'jpeg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, width, height);
    }

    Compositor.compositeLayers(layers, ctx, width, height);

    if (typeof canvas.toBlob === 'function') {
      return new Promise<Blob | null>((resolve) => {
        canvas.toBlob(
          (blob) => resolve(blob),
          this.getMimeType(format),
          quality
        );
      });
    }

    // Safe fallback if toBlob is unavailable (e.g., mock or older headless environment)
    if (typeof canvas.toDataURL === 'function') {
      try {
        const dataUrl = canvas.toDataURL(this.getMimeType(format), quality);
        if (!dataUrl) return null;
        if (typeof fetch === 'function') {
          const res = await fetch(dataUrl);
          return await res.blob();
        }
      } catch {
        return null;
      }
    }

    return null;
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
    return canvas.toDataURL ? canvas.toDataURL(this.getMimeType(format), quality) : '';
  }

  /**
   * Triggers browser download of the composite image using Blob & URL.createObjectURL.
   * Falls back safely to dataURL if Blob is unavailable.
   */
  public static async downloadImage(
    layers: Layer[],
    width: number,
    height: number,
    filename: string = 'export',
    format: ExportFormat = 'png'
  ): Promise<void> {
    const safeName = sanitizeFilename(filename, 'photoeditooo-export');
    const ext = format === 'jpeg' ? 'jpg' : format;
    const downloadFilename = `${safeName}.${ext}`;

    const blob = await this.exportToBlob(layers, width, height, format);
    if (blob && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = downloadFilename;
      link.href = objectUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => {
        try {
          URL.revokeObjectURL(objectUrl);
        } catch {}
      }, 1000);
      return;
    }

    // Fallback: use dataURL if blob creation failed
    const dataUrl = this.exportToDataUrl(layers, width, height, format);
    if (!dataUrl) return;

    const link = document.createElement('a');
    link.download = downloadFilename;
    link.href = dataUrl;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
}
