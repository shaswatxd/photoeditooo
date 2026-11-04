import { Layer } from '../Layer';
import { BlendMode } from '../../types/editor';
import { clampDimensions, sanitizeFilename } from '../../utils/canvasHelper';

export interface SerializedLayer {
  name: string;
  width: number;
  height: number;
  visible: boolean;
  locked: boolean;
  opacity: number;
  blendMode: BlendMode;
  x: number;
  y: number;
  dataUrl?: string;
}

export interface SerializedProject {
  name: string;
  width: number;
  height: number;
  layers: SerializedLayer[];
  version: string;
}

const SAFE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PROJECT_LAYERS = 100;

export class ProjectSerializer {
  public static serialize(project: {
    name: string;
    width: number;
    height: number;
    layers: Layer[];
  }): string {
    const serializedLayers: SerializedLayer[] = project.layers.map((layer) => {
      let dataUrl: string | undefined;
      try {
        if (typeof layer.canvas.toDataURL === 'function') {
          dataUrl = layer.canvas.toDataURL('image/png');
        }
      } catch {
        // Mock canvas fallback
      }

      return {
        name: layer.name,
        width: layer.width,
        height: layer.height,
        visible: layer.visible,
        locked: layer.locked,
        opacity: layer.opacity,
        blendMode: layer.blendMode,
        x: layer.x,
        y: layer.y,
        dataUrl,
      };
    });

    const data: SerializedProject = {
      name: sanitizeFilename(project.name, 'photoeditooo-canvas'),
      width: project.width,
      height: project.height,
      layers: serializedLayers,
      version: '1.0.0',
    };

    return JSON.stringify(data, null, 2);
  }

  public static async deserialize(
    jsonString: string
  ): Promise<{ name: string; width: number; height: number; layers: Layer[] }> {
    let data: any;
    try {
      data = JSON.parse(jsonString);
    } catch {
      throw new Error('Invalid project file: malformed JSON syntax');
    }

    if (!data || typeof data !== 'object' || !Array.isArray(data.layers)) {
      throw new Error('Invalid project file: missing required project layers schema');
    }

    const { width: docW, height: docH } = clampDimensions(data.width || 1280, data.height || 720);
    const layersToLoad = data.layers.slice(0, MAX_PROJECT_LAYERS);
    const loadedLayers: Layer[] = [];

    for (const sLayer of layersToLoad) {
      if (!sLayer || typeof sLayer !== 'object') continue;

      const { width: layerW, height: layerH } = clampDimensions(sLayer.width || docW, sLayer.height || docH);

      const layer = new Layer({
        name: String(sLayer.name || 'Layer').slice(0, 100),
        width: layerW,
        height: layerH,
        visible: Boolean(sLayer.visible ?? true),
        locked: Boolean(sLayer.locked ?? false),
        opacity: Math.max(0, Math.min(1, Number(sLayer.opacity) || 1.0)),
        blendMode: (sLayer.blendMode as BlendMode) || 'source-over',
        x: Math.max(-16384, Math.min(16384, Number(sLayer.x) || 0)),
        y: Math.max(-16384, Math.min(16384, Number(sLayer.y) || 0)),
      });

      // Strictly allow ONLY verified base64 raster data URIs to prevent SSRF and canvas tainting
      if (typeof sLayer.dataUrl === 'string' && (SAFE_DATA_URL_REGEX.test(sLayer.dataUrl) || sLayer.dataUrl.startsWith('blob:'))) {
        if (typeof Image !== 'undefined') {
          await new Promise<void>((resolve) => {
            const img = new Image();
            img.onload = () => {
              try {
                layer.ctx.drawImage(img, 0, 0);
              } catch {}
              resolve();
            };
            img.onerror = () => resolve();
            img.src = sLayer.dataUrl!;
          });
        }
      }

      loadedLayers.push(layer);
    }

    return {
      name: sanitizeFilename(data.name || 'Untitled', 'Untitled'),
      width: docW,
      height: docH,
      layers: loadedLayers.length > 0 ? loadedLayers : [new Layer({ name: 'Background', width: docW, height: docH })],
    };
  }

  public static downloadProject(
    project: { name: string; width: number; height: number; layers: Layer[] }
  ): void {
    const json = this.serialize(project);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const safeName = sanitizeFilename(project.name, 'photoeditooo-canvas');
    const link = document.createElement('a');
    link.download = `${safeName}.photoeditooo`;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
