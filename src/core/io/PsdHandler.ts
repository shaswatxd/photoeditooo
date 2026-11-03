import { readPsd, writePsd, Psd } from 'ag-psd';
import { Layer } from '../Layer';
import { BlendMode } from '../../types/editor';

export class PsdHandler {
  /**
   * Imports a PSD ArrayBuffer and produces document dimensions and Layer instances.
   */
  public static async parsePsd(
    buffer: ArrayBuffer
  ): Promise<{ width: number; height: number; layers: Layer[] }> {
    const psd: Psd = readPsd(buffer);
    const width = psd.width;
    const height = psd.height;
    const layers: Layer[] = [];

    if (psd.children && psd.children.length > 0) {
      for (const child of psd.children) {
        const layerWidth = child.right !== undefined && child.left !== undefined ? child.right - child.left : width;
        const layerHeight = child.bottom !== undefined && child.top !== undefined ? child.bottom - child.top : height;

        const layer = new Layer({
          name: child.name || 'PSD Layer',
          width: Math.max(1, layerWidth),
          height: Math.max(1, layerHeight),
          x: child.left || 0,
          y: child.top || 0,
          visible: !child.hidden,
          opacity: child.opacity !== undefined ? child.opacity : 1.0,
          blendMode: (child.blendMode as BlendMode) || 'source-over',
        });

        if (child.canvas) {
          layer.ctx.drawImage(child.canvas as any, 0, 0);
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
      layer.ctx.drawImage(psd.canvas as any, 0, 0);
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
    const link = document.createElement('a');
    link.download = `${name}.psd`;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
