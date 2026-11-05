import { readPsd, writePsd, Psd, Layer as AgPsdLayer, BlendMode as AgBlendMode, initializeCanvas } from 'ag-psd';
import { Layer } from '../Layer';
import { BlendMode } from '../../types/editor';
import { clampDimensions, sanitizeFilename, createCanvas, MAX_PSD_FILE_SIZE_BYTES } from '../../utils/canvasHelper';

// Initialize ag-psd canvas factory for headless environments
try {
  initializeCanvas((w: number, h: number) => createCanvas(w, h) as any);
} catch {}

const MAX_PSD_LAYERS = 100;

/**
 * Converts internal Canvas 2D blendMode string into Photoshop/ag-psd compatible blend mode.
 */
export function canvasToPsdBlendMode(mode: BlendMode): AgBlendMode {
  switch (mode) {
    case 'color-dodge':
      return 'color dodge';
    case 'color-burn':
      return 'color burn';
    case 'hard-light':
      return 'hard light';
    case 'soft-light':
      return 'soft light';
    case 'source-over':
      return 'normal';
    case 'multiply':
    case 'screen':
    case 'overlay':
    case 'darken':
    case 'lighten':
    case 'difference':
    case 'exclusion':
      return mode;
    default:
      return 'normal';
  }
}

/**
 * Converts Photoshop/ag-psd blendMode string into internal Canvas 2D blendMode.
 */
export function psdToCanvasBlendMode(mode?: string): BlendMode {
  if (!mode) return 'source-over';
  switch (mode) {
    case 'normal':
    case 'pass through':
      return 'source-over';
    case 'color dodge':
      return 'color-dodge';
    case 'color burn':
      return 'color-burn';
    case 'hard light':
      return 'hard-light';
    case 'soft light':
      return 'soft-light';
    case 'multiply':
    case 'screen':
    case 'overlay':
    case 'darken':
    case 'lighten':
    case 'difference':
    case 'exclusion':
      return mode;
    default:
      return 'source-over';
  }
}

/**
 * Recursively extracts and flattens nested group hierarchies into editor raster layers.
 */
function extractLayersRecursive(
  children: AgPsdLayer[],
  docW: number,
  docH: number,
  prefix = ''
): Layer[] {
  const result: Layer[] = [];

  for (const child of children) {
    if (result.length >= MAX_PSD_LAYERS) break;

    const fullName = prefix
      ? `${prefix} / ${child.name || 'Layer'}`
      : child.name || 'PSD Layer';

    // If layer has nested child layers (Layer Group / Folder)
    if (child.children && child.children.length > 0) {
      const nested = extractLayersRecursive(child.children, docW, docH, fullName);
      result.push(...nested);
    } else {
      // Normal raster layer
      const rawW =
        child.right !== undefined && child.left !== undefined
          ? child.right - child.left
          : docW;
      const rawH =
        child.bottom !== undefined && child.top !== undefined
          ? child.bottom - child.top
          : docH;
      const { width: layerWidth, height: layerHeight } = clampDimensions(rawW, rawH);

      const layer = new Layer({
        name: fullName.slice(0, 100),
        width: layerWidth,
        height: layerHeight,
        x: Math.max(-16384, Math.min(16384, child.left || 0)),
        y: Math.max(-16384, Math.min(16384, child.top || 0)),
        visible: !child.hidden,
        opacity:
          typeof child.opacity === 'number' && Number.isFinite(child.opacity)
            ? Math.max(0, Math.min(1, child.opacity))
            : 1.0,
        blendMode: psdToCanvasBlendMode(child.blendMode),
      });

      if (child.text && typeof child.text.text === 'string') {
        layer.type = 'text';
        layer.textData = {
          text: child.text.text,
          fontSize: 36,
          fontFamily: 'Arial, sans-serif',
          color: '#ffffff',
        };
      }

      if (child.canvas) {
        try {
          layer.ctx.drawImage(child.canvas as any, 0, 0);
        } catch {
          // Fallback in headless environments
        }
      }

      result.push(layer);
    }
  }

  return result;
}

export class PsdHandler {
  /**
   * Imports a PSD ArrayBuffer and produces document dimensions and Layer instances.
   */
  public static async parsePsd(
    input: ArrayBuffer | ArrayBufferView
  ): Promise<{ width: number; height: number; layers: Layer[] }> {
    const buffer = ArrayBuffer.isView(input)
      ? (input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength) as ArrayBuffer)
      : input;

    if (!buffer || buffer.byteLength < 26) {
      throw new Error('Invalid PSD file: buffer is truncated or smaller than valid Photoshop header');
    }

    if (buffer.byteLength > MAX_PSD_FILE_SIZE_BYTES) {
      throw new Error(
        `PSD file size (${(buffer.byteLength / (1024 * 1024)).toFixed(1)} MB) exceeds maximum supported limit of 100 MB`
      );
    }

    // Verify 4-byte PSD signature '8BPS'
    const view = new DataView(buffer);
    const sig = String.fromCharCode(
      view.getUint8(0),
      view.getUint8(1),
      view.getUint8(2),
      view.getUint8(3)
    );
    if (sig !== '8BPS') {
      throw new Error(`Invalid PSD file signature "${sig}" (expected "8BPS")`);
    }

    let psd: Psd;
    try {
      psd = readPsd(buffer, { skipThumbnail: true });
    } catch (err: any) {
      throw new Error(`Failed to parse PSD document: ${err?.message || 'Corrupted binary data'}`);
    }

    const { width, height } = clampDimensions(psd.width || 1280, psd.height || 720);
    let layers: Layer[] = [];

    if (psd.children && psd.children.length > 0) {
      layers = extractLayersRecursive(psd.children, width, height);
    } else if (psd.canvas) {
      // Single flattened composite layer fallback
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
    const psdChildren: AgPsdLayer[] = layers.map((layer) => ({
      name: layer.name,
      left: layer.x,
      top: layer.y,
      right: layer.x + layer.width,
      bottom: layer.y + layer.height,
      opacity: layer.opacity,
      hidden: !layer.visible,
      blendMode: canvasToPsdBlendMode(layer.blendMode),
      canvas: layer.canvas as any,
      text: layer.type === 'text' && layer.textData ? { text: layer.textData.text } : undefined,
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
