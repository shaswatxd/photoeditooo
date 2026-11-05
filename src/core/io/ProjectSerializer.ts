import { Layer } from '../Layer';
import { BlendMode, LayerType, TextData, LayerStyles, LayerColorLabel } from '../../types/editor';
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
  type?: LayerType;
  textData?: TextData;
  styles?: LayerStyles;
  clippingMask?: boolean;
  colorLabel?: LayerColorLabel;
  dataUrl?: string;
}

export interface SerializedProject {
  name: string;
  width: number;
  height: number;
  layers: SerializedLayer[];
  version: string;
}

export const SUPPORTED_BLEND_MODES: readonly BlendMode[] = [
  'source-over',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
];

const SAFE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PROJECT_LAYERS = 100;
const MAX_AGGREGATE_PIXELS = 64_000_000;
const SUPPORTED_MAJOR_VERSION = 1;

export class ProjectSerializer {
  public static parseOpacity(val: unknown): number {
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Math.max(0, Math.min(1, val));
    }
    if (typeof val === 'string') {
      const parsed = parseFloat(val);
      if (Number.isFinite(parsed)) {
        return Math.max(0, Math.min(1, parsed));
      }
    }
    return 1.0;
  }

  public static validateBlendMode(mode: unknown): BlendMode {
    if (typeof mode === 'string' && (SUPPORTED_BLEND_MODES as readonly string[]).includes(mode)) {
      return mode as BlendMode;
    }
    return 'source-over';
  }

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
        opacity: Math.max(0, Math.min(1, layer.opacity)),
        blendMode: this.validateBlendMode(layer.blendMode),
        x: layer.x,
        y: layer.y,
        type: layer.type,
        textData: layer.textData ? JSON.parse(JSON.stringify(layer.textData)) : undefined,
        styles: layer.styles ? JSON.parse(JSON.stringify(layer.styles)) : undefined,
        clippingMask: layer.clippingMask,
        colorLabel: layer.colorLabel,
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

    // Supported version validation
    if (data.version && typeof data.version === 'string') {
      const major = parseInt(data.version.split('.')[0], 10);
      if (Number.isFinite(major) && major > SUPPORTED_MAJOR_VERSION) {
        throw new Error(
          `Unsupported project version: ${data.version} (maximum supported version: ${SUPPORTED_MAJOR_VERSION}.x)`
        );
      }
    }

    const { width: docW, height: docH } = clampDimensions(
      typeof data.width === 'number' && Number.isFinite(data.width) ? data.width : 1280,
      typeof data.height === 'number' && Number.isFinite(data.height) ? data.height : 720
    );

    if (data.layers.length > MAX_PROJECT_LAYERS) {
      throw new Error(
        `Project exceeds maximum layer limit of ${MAX_PROJECT_LAYERS} layers (found ${data.layers.length})`
      );
    }

    const loadedLayers: Layer[] = [];
    let totalPixelAllocation = 0;

    for (let i = 0; i < data.layers.length; i++) {
      const sLayer = data.layers[i];
      if (!sLayer || typeof sLayer !== 'object') continue;

      const layerRawW =
        typeof sLayer.width === 'number' && Number.isFinite(sLayer.width) ? sLayer.width : docW;
      const layerRawH =
        typeof sLayer.height === 'number' && Number.isFinite(sLayer.height) ? sLayer.height : docH;
      const { width: layerW, height: layerH } = clampDimensions(layerRawW, layerRawH);

      totalPixelAllocation += layerW * layerH;
      if (totalPixelAllocation > MAX_AGGREGATE_PIXELS) {
        throw new Error(
          `Project pixel allocation exceeds memory budget (${totalPixelAllocation.toLocaleString()} > ${MAX_AGGREGATE_PIXELS.toLocaleString()} pixels)`
        );
      }

      const layer = new Layer({
        name: String(sLayer.name || `Layer ${i + 1}`).slice(0, 100),
        width: layerW,
        height: layerH,
        visible: Boolean(sLayer.visible ?? true),
        locked: Boolean(sLayer.locked ?? false),
        opacity: this.parseOpacity(sLayer.opacity),
        blendMode: this.validateBlendMode(sLayer.blendMode),
        x: Math.max(-16384, Math.min(16384, Number(sLayer.x) || 0)),
        y: Math.max(-16384, Math.min(16384, Number(sLayer.y) || 0)),
        type: sLayer.type,
        textData: sLayer.textData,
        styles: sLayer.styles,
        clippingMask: Boolean(sLayer.clippingMask),
        colorLabel: sLayer.colorLabel || 'none',
      });

      // Strictly allow ONLY verified base64 raster data URIs; reject session blob: URLs
      if (typeof sLayer.dataUrl === 'string') {
        if (sLayer.dataUrl.startsWith('blob:')) {
          throw new Error(
            `Invalid project payload in layer "${layer.name}": session-scoped blob URLs cannot be restored`
          );
        }

        if (!SAFE_DATA_URL_REGEX.test(sLayer.dataUrl)) {
          throw new Error(
            `Invalid project payload in layer "${layer.name}": malformed or unsupported base64 data URL`
          );
        }

        if (typeof Image !== 'undefined') {
          await new Promise<void>((resolve, reject) => {
            const img = new Image();
            img.onload = () => {
              try {
                layer.ctx.drawImage(img, 0, 0);
                resolve();
              } catch (drawErr: any) {
                reject(
                  new Error(
                    `Failed to render image on layer "${layer.name}": ${drawErr?.message || 'Draw error'}`
                  )
                );
              }
            };
            img.onerror = () => {
              reject(new Error(`Failed to decode embedded image data on layer "${layer.name}"`));
            };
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
      layers:
        loadedLayers.length > 0
          ? loadedLayers
          : [new Layer({ name: 'Background', width: docW, height: docH })],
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
