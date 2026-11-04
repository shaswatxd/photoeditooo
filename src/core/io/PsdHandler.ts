import { readPsd, writePsd, Psd } from 'ag-psd';
import { Layer } from '../Layer';
import { BlendMode } from '../../types/editor';
import { clampDimensions, sanitizeFilename } from '../../utils/canvasHelper';

export class PsdHandler {
  /**
   * Imports a PSD ArrayBuffer and produces document dimensions and Layer instances.
   */
  public static async parsePsd(
    buffer: ArrayBuffer
  ): Promise<{ width: number; height: number; layers: Layer[] }> {
    const psd: Psd = readPsd(buffer);
    const { width, height } = clampDimensions(psd.width || 1280, psd.height || 720);
    const layers: Layer[] = [];
    const MAX_PSD_LAYERS = 100;

    if (psd.children && psd.children.length > 0) {
      const childCount = Math.min(psd.children.length, MAX_PSD_LAYERS);
      for (let i = 0; i < childCount; i++) {
        const child = psd.children[i];
        const rawW = child.right !== undefined && child.left !== undefined ? child.right - child.left : width;
        const rawH = child.bottom !== undefined && child.top !== undefined ? child.bottom - child.top : height;
        const { width: layerWidth, height: layerHeight } = clampDimensions(rawW, rawH);

        const layer = new Layer({
          name: String(child.name || 'PSD Layer').slice(0, 100),
          width: layerWidth,
          height: layerHeight,
          x: Math.max(-16384, Math.min(16384, child.left || 0)),
          y: Math.max(-16384, Math.min(16384, child.top || 0)),
          visible: !child.hidden,
          opacity: child.opacity !== undefined ? Math.max(0, Math.min(1, child.opacity)) : 1.0,
          blendMode: (child.blendMode as BlendMode) || 'source-over',
        });

        if (child.canvas) {
          try {
            layer.ctx.drawImage(child.canvas as any, 0, 0);
          } catch {
            // Safe fallback
          }
        }

        layers.push(layer);
      }
    } else if (psd.canvas) {
      // Single flattened layer fallback
      const layer = new Layer({
        name: 'Background',
        width,
        height,
      });
      try {
        layer.ctx.drawImage(psd.canvas as any, 0, 0);
      } catch {}
      layers.push(layer);
    }

    return {
      width,
      height,
      layers: layers.length > 0 ? layers : [new Layer({ name: 'Background', width, height })],
    };
  }

  /**
   * Exports document layers to a PSD file and initiates browser download.
   */
  public static exportPsd(
    name: string,
    width: number,
    height: number,
    layers: Layer[]
  ): void {
    const psdChildren = layers.map((layer) => ({
      name: layer.name,
      left: layer.x,
      top: layer.y,
      right: layer.x + layer.width,
      bottom: layer.y + layer.height,
      opacity: layer.opacity,
      hidden: !layer.visible,
      canvas: layer.canvas as any,
    }));

    const psd: Psd = {
      width,
      height,
      children: psdChildren,
    };

    const buffer = writePsd(psd);
    const blob = new Blob([buffer], { type: 'image/vnd.adobe.photoshop' });
    const url = URL.createObjectURL(blob);
    const safeName = sanitizeFilename(name, 'photoeditooo-export');
    const link = document.createElement('a');
    link.download = `${safeName}.psd`;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
