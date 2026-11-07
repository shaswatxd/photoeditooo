import { Layer } from '../Layer';
import { BlendMode, LayerType, TextData, LayerStyles, LayerColorLabel, AdjustmentData, ShapeData } from '../../types/editor';
import { clampDimensions, sanitizeFilename } from '../../utils/canvasHelper';

export interface SerializedLayer {
  id?: string;
  name: string;
  width: number;
  height: number;
  visible: boolean;
  locked: boolean;
  lockTransparent?: boolean;
  lockPixels?: boolean;
  lockPosition?: boolean;
  opacity: number;
  fillOpacity?: number;
  blendMode: BlendMode;
  x: number;
  y: number;
  type?: LayerType;
  textData?: TextData;
  shapeData?: ShapeData;
  styles?: LayerStyles;
  clippingMask?: boolean;
  colorLabel?: LayerColorLabel;
  isGroup?: boolean;
  groupId?: string | null;
  expanded?: boolean;
  maskEnabled?: boolean;
  adjustment?: AdjustmentData;
  dataUrl?: string;
  maskDataUrl?: string;
}

export interface SerializedProject {
  name: string;
  width: number;
  height: number;
  layers: SerializedLayer[];
  version: string;
  activeLayerId?: string;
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
  'hue',
  'saturation',
  'color',
  'luminosity',
];

export const PROJECT_FORMAT_VERSION = '1.3.0';

const SAFE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PROJECT_LAYERS = 100;
const MAX_AGGREGATE_PIXELS = 64_000_000;
const SUPPORTED_MAJOR_VERSION = 1;
const MAX_TEXT_LENGTH = 20_000;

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

  private static sanitizeTextData(value: unknown): TextData | undefined {
    if (!value || typeof value !== 'object') return undefined;
    const raw = value as Record<string, unknown>;
    const text = typeof raw.text === 'string' ? raw.text.slice(0, MAX_TEXT_LENGTH) : '';
    const fontSize =
      typeof raw.fontSize === 'number' && Number.isFinite(raw.fontSize)
        ? Math.max(4, Math.min(1000, raw.fontSize))
        : 32;
    const fontFamily =
      typeof raw.fontFamily === 'string' && raw.fontFamily.trim().length > 0
        ? raw.fontFamily.slice(0, 120)
        : 'Arial, sans-serif';

    return {
      text,
      fontSize,
      fontFamily,
      color: typeof raw.color === 'string' ? raw.color.slice(0, 40) : '#ffffff',
      align:
        raw.align === 'center' || raw.align === 'right' || raw.align === 'left'
          ? raw.align
          : undefined,
      bold: Boolean(raw.bold),
      italic: Boolean(raw.italic),
      lineHeight:
        typeof raw.lineHeight === 'number' && Number.isFinite(raw.lineHeight)
          ? Math.max(1, Math.min(4000, raw.lineHeight))
          : undefined,
      curve:
        typeof raw.curve === 'number' && Number.isFinite(raw.curve)
          ? Math.max(-100, Math.min(100, raw.curve))
          : undefined,
    };
  }

  /** Validates a vector shape definition from a project file. */
  private static sanitizeShapeData(value: unknown): ShapeData | undefined {
    if (!value || typeof value !== 'object') return undefined;
    const raw = value as Record<string, unknown>;
    if (raw.kind !== 'rect' && raw.kind !== 'ellipse') return undefined;

    const clampColor = (v: unknown, fallback: string) =>
      typeof v === 'string' && (v === 'transparent' || /^#[0-9a-fA-F]{3,8}$/.test(v))
        ? v
        : fallback;

    const strokeWidth =
      typeof raw.strokeWidth === 'number' && Number.isFinite(raw.strokeWidth)
        ? Math.max(0, Math.min(500, raw.strokeWidth))
        : 0;
    const cornerRadius =
      typeof raw.cornerRadius === 'number' && Number.isFinite(raw.cornerRadius)
        ? Math.max(0, Math.min(2000, raw.cornerRadius))
        : 0;

    return {
      kind: raw.kind,
      fill: clampColor(raw.fill, '#3b82f6'),
      stroke: clampColor(raw.stroke, 'transparent'),
      strokeWidth,
      cornerRadius,
    };
  }

  /** Encodes a canvas as a data URL, returning undefined in headless environments. */
  private static canvasToDataUrl(canvas: HTMLCanvasElement | null): string | undefined {
    if (!canvas || typeof canvas.toDataURL !== 'function') return undefined;
    try {
      return canvas.toDataURL('image/png');
    } catch {
      return undefined;
    }
  }

  public static serialize(project: {
    name: string;
    width: number;
    height: number;
    layers: Layer[];
    activeLayerId?: string;
  }): string {
    const serializedLayers: SerializedLayer[] = project.layers.map((layer) => ({
      id: layer.id,
      name: layer.name,
      width: layer.width,
      height: layer.height,
      visible: layer.visible,
      locked: layer.locked,
      lockTransparent: layer.lockTransparent,
      lockPixels: layer.lockPixels,
      lockPosition: layer.lockPosition,
      opacity: Math.max(0, Math.min(1, layer.opacity)),
      fillOpacity: Math.max(0, Math.min(1, layer.fillOpacity)),
      blendMode: this.validateBlendMode(layer.blendMode),
      x: layer.x,
      y: layer.y,
      type: layer.type,
      textData: layer.textData ? JSON.parse(JSON.stringify(layer.textData)) : undefined,
      shapeData: layer.shapeData ? { ...layer.shapeData } : undefined,
      styles: layer.styles ? JSON.parse(JSON.stringify(layer.styles)) : undefined,
      clippingMask: layer.clippingMask,
      colorLabel: layer.colorLabel,
      isGroup: layer.isGroup,
      groupId: layer.groupId,
      expanded: layer.expanded,
      maskEnabled: layer.maskEnabled,
      adjustment: layer.adjustment ? JSON.parse(JSON.stringify(layer.adjustment)) : undefined,
      dataUrl: this.canvasToDataUrl(layer.canvas),
      maskDataUrl: this.canvasToDataUrl(layer.maskCanvas),
    }));

    const data: SerializedProject = {
      name: sanitizeFilename(project.name, 'photoeditooo-canvas'),
      width: project.width,
      height: project.height,
      activeLayerId: project.activeLayerId,
      layers: serializedLayers,
      version: PROJECT_FORMAT_VERSION,
    };

    return JSON.stringify(data);
  }

  public static async deserialize(
    jsonString: string
  ): Promise<{ name: string; width: number; height: number; layers: Layer[]; activeLayerId?: string }> {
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
    const usedLayerIds = new Set<string>();
    let totalPixelAllocation = 0;

    for (let i = 0; i < data.layers.length; i++) {
      const sLayer = data.layers[i];
      if (!sLayer || typeof sLayer !== 'object') continue;

      const layerRawW =
        typeof sLayer.width === 'number' && Number.isFinite(sLayer.width) ? sLayer.width : docW;
      const layerRawH =
        typeof sLayer.height === 'number' && Number.isFinite(sLayer.height) ? sLayer.height : docH;
      const { width: layerW, height: layerH } = clampDimensions(layerRawW, layerRawH);

      const hasMask = typeof sLayer.maskDataUrl === 'string';
      totalPixelAllocation += layerW * layerH * (hasMask ? 2 : 1);
      if (totalPixelAllocation > MAX_AGGREGATE_PIXELS) {
        throw new Error(
          `Project pixel allocation exceeds memory budget (${totalPixelAllocation.toLocaleString()} > ${MAX_AGGREGATE_PIXELS.toLocaleString()} pixels)`
        );
      }

      const requestedId =
        typeof sLayer.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(sLayer.id) && !usedLayerIds.has(sLayer.id)
          ? sLayer.id
          : undefined;

      const shapeData = this.sanitizeShapeData(sLayer.shapeData);

      const layer = new Layer({
        id: requestedId,
        name: String(sLayer.name || `Layer ${i + 1}`).slice(0, 100),
        width: layerW,
        height: layerH,
        visible: Boolean(sLayer.visible ?? true),
        locked: Boolean(sLayer.locked ?? false),
        lockTransparent: Boolean(sLayer.lockTransparent ?? false),
        lockPixels: Boolean(sLayer.lockPixels ?? false),
        lockPosition: Boolean(sLayer.lockPosition ?? false),
        opacity: this.parseOpacity(sLayer.opacity),
        fillOpacity: this.parseOpacity(sLayer.fillOpacity ?? 1),
        blendMode: this.validateBlendMode(sLayer.blendMode),
        x: Math.max(-16384, Math.min(16384, Number(sLayer.x) || 0)),
        y: Math.max(-16384, Math.min(16384, Number(sLayer.y) || 0)),
        type: sLayer.type === 'shape' && !shapeData ? 'raster' : sLayer.type,
        textData: this.sanitizeTextData(sLayer.textData),
        shapeData,
        styles: sLayer.styles,
        clippingMask: Boolean(sLayer.clippingMask),
        colorLabel: sLayer.colorLabel || 'none',
        isGroup: Boolean(sLayer.isGroup) || sLayer.type === 'group',
        groupId: typeof sLayer.groupId === 'string' ? sLayer.groupId : null,
        expanded: sLayer.expanded ?? true,
        maskEnabled: sLayer.maskEnabled ?? true,
        adjustment: sLayer.adjustment,
      });

      // Strictly allow ONLY verified base64 raster data URIs; reject session blob: URLs
      await this.restoreCanvas(layer, sLayer.dataUrl, layer.name);
      await this.restoreMask(layer, sLayer.maskDataUrl, sLayer.maskEnabled ?? true);

      usedLayerIds.add(layer.id);
      loadedLayers.push(layer);
    }

    // Drop dangling group references so a corrupted file cannot hide layers.
    const validIds = new Set(loadedLayers.map((l) => l.id));
    for (const layer of loadedLayers) {
      if (layer.groupId && !validIds.has(layer.groupId)) {
        layer.groupId = null;
      }
    }

    return {
      name: sanitizeFilename(data.name || 'Untitled', 'Untitled'),
      width: docW,
      height: docH,
      layers:
        loadedLayers.length > 0
          ? loadedLayers
          : [new Layer({ name: 'Background', width: docW, height: docH })],
      activeLayerId:
        typeof data.activeLayerId === 'string' && validIds.has(data.activeLayerId)
          ? data.activeLayerId
          : undefined,
    };
  }

  private static async restoreCanvas(
    layer: Layer,
    dataUrl: unknown,
    label: string
  ): Promise<void> {
    if (typeof dataUrl !== 'string') return;

    if (dataUrl.startsWith('blob:')) {
      throw new Error(
        `Invalid project payload in layer "${label}": session-scoped blob URLs cannot be restored`
      );
    }

    if (!SAFE_DATA_URL_REGEX.test(dataUrl)) {
      throw new Error(
        `Invalid project payload in layer "${label}": malformed or unsupported base64 data URL`
      );
    }

    if (typeof Image === 'undefined') return;

    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          layer.ctx.drawImage(img, 0, 0);
          resolve();
        } catch (drawErr: any) {
          reject(
            new Error(
              `Failed to render image on layer "${label}": ${drawErr?.message || 'Draw error'}`
            )
          );
        }
      };
      img.onerror = () => {
        reject(new Error(`Failed to decode embedded image data on layer "${label}"`));
      };
      img.src = dataUrl;
    });
  }

  private static async restoreMask(
    layer: Layer,
    maskDataUrl: unknown,
    maskEnabled: boolean
  ): Promise<void> {
    if (typeof maskDataUrl !== 'string') return;

    if (maskDataUrl.startsWith('blob:') || !SAFE_DATA_URL_REGEX.test(maskDataUrl)) {
      throw new Error(`Invalid project payload in layer "${layer.name}": malformed mask data URL`);
    }

    layer.addMask(true);
    // addMask() enables the mask and switches the paint target; restore the
    // saved state so a disabled mask does not silently become active.
    layer.maskEnabled = maskEnabled;
    layer.editingTarget = 'layer';
    if (!layer.maskCtx || typeof Image === 'undefined') return;

    await new Promise<void>((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          layer.maskCtx?.clearRect(0, 0, layer.width, layer.height);
          layer.maskCtx?.drawImage(img, 0, 0, layer.width, layer.height);
          resolve();
        } catch (err: any) {
          reject(new Error(`Failed to decode layer mask: ${err?.message || 'Draw error'}`));
        }
      };
      img.onerror = () => reject(new Error(`Failed to decode embedded layer mask on "${layer.name}"`));
      img.src = maskDataUrl;
    });

    layer.invalidateRenderCache();
  }

  public static downloadProject(project: {
    name: string;
    width: number;
    height: number;
    layers: Layer[];
    activeLayerId?: string;
  }): void {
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
