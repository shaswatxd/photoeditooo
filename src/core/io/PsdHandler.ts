import { writePsd, Psd, Layer as AgPsdLayer, BlendMode as AgBlendMode, initializeCanvas } from 'ag-psd';
import { Layer } from '../Layer';
import { BlendMode, LayerStyles } from '../../types/editor';
import { clampDimensions, sanitizeFilename, createCanvas, MAX_PSD_FILE_SIZE_BYTES } from '../../utils/canvasHelper';
import { toPsdAdjustment, fromPsdAdjustment } from './psdAdjustments';
import { textDataFromPsd, measureTextBlock } from './psdText';
import { toPsdEffects, toPsdText, isPlainText, textStylesAsEffects } from './psdExportMeta';
import { fromPsdEffects } from './psdImportEffects';
import { psdWorkerRunner } from '../workers/PsdWorkerRunner';

function putImageDataOntoContext(
  ctx: CanvasRenderingContext2D,
  imageData: { width: number; height: number; data: Uint8ClampedArray | Uint8Array },
  dx = 0,
  dy = 0
): void {
  const rgba =
    imageData.data instanceof Uint8ClampedArray
      ? imageData.data
      : new Uint8ClampedArray(imageData.data.buffer, imageData.data.byteOffset, imageData.data.byteLength);
  if (typeof ctx.createImageData === 'function') {
    const target = ctx.createImageData(imageData.width, imageData.height);
    target.data.set(rgba);
    ctx.putImageData(target, dx, dy);
  } else {
    ctx.putImageData(
      { width: imageData.width, height: imageData.height, data: rgba } as unknown as ImageData,
      dx,
      dy
    );
  }
}

function extractCanvasImageData(
  canvas: HTMLCanvasElement
): { width: number; height: number; data: Uint8ClampedArray } | null {
  try {
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    const raw = ctx.getImageData(0, 0, canvas.width, canvas.height);
    return {
      width: raw.width,
      height: raw.height,
      data: new Uint8ClampedArray(raw.data),
    };
  } catch {
    return null;
  }
}

// Initialize ag-psd canvas factory for headless environments
try {
  initializeCanvas((w: number, h: number) => createCanvas(w, h));
} catch {}

const MAX_PSD_LAYERS = 100;
const MAX_PSD_DEPTH = 16;

export interface PsdImportResult {
  width: number;
  height: number;
  layers: Layer[];
  /** Human readable limitations of the import (nothing is dropped silently). */
  warnings: string[];
}

export interface PsdExportResult {
  blob: Blob;
  warnings: string[];
}

/**
 * Converts internal Canvas 2D blendMode string into Photoshop/ag-psd compatible blend mode.
 */
export function canvasToPsdBlendMode(mode: BlendMode): AgBlendMode {
  switch (mode) {
    case 'color-dodge':
      return 'color dodge';
    case 'color-burn':
      return 'color burn';
    case 'linear-burn':
      return 'linear burn';
    case 'linear-dodge':
      return 'linear dodge';
    case 'darker-color':
      return 'darker color';
    case 'lighter-color':
      return 'lighter color';
    case 'hard-light':
      return 'hard light';
    case 'soft-light':
      return 'soft light';
    case 'vivid-light':
      return 'vivid light';
    case 'linear-light':
      return 'linear light';
    case 'pin-light':
      return 'pin light';
    case 'hard-mix':
      return 'hard mix';
    case 'source-over':
      return 'normal';
    case 'dissolve':
    case 'multiply':
    case 'screen':
    case 'overlay':
    case 'darken':
    case 'lighten':
    case 'difference':
    case 'exclusion':
    case 'subtract':
    case 'divide':
    case 'hue':
    case 'saturation':
    case 'color':
    case 'luminosity':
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
    case 'linear burn':
      return 'linear-burn';
    case 'linear dodge':
      return 'linear-dodge';
    case 'darker color':
      return 'darker-color';
    case 'lighter color':
      return 'lighter-color';
    case 'hard light':
      return 'hard-light';
    case 'soft light':
      return 'soft-light';
    case 'vivid light':
      return 'vivid-light';
    case 'linear light':
      return 'linear-light';
    case 'pin light':
      return 'pin-light';
    case 'hard mix':
      return 'hard-mix';
    case 'dissolve':
    case 'multiply':
    case 'screen':
    case 'overlay':
    case 'darken':
    case 'lighten':
    case 'difference':
    case 'exclusion':
    case 'subtract':
    case 'divide':
    case 'hue':
    case 'saturation':
    case 'color':
    case 'luminosity':
      return mode;
    default:
      return 'source-over';
  }
}

/**
 * Applies a PSD raster layer mask onto an editor layer, reporting anything that
 * could not be represented.
 */
function applyPsdMask(layer: Layer, child: AgPsdLayer, warnings: string[], name: string): void {
  const mask = child.mask;
  if ((mask?.canvas || mask?.imageData) && !mask.fromVectorData) {
    try {
      // Preserve Photoshop's defaultColor (0 = reveal-none / black, 255 = reveal-all / white)
      // outside the mask sub-rectangle so sub-region white-default masks don't clip the layer.
      layer.addMask(mask.defaultColor === 255);
      if (layer.maskCtx) {
        const maskOffsetX = (mask.left ?? child.left ?? 0) - (child.left ?? 0);
        const maskOffsetY = (mask.top ?? child.top ?? 0) - (child.top ?? 0);
        if (mask.canvas) {
          layer.maskCtx.drawImage(
            mask.canvas as unknown as CanvasImageSource,
            maskOffsetX,
            maskOffsetY,
            mask.canvas.width,
            mask.canvas.height
          );
        } else if (mask.imageData) {
          putImageDataOntoContext(
            layer.maskCtx,
            mask.imageData as { width: number; height: number; data: Uint8ClampedArray },
            maskOffsetX,
            maskOffsetY
          );
        }
        layer.maskEnabled = !mask.disabled;
        layer.editingTarget = 'layer';
        layer.invalidateRenderCache();
      }
    } catch {
      warnings.push(`Layer mask on "${name}" could not be decoded and was skipped.`);
    }
  } else if (mask?.fromVectorData) {
    warnings.push(`Vector mask on "${name}" is not supported and was skipped.`);
  }
}

/** Live Photoshop effects become editor layer styles; anything else is named in a warning. */
function importLayerEffects(
  child: AgPsdLayer,
  name: string,
  warnings: string[],
  globalAngle: number | undefined
): LayerStyles | undefined {
  if (!child.effects) return undefined;
  const { styles, unsupported, approximated } = fromPsdEffects(child.effects, {
    globalAngle,
    toBlendMode: psdToCanvasBlendMode,
  });
  if (unsupported.length > 0) {
    warnings.push(`Layer effects on "${name}" not supported here and skipped: ${unsupported.join(', ')}.`);
  }
  if (approximated.length > 0) {
    warnings.push(`Layer effects on "${name}" imported approximately: ${approximated.join(', ')}.`);
  }
  return Object.keys(styles).length > 0 ? styles : undefined;
}

/**
 * Recursively converts a PSD layer tree into editor layers, preserving groups,
 * layer masks and clipping masks instead of flattening them.
 */
function extractLayersRecursive(
  children: AgPsdLayer[],
  docW: number,
  docH: number,
  parentGroupId: string | null,
  warnings: string[],
  depth = 0,
  globalAngle?: number,
  counter = { count: 0, warned: false, depthWarned: false }
): Layer[] {
  const result: Layer[] = [];
  if (depth > MAX_PSD_DEPTH) {
    if (!counter.depthWarned) {
      counter.depthWarned = true;
      warnings.push(`Group nesting limit reached (${MAX_PSD_DEPTH}); deeper PSD groups were skipped.`);
    }
    return result;
  }

  for (const child of children) {
    if (counter.count >= MAX_PSD_LAYERS) {
      if (!counter.warned) {
        counter.warned = true;
        warnings.push(`Layer limit reached (${MAX_PSD_LAYERS}); remaining PSD layers were skipped.`);
      }
      break;
    }

    const name = (child.name || 'PSD Layer').slice(0, 100);

    // A PSD adjustment layer is a real, editable layer: bring it in as one
    // instead of flattening it into pixels (or dropping it).
    if (child.adjustment) {
      const converted = fromPsdAdjustment(child.adjustment);
      if (converted.data) {
        const adjustmentLayer = new Layer({
          name,
          width: docW,
          height: docH,
          type: 'adjustment',
          adjustment: converted.data,
          visible: !child.hidden,
          opacity:
            typeof child.opacity === 'number' && Number.isFinite(child.opacity)
              ? Math.max(0, Math.min(1, child.opacity))
              : 1.0,
          blendMode: psdToCanvasBlendMode(child.blendMode),
          groupId: parentGroupId,
          clippingMask: Boolean(child.clipping),
        });
        if (converted.warning) warnings.push(`Adjustment layer "${name}": ${converted.warning}`);
        applyPsdMask(adjustmentLayer, child, warnings, name);
        counter.count++;
        result.push(adjustmentLayer);
        continue;
      }
      warnings.push(`Adjustment layer "${name}": ${converted.warning ?? 'not supported'}`);
      // Fall through: if Photoshop stored pixels for it, keep them as raster.
    }

    // Nested child layers => real editor group, so visibility and ordering survive.
    if (child.children && child.children.length > 0) {
      const group = new Layer({
        name,
        width: docW,
        height: docH,
        type: 'group',
        isGroup: true,
        groupId: parentGroupId,
        visible: !child.hidden,
        opacity:
          typeof child.opacity === 'number' && Number.isFinite(child.opacity)
            ? Math.max(0, Math.min(1, child.opacity))
            : 1.0,
        blendMode: psdToCanvasBlendMode(child.blendMode),
        expanded: child.opened ?? true,
      });
      applyPsdMask(group, child, warnings, name);
      counter.count++;
      result.push(group);

      if (group.opacity < 1 || group.blendMode !== 'source-over') {
        warnings.push(
          `Group "${name}" has opacity/blend settings that are preserved in the layer tree but not applied by the compositor yet.`
        );
      }

      const nested = extractLayersRecursive(
        child.children,
        docW,
        docH,
        group.id,
        warnings,
        depth + 1,
        globalAngle,
        counter
      );
      result.push(...nested);
      continue;
    }

    const rawW =
      child.right !== undefined && child.left !== undefined ? child.right - child.left : docW;
    const rawH =
      child.bottom !== undefined && child.top !== undefined ? child.bottom - child.top : docH;
    const { width: layerWidth, height: layerHeight } = clampDimensions(rawW, rawH);
    const styles = importLayerEffects(child, name, warnings, globalAngle);

    // A text layer stays text: the content, font, size, colour and alignment are
    // all present in the PSD, so flattening it to pixels throws away the most
    // editable thing in the file.
    if (child.text?.text) {
      const converted = textDataFromPsd(child.text);
      if (converted.data) {
        // Real Photoshop text layers carry their own bounds; a layer written by a
        // tool can report 0×0, which would make a 1 px canvas and render nothing.
        const measured = measureTextBlock(converted.data);
        const hasUsableBounds = layerWidth >= 8 && layerHeight >= 8;
        const transform = child.text?.transform;
        const textLayer = new Layer({
          name,
          width: hasUsableBounds ? layerWidth : measured.width,
          height: hasUsableBounds ? layerHeight : measured.height,
          x: Math.max(
            -16384,
            Math.min(16384, hasUsableBounds ? child.left || 0 : transform?.[4] ?? 0)
          ),
          y: Math.max(
            -16384,
            Math.min(16384, hasUsableBounds ? child.top || 0 : transform?.[5] ?? 0)
          ),
          type: 'text',
          textData: converted.data,
          styles,
          visible: !child.hidden,
          opacity:
            typeof child.opacity === 'number' && Number.isFinite(child.opacity)
              ? Math.max(0, Math.min(1, child.opacity))
              : 1.0,
          blendMode: psdToCanvasBlendMode(child.blendMode),
          groupId: parentGroupId,
          clippingMask: Boolean(child.clipping),
        });
        warnings.push(
          converted.warning
            ? `Text layer "${name}" kept editable: ${converted.warning}`
            : `Text layer "${name}" imported as editable text; line breaking and kerning are this app's own, not Photoshop's.`
        );
        if (!hasUsableBounds) {
          warnings.push(
            `Text layer "${name}" had no usable bounds; its box and position were estimated from the text itself.`
          );
        }
        applyPsdMask(textLayer, child, warnings, name);
        counter.count++;
        result.push(textLayer);
        continue;
      }
    }

    const layer = new Layer({
      name,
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
      groupId: parentGroupId,
      clippingMask: Boolean(child.clipping),
      styles,
    });

    if (child.text) {
      warnings.push(
        `Text layer "${name}" had no readable text and was imported as pixels.`
      );
    }

    if (child.canvas) {
      try {
        layer.ctx.drawImage(child.canvas as unknown as CanvasImageSource, 0, 0);
      } catch {
        // Fallback in headless environments
      }
    } else if (child.imageData) {
      try {
        putImageDataOntoContext(
          layer.ctx,
          child.imageData as { width: number; height: number; data: Uint8ClampedArray }
        );
      } catch {
        // Fallback in headless environments
      }
    }

    // Layer mask (raster user mask)
    applyPsdMask(layer, child, warnings, name);

    counter.count++;
    result.push(layer);
  }

  return result;
}

export class PsdHandler {
  /**
   * Imports a PSD ArrayBuffer and produces document dimensions and Layer instances.
   * Groups, layer masks and clipping masks are preserved; every limitation is
   * reported in `warnings` so the UI can tell the user what changed.
   */
  public static async parsePsd(
    input: ArrayBuffer | ArrayBufferView
  ): Promise<PsdImportResult> {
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
      const parsed = await psdWorkerRunner.parse(buffer);
      psd = parsed.psd;
    } catch (err: unknown) {
      throw new Error(`Failed to parse PSD document: ${err instanceof Error ? err.message : 'Corrupted binary data'}`, {
        cause: err,
      });
    }

    const { width, height } = clampDimensions(psd.width || 1280, psd.height || 720);
    const warnings: string[] = [];
    let layers: Layer[] = [];

    if (psd.children && psd.children.length > 0) {
      const globalAngle = psd.imageResources?.globalAngle;
      layers = extractLayersRecursive(psd.children, width, height, null, warnings, 0, globalAngle);
    } else if (psd.canvas || psd.imageData) {
      // Single flattened composite layer fallback
      const layer = new Layer({
        name: 'Background',
        width,
        height,
      });
      try {
        if (psd.canvas) {
          layer.ctx.drawImage(psd.canvas as unknown as CanvasImageSource, 0, 0);
        } else if (psd.imageData) {
          putImageDataOntoContext(
            layer.ctx,
            psd.imageData as { width: number; height: number; data: Uint8ClampedArray }
          );
        }
      } catch {}
      layers.push(layer);
    }

    if (layers.length === 0) {
      warnings.push('No editable layers were found; an empty background layer was created.');
    }

    return {
      width,
      height,
      layers: layers.length > 0 ? layers : [new Layer({ name: 'Background', width, height })],
      warnings,
    };
  }

  /**
   * Builds the ag-psd layer tree for the editor's flat layer list, preserving
   * group hierarchy, layer masks and clipping masks.
   */
  public static buildPsdLayerTree(
    layers: Layer[]
  ): { children: AgPsdLayer[]; warnings: string[] } {
    const warnings: string[] = [];
    const groupNodes = new Map<string, AgPsdLayer>();
    const roots: AgPsdLayer[] = [];

    let adjustmentCount = 0;
    let unsupportedAdjustmentCount = 0;
    let rasterTextCount = 0;
    let smartFilterLayers = 0;
    const smartFilterNames = new Set<string>();

    for (const layer of layers) {
      // Adjustment layers are written as real Photoshop adjustment layers, so
      // they stay editable instead of being dropped or baked.
      let psdAdjustment: ReturnType<typeof toPsdAdjustment> | null = null;
      if (layer.type === 'adjustment' && layer.adjustment) {
        psdAdjustment = toPsdAdjustment(layer.adjustment);
        if (psdAdjustment.adjustment) {
          adjustmentCount++;
          if (psdAdjustment.warning) warnings.push(`${layer.name}: ${psdAdjustment.warning}`);
        } else {
          unsupportedAdjustmentCount++;
          if (psdAdjustment.warning) warnings.push(`${layer.name}: ${psdAdjustment.warning}`);
          continue;
        }
      }

      if (!layer.isGroup && layer.filters && layer.filters.length > 0) {
        smartFilterLayers++;
        for (const filter of layer.filters) smartFilterNames.add(filter.name || filter.filter);
      }

      const node: AgPsdLayer = layer.isGroup
        ? {
            name: layer.name,
            children: [],
            opacity: layer.opacity,
            hidden: !layer.visible,
            blendMode: canvasToPsdBlendMode(layer.blendMode),
            opened: layer.expanded,
          }
        : {
            name: layer.name,
            left: layer.x,
            top: layer.y,
            right: layer.x + layer.width,
            bottom: layer.y + layer.height,
            opacity: layer.opacity,
            hidden: !layer.visible,
            blendMode: canvasToPsdBlendMode(layer.blendMode),
            // An adjustment layer has no pixels of its own; ag-psd writes it
            // with empty channels and the "pixel data irrelevant" flag.
            canvas: psdAdjustment
              ? undefined
              : (layer.getFilteredCanvas() as unknown as HTMLCanvasElement),
            adjustment: psdAdjustment?.adjustment ?? undefined,
            clipping: layer.clippingMask || undefined,
          };

      // Text and layer styles are written as live Photoshop text and effects. The
      // pixels stay alongside, so the file looks the same before anything is edited.
      let styles = layer.styles;
      if (layer.type === 'text' && layer.textData) {
        if (isPlainText(layer.textData)) {
          node.text = toPsdText(layer.textData, layer);
          const { shadowColor, strokeWidth } = layer.textData;
          // Smart filters are baked into these pixels, so leave them as they are.
          if ((shadowColor || strokeWidth) && !layer.filters.some((f) => f.enabled)) {
            styles = textStylesAsEffects(layer.textData, styles);
            // Redraw without them, or Photoshop would apply the effect twice.
            const plain = new Layer({
              name: layer.name,
              width: layer.width,
              height: layer.height,
              type: 'text',
              textData: {
                ...layer.textData,
                shadowColor: undefined,
                shadowBlur: 0,
                shadowOffsetX: 0,
                shadowOffsetY: 0,
                strokeWidth: 0,
              },
            });
            node.canvas = plain.canvas as unknown as HTMLCanvasElement;
          }
        } else {
          rasterTextCount++;
        }
      }
      node.effects = toPsdEffects(styles);
      if (!layer.isGroup && layer.fillOpacity !== undefined && layer.fillOpacity < 1) {
        node.fillOpacity = layer.fillOpacity;
      }

      if (layer.maskCanvas) {
        node.mask = {
          top: layer.y,
          left: layer.x,
          bottom: layer.y + layer.height,
          right: layer.x + layer.width,
          defaultColor: 0,
          disabled: !layer.maskEnabled,
          positionRelativeToLayer: true,
          canvas: layer.maskCanvas as unknown as HTMLCanvasElement,
        };
      }

      if (layer.groupId && groupNodes.has(layer.groupId)) {
        const parent = groupNodes.get(layer.groupId)!;
        parent.children!.push(node);
      } else {
        roots.push(node);
      }

      if (layer.isGroup) {
        groupNodes.set(layer.id, node);
      }
    }

    if (adjustmentCount > 0) {
      warnings.push(
        `${adjustmentCount} adjustment layer${adjustmentCount === 1 ? '' : 's'} written as editable Photoshop adjustment layers.`
      );
    }
    if (unsupportedAdjustmentCount > 0) {
      warnings.push(
        `${unsupportedAdjustmentCount} adjustment layer${
          unsupportedAdjustmentCount === 1 ? '' : 's'
        } could not be written to the PSD (see the per-layer messages).`
      );
    }
    if (rasterTextCount > 0) {
      warnings.push(
        `${rasterTextCount} warped or curved text layer${
          rasterTextCount === 1 ? '' : 's'
        } exported as pixels; editable type is not preserved.`
      );
    }
    if (smartFilterLayers > 0) {
      // Photoshop keeps smart filters inside a smart object, and this writer
      // cannot create smart objects. Bake them, but never silently.
      warnings.push(
        `${smartFilterLayers} layer${smartFilterLayers === 1 ? '' : 's'} with smart filters (${Array.from(
          smartFilterNames
        ).join(', ')}) exported with the filters baked into the pixels: PSD smart filters live inside a smart object, which this exporter cannot create.`
      );
    }

    return { children: roots, warnings };
  }

  /**
   * Serializes the document to a PSD Blob. Warnings describe anything that
   * could not be represented so callers can surface it to the user.
   */
  public static exportToBlob(
    width: number,
    height: number,
    layers: Layer[]
  ): PsdExportResult {
    const { children, warnings } = this.buildPsdLayerTree(layers);
    const psd: Psd = {
      width,
      height,
      children,
    };

    const buffer = writePsd(psd);
    const blob = new Blob([buffer], { type: 'image/vnd.adobe.photoshop' });
    return { blob, warnings };
  }

  /**
   * Serializes the document to a PSD Blob off the main thread using `psd.worker.ts`
   * with zero-copy Transferable pixel buffers (falling back synchronously if needed).
   */
  public static async exportToBlobAsync(
    width: number,
    height: number,
    layers: Layer[]
  ): Promise<PsdExportResult> {
    const { children, warnings } = this.buildPsdLayerTree(layers);

    // Replace HTMLCanvasElement references with raw ImageData so the tree can be
    // transferred zero-copy to the PSD Web Worker.
    const toWorkerNodes = (nodes: AgPsdLayer[]): AgPsdLayer[] =>
      nodes.map((node) => {
        const clone: AgPsdLayer = { ...node };
        if (clone.canvas) {
          const img = extractCanvasImageData(clone.canvas as unknown as HTMLCanvasElement);
          if (img) {
            clone.imageData = img as unknown as ImageData;
            delete clone.canvas;
          }
        }
        if (clone.mask?.canvas) {
          const maskImg = extractCanvasImageData(clone.mask.canvas as unknown as HTMLCanvasElement);
          if (maskImg) {
            clone.mask = { ...clone.mask, imageData: maskImg as unknown as ImageData };
            delete clone.mask.canvas;
          }
        }
        if (clone.children) {
          clone.children = toWorkerNodes(clone.children);
        }
        return clone;
      });

    const psd: Psd = {
      width,
      height,
      children: toWorkerNodes(children),
    };

    const { buffer } = await psdWorkerRunner.encode(psd);
    const blob = new Blob([buffer], { type: 'image/vnd.adobe.photoshop' });
    return { blob, warnings };
  }

  /**
   * Exports document layers to a PSD file off the main thread and initiates download.
   */
  public static async exportPsdAsync(
    name: string,
    width: number,
    height: number,
    layers: Layer[]
  ): Promise<string[]> {
    const { blob, warnings } = await this.exportToBlobAsync(width, height, layers);
    const url = URL.createObjectURL(blob);
    const safeName = sanitizeFilename(name, 'photoeditooo-export');
    const link = document.createElement('a');
    link.download = `${safeName}.psd`;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return warnings;
  }

  /**
   * Exports document layers to a PSD file and initiates browser download.
   */
  public static exportPsd(
    name: string,
    width: number,
    height: number,
    layers: Layer[]
  ): string[] {
    const { blob, warnings } = this.exportToBlob(width, height, layers);
    const url = URL.createObjectURL(blob);
    const safeName = sanitizeFilename(name, 'photoeditooo-export');
    const link = document.createElement('a');
    link.download = `${safeName}.psd`;
    link.href = url;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return warnings;
  }
}
