import { SHAPE_KINDS, isCustomShapeId } from '../shapeGeometry';
import { CUSTOM_SHAPES } from '../../utils/customShapes';
import { Layer, cloneAdjustmentData } from '../Layer';
import { BlendMode, LayerType, TextData, LayerStyles, LayerColorLabel, AdjustmentData, ShapeData } from '../../types/editor';
import { clampDimensions, sanitizeFilename } from '../../utils/canvasHelper';
import { yieldToMainThread } from '../../utils/scheduling';
import { FILTER_IDS } from '../workers/filterJob';
import type { PathAnchor, SmartFilter, VectorMaskData } from '../../types/editor';
import { encodeMask, decodeMask } from './selectionCodec';
import { loadGoogleFont } from '../../utils/fontLoader';
import {
  exportEmbeddedFonts,
  importEmbeddedFonts,
  type EmbeddedFont,
} from '../../utils/customFonts';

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
  /** Vector mask path (optional); what it draws is already in the mask pixels. */
  vectorMask?: VectorMaskData;
  adjustment?: AdjustmentData;
  /** Non-destructive filter stack (project format 1.4+). */
  filters?: Array<{
    id?: string;
    filter: string;
    params?: Record<string, number | undefined>;
    enabled?: boolean;
    name?: string;
  }>;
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
  /** Active selection, document-sized (project format 1.5+). */
  selection?: string;
  /** Named selections (project format 1.5+). */
  savedSelections?: Array<{ name: string; mask: string }>;
  /** User-uploaded custom fonts referenced by text layers (project format 1.6+). */
  embeddedFonts?: EmbeddedFont[];
}

/** Selection state carried in and out of a project file. */
export interface ProjectSelections {
  /** Document-sized mask of the active selection. */
  selection?: Uint8Array | null;
  savedSelections?: Array<{ name: string; mask: Uint8Array; width: number; height: number }>;
}

const MAX_SAVED_SELECTIONS = 20;

export const SUPPORTED_BLEND_MODES: readonly BlendMode[] = [
  'source-over',
  'dissolve',
  'darken',
  'multiply',
  'color-burn',
  'linear-burn',
  'darker-color',
  'lighten',
  'screen',
  'color-dodge',
  'linear-dodge',
  'lighter-color',
  'overlay',
  'soft-light',
  'hard-light',
  'vivid-light',
  'linear-light',
  'pin-light',
  'hard-mix',
  'difference',
  'exclusion',
  'subtract',
  'divide',
  'hue',
  'saturation',
  'color',
  'luminosity',
];

export const PROJECT_FORMAT_VERSION = '1.6.0';

const SAFE_DATA_URL_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,[A-Za-z0-9+/=]+$/;
const MAX_PROJECT_LAYERS = 100;
const MAX_AGGREGATE_PIXELS = 64_000_000;
const SUPPORTED_MAJOR_VERSION = 1;
const MAX_TEXT_LENGTH = 20_000;

/** Layer pixels (mask counted twice) an incremental autosave will encode — aligned with deserialize budget so every autosave can be recovered. */
export const AUTOSAVE_MAX_PIXELS = MAX_AGGREGATE_PIXELS;

/**
 * Thrown before any encoding work when a document is too large to snapshot on
 * the main thread. Callers surface this to the user instead of freezing first
 * and discarding the result afterwards.
 */
export class ProjectSizeError extends Error {
  public readonly estimatedPixels: number;
  public readonly maxPixels: number;

  constructor(estimatedPixels: number, maxPixels: number) {
    const format = (pixels: number) =>
      pixels >= 1_000_000
        ? `${(pixels / 1_000_000).toFixed(1)} MP`
        : `${Math.max(1, Math.round(pixels / 1000))}k px`;
    super(
      `Document is too large to autosave (${format(estimatedPixels)} of layer pixels, limit ${format(maxPixels)}). Export a project file to keep your work.`
    );
    this.name = 'ProjectSizeError';
    this.estimatedPixels = estimatedPixels;
    this.maxPixels = maxPixels;
  }
}

export class ProjectSerializer {
  /** Keeps only a well-formed vector mask: finite numbers, a sane number of points. */
  private static sanitizeVectorMask(raw: unknown): VectorMaskData | null {
    if (!raw || typeof raw !== 'object') return null;
    const v = raw as Partial<VectorMaskData>;
    if (!Array.isArray(v.anchors) || v.anchors.length < 3 || v.anchors.length > 20000) return null;
    const num = (n: unknown) => (typeof n === 'number' && Number.isFinite(n) ? Math.max(-1e6, Math.min(1e6, n)) : null);
    const point = (p: unknown) => {
      if (!p || typeof p !== 'object') return undefined;
      const x = num((p as { x?: unknown }).x);
      const y = num((p as { y?: unknown }).y);
      return x === null || y === null ? undefined : { x, y };
    };
    const anchors: PathAnchor[] = [];
    for (const a of v.anchors) {
      const at = point(a);
      if (!at) return null;
      anchors.push({ ...at, cp1: point((a as PathAnchor).cp1), cp2: point((a as PathAnchor).cp2) });
    }
    return {
      anchors,
      pathId: typeof v.pathId === 'string' ? v.pathId : null,
      feather: Math.max(0, Math.min(250, num(v.feather) ?? 0)),
      invert: v.invert === true,
    };
  }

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

    const safeColor = (v: unknown, fallback?: string): string | undefined => {
      if (typeof v !== 'string') return fallback;
      const trimmed = v.trim();
      if (
        trimmed === 'transparent' ||
        /^#[0-9a-fA-F]{3,8}$/.test(trimmed) ||
        /^rgba?\(\s*[\d.,\s%]+\)$/i.test(trimmed) ||
        /^hsla?\(\s*[\d.,\s%deg]+\)$/i.test(trimmed) ||
        /^[a-zA-Z]{3,24}$/.test(trimmed)
      ) {
        return trimmed;
      }
      return fallback;
    };

    return {
      text,
      fontSize,
      fontFamily,
      color: safeColor(raw.color, '#ffffff') ?? '#ffffff',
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
      letterSpacing:
        typeof raw.letterSpacing === 'number' && Number.isFinite(raw.letterSpacing)
          ? Math.max(-200, Math.min(500, raw.letterSpacing))
          : undefined,
      curve:
        typeof raw.curve === 'number' && Number.isFinite(raw.curve)
          ? Math.max(-100, Math.min(100, raw.curve))
          : undefined,
      warpStyle:
        raw.warpStyle === 'none' ||
        raw.warpStyle === 'arc' ||
        raw.warpStyle === 'arch' ||
        raw.warpStyle === 'bulge' ||
        raw.warpStyle === 'wave' ||
        raw.warpStyle === 'flag' ||
        raw.warpStyle === 'circle' ||
        raw.warpStyle === 'fisheye'
          ? raw.warpStyle
          : undefined,
      warpBend:
        typeof raw.warpBend === 'number' && Number.isFinite(raw.warpBend)
          ? Math.max(-100, Math.min(100, raw.warpBend))
          : undefined,
      warpDistortH:
        typeof raw.warpDistortH === 'number' && Number.isFinite(raw.warpDistortH)
          ? Math.max(-100, Math.min(100, raw.warpDistortH))
          : undefined,
      warpDistortV:
        typeof raw.warpDistortV === 'number' && Number.isFinite(raw.warpDistortV)
          ? Math.max(-100, Math.min(100, raw.warpDistortV))
          : undefined,
      strokeColor: safeColor(raw.strokeColor),
      strokeWidth:
        typeof raw.strokeWidth === 'number' && Number.isFinite(raw.strokeWidth)
          ? Math.max(0, Math.min(200, raw.strokeWidth))
          : undefined,
      shadowColor: safeColor(raw.shadowColor),
      shadowBlur:
        typeof raw.shadowBlur === 'number' && Number.isFinite(raw.shadowBlur)
          ? Math.max(0, Math.min(200, raw.shadowBlur))
          : undefined,
      shadowOffsetX:
        typeof raw.shadowOffsetX === 'number' && Number.isFinite(raw.shadowOffsetX)
          ? Math.max(-500, Math.min(500, raw.shadowOffsetX))
          : undefined,
      shadowOffsetY:
        typeof raw.shadowOffsetY === 'number' && Number.isFinite(raw.shadowOffsetY)
          ? Math.max(-500, Math.min(500, raw.shadowOffsetY))
          : undefined,
    };
  }

  /** Validates a vector shape definition from a project file. */
  private static sanitizeShapeData(value: unknown): ShapeData | undefined {
    if (!value || typeof value !== 'object') return undefined;
    const raw = value as Record<string, unknown>;
    const kind = SHAPE_KINDS.find((k) => k === raw.kind);
    if (!kind) return undefined;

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

    const data: ShapeData = {
      kind,
      fill: clampColor(raw.fill, kind === 'line' ? 'transparent' : '#3b82f6'),
      stroke: clampColor(raw.stroke, kind === 'line' ? '#000000' : 'transparent'),
      strokeWidth,
      cornerRadius,
    };
    if (kind === 'custom') {
      data.customShapeId = isCustomShapeId(raw.customShapeId) ? raw.customShapeId : CUSTOM_SHAPES[0].id;
      if (raw.mirrored === true) data.mirrored = true;
      if (typeof raw.quarterTurns === 'number' && Number.isInteger(raw.quarterTurns)) {
        const turns = ((raw.quarterTurns % 4) + 4) % 4;
        if (turns) data.quarterTurns = turns;
      }
    }
    if (kind === 'line') data.lineDirection = raw.lineDirection === 'up' ? 'up' : 'down';
    return data;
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

  /**
   * Encoded data URL per canvas, keyed on the layer's contentVersion. Autosave
   * re-encodes only the layers that actually changed since the last snapshot,
   * turning a full-document PNG encode into a single-layer encode.
   */
  private static encodedCanvasCache = new WeakMap<
    HTMLCanvasElement,
    { version: number; dataUrl: string | undefined }
  >();

  /**
   * Async PNG encode. `toBlob` lets the browser perform the encode off the main
   * thread, and the FileReader round-trip keeps the event loop free while the
   * base64 string is produced.
   */
  private static canvasToDataUrlAsync(
    canvas: HTMLCanvasElement | null
  ): Promise<string | undefined> {
    if (!canvas) return Promise.resolve(undefined);

    const asyncCanvas = canvas as HTMLCanvasElement & {
      toBlob?: (callback: (blob: Blob | null) => void, type?: string) => void;
    };
    if (typeof asyncCanvas.toBlob !== 'function' || typeof FileReader === 'undefined') {
      return Promise.resolve(this.canvasToDataUrl(canvas));
    }

    return new Promise<string | undefined>((resolve) => {
      let settled = false;
      const finish = (value: string | undefined) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };

      try {
        asyncCanvas.toBlob!((blob) => {
          if (!blob) {
            finish(this.canvasToDataUrl(canvas));
            return;
          }
          try {
            const reader = new FileReader();
            reader.onload = () =>
              finish(typeof reader.result === 'string' ? reader.result : undefined);
            reader.onerror = () => finish(undefined);
            reader.readAsDataURL(blob);
          } catch {
            finish(undefined);
          }
        }, 'image/png');
      } catch {
        finish(this.canvasToDataUrl(canvas));
      }
    });
  }

  private static encodeCanvasIncremental(
    canvas: HTMLCanvasElement | null,
    version: number
  ): Promise<string | undefined> {
    if (!canvas) return Promise.resolve(undefined);
    const cached = this.encodedCanvasCache.get(canvas);
    if (cached && cached.version === version) return Promise.resolve(cached.dataUrl);

    return this.canvasToDataUrlAsync(canvas).then((dataUrl) => {
      this.encodedCanvasCache.set(canvas, { version, dataUrl });
      return dataUrl;
    });
  }

  /** Validates a smart-filter stack from a project file. */
  private static sanitizeFilters(value: unknown): SmartFilter[] {
    if (!Array.isArray(value)) return [];

    const out: SmartFilter[] = [];
    for (const raw of value.slice(0, 8)) {
      if (!raw || typeof raw !== 'object') continue;
      const entry = raw as Record<string, unknown>;
      if (typeof entry.filter !== 'string') continue;
      if (!(FILTER_IDS as readonly string[]).includes(entry.filter)) continue;

      const params: Record<string, number | undefined> = {};
      if (entry.params && typeof entry.params === 'object') {
        for (const [key, val] of Object.entries(entry.params as Record<string, unknown>)) {
          if (key.length > 40) continue;
          if (typeof val === 'number' && Number.isFinite(val)) {
            params[key] = Math.max(-100_000, Math.min(100_000, val));
          }
        }
      }

      out.push({
        id:
          typeof entry.id === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(entry.id)
            ? entry.id
            : `fx_${out.length}_${Math.random().toString(36).substring(2, 7)}`,
        filter: entry.filter,
        params,
        enabled: entry.enabled !== false,
        name: typeof entry.name === 'string' ? entry.name.slice(0, 60) : undefined,
      });
    }
    return out;
  }

  /** Restores curve LUT byte tables (saved as JSON arrays or legacy indexed objects) into Uint8Arrays. */
  private static sanitizeAdjustment(value: unknown): AdjustmentData | undefined {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return undefined;
    const raw = value as { type?: unknown; params?: unknown };
    if (typeof raw.type !== 'string' || !raw.type) return undefined;
    const rawParams =
      raw.params && typeof raw.params === 'object' && !Array.isArray(raw.params)
        ? (raw.params as Record<string, unknown>)
        : {};
    const params: Record<string, unknown> = {};
    const lutKeys = new Set(['masterLut', 'rLut', 'gLut', 'bLut']);
    for (const [key, entry] of Object.entries(rawParams)) {
      if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
      if (lutKeys.has(key)) {
        if (entry instanceof Uint8Array) {
          params[key] = new Uint8Array(entry);
        } else if (Array.isArray(entry) && entry.length === 256) {
          params[key] = Uint8Array.from(entry, (n) => Math.max(0, Math.min(255, Number(n) || 0)));
        } else if (entry && typeof entry === 'object') {
          const obj = entry as Record<string, unknown>;
          const lut = new Uint8Array(256);
          let valid = true;
          for (let i = 0; i < 256; i++) {
            const v = obj[String(i)];
            if (typeof v !== 'number' || !Number.isFinite(v)) {
              valid = false;
              break;
            }
            lut[i] = Math.max(0, Math.min(255, Math.round(v)));
          }
          if (valid) params[key] = lut;
        }
        continue;
      }
      params[key] = entry;
    }
    return { type: raw.type as AdjustmentData['type'], params };
  }

  /** Layer metadata without pixel payloads, shared by the sync and async paths. */
  private static serializeLayerProps(layer: Layer): SerializedLayer {
    return {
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
      vectorMask: layer.vectorMask ?? undefined,
      adjustment: (() => {
        const cloned = cloneAdjustmentData(layer.adjustment);
        if (!cloned) return undefined;
        const jsonParams: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(cloned.params || {})) {
          if (value instanceof Uint8Array || value instanceof Uint8ClampedArray) {
            jsonParams[key] = Array.from(value);
          } else {
            jsonParams[key] = value;
          }
        }
        return { type: cloned.type, params: jsonParams };
      })(),
      filters: layer.filters.length
        ? layer.filters.map((filter) => ({
            id: filter.id,
            filter: filter.filter,
            params: { ...filter.params },
            enabled: filter.enabled,
            name: filter.name,
          }))
        : undefined,
    };
  }

  private static serializeSelections(
    project: ProjectSelections & { width: number; height: number }
  ): Pick<SerializedProject, 'selection' | 'savedSelections'> {
    // A saved selection from before a canvas resize no longer fits the document.
    const saved = (project.savedSelections ?? [])
      .filter((s) => s.width === project.width && s.height === project.height)
      .slice(0, MAX_SAVED_SELECTIONS);
    return {
      selection: project.selection ? encodeMask(project.selection) : undefined,
      savedSelections: saved.length
        ? saved.map((s) => ({ name: s.name, mask: encodeMask(s.mask) }))
        : undefined,
    };
  }

  private static deserializeSelections(
    data: Partial<SerializedProject>,
    width: number,
    height: number
  ): ProjectSelections {
    const pixels = width * height;
    const savedSelections: NonNullable<ProjectSelections['savedSelections']> = [];
    const raw = Array.isArray(data.savedSelections) ? data.savedSelections : [];
    for (const entry of raw.slice(0, MAX_SAVED_SELECTIONS)) {
      const mask = decodeMask(entry?.mask, pixels);
      if (!mask) continue;
      savedSelections.push({
        name: String(entry.name || `Selection ${savedSelections.length + 1}`).slice(0, 60),
        mask,
        width,
        height,
      });
    }
    return { selection: decodeMask(data.selection, pixels), savedSelections };
  }

  private static collectUsedFontFamilies(layers: Layer[]): string[] {
    const out: string[] = [];
    for (const layer of layers) {
      if (layer.type === 'text' && layer.textData?.fontFamily) {
        out.push(layer.textData.fontFamily);
      }
    }
    return out;
  }

  public static serialize(project: ProjectSelections & {
    name: string;
    width: number;
    height: number;
    layers: Layer[];
    activeLayerId?: string;
  }): string {
    const serializedLayers: SerializedLayer[] = project.layers.map((layer) => ({
      ...this.serializeLayerProps(layer),
      dataUrl: this.canvasToDataUrl(layer.canvas),
      maskDataUrl: this.canvasToDataUrl(layer.maskCanvas),
    }));
    const embeddedFonts = exportEmbeddedFonts(this.collectUsedFontFamilies(project.layers));

    const data: SerializedProject = {
      name: sanitizeFilename(project.name, 'photoeditooo-canvas'),
      width: project.width,
      height: project.height,
      activeLayerId: project.activeLayerId,
      layers: serializedLayers,
      version: PROJECT_FORMAT_VERSION,
      ...this.serializeSelections(project),
      embeddedFonts: embeddedFonts.length > 0 ? embeddedFonts : undefined,
    };

    return JSON.stringify(data);
  }

  /**
   * Serializes for autosave: same project format, but encoded incrementally,
   * asynchronously and with a pixel pre-flight so an oversized document is
   * refused before the expensive work starts.
   */
  public static async serializeAsync(
    project: ProjectSelections & {
      name: string;
      width: number;
      height: number;
      layers: Layer[];
      activeLayerId?: string;
    },
    options: {
      maxPixels?: number;
      yieldToUi?: boolean;
      onProgress?: (completed: number, total: number) => void;
    } = {}
  ): Promise<string> {
    const maxPixels = options.maxPixels ?? AUTOSAVE_MAX_PIXELS;
    const estimatedPixels = project.layers.reduce(
      (sum, layer) =>
        sum +
        Math.max(1, layer.width) * Math.max(1, layer.height) * (layer.maskCanvas ? 2 : 1),
      0
    );
    if (estimatedPixels > maxPixels) {
      throw new ProjectSizeError(estimatedPixels, maxPixels);
    }

    const serializedLayers: SerializedLayer[] = [];
    for (let i = 0; i < project.layers.length; i++) {
      const layer = project.layers[i];
      // The encode cache is keyed on contentVersion; an in-place edit that never
      // bumped it would otherwise autosave the previous pixels.
      layer.settlePixelWrites();
      const serialized = this.serializeLayerProps(layer);
      serialized.dataUrl = await this.encodeCanvasIncremental(layer.canvas, layer.contentVersion);
      if (layer.maskCanvas) {
        serialized.maskDataUrl = await this.encodeCanvasIncremental(
          layer.maskCanvas,
          layer.contentVersion
        );
      }
      serializedLayers.push(serialized);
      options.onProgress?.(i + 1, project.layers.length);
      if (options.yieldToUi !== false) await yieldToMainThread();
    }

    const embeddedFonts = exportEmbeddedFonts(this.collectUsedFontFamilies(project.layers));

    const data: SerializedProject = {
      name: sanitizeFilename(project.name, 'photoeditooo-canvas'),
      width: project.width,
      height: project.height,
      activeLayerId: project.activeLayerId,
      layers: serializedLayers,
      version: PROJECT_FORMAT_VERSION,
      ...this.serializeSelections(project),
      embeddedFonts: embeddedFonts.length > 0 ? embeddedFonts : undefined,
    };

    return JSON.stringify(data);
  }

  public static async deserialize(
    jsonString: string
  ): Promise<ProjectSelections & { name: string; width: number; height: number; layers: Layer[]; activeLayerId?: string }> {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonString);
    } catch {
      throw new Error('Invalid project file: malformed JSON syntax');
    }

    if (!parsed || typeof parsed !== 'object' || !Array.isArray((parsed as { layers?: unknown }).layers)) {
      throw new Error('Invalid project file: missing required project layers schema');
    }
    const data = parsed as Partial<SerializedProject> & {
      layers: Partial<SerializedLayer>[];
    };

    // Supported version validation
    if (data.version && typeof data.version === 'string') {
      const major = parseInt(data.version.split('.')[0], 10);
      if (Number.isFinite(major) && major > SUPPORTED_MAJOR_VERSION) {
        throw new Error(
          `Unsupported project version: ${data.version} (maximum supported version: ${SUPPORTED_MAJOR_VERSION}.x)`
        );
      }
    }

    // Restore embedded custom fonts before creating/rendering text layers
    if (Array.isArray(data.embeddedFonts) && data.embeddedFonts.length > 0) {
      await importEmbeddedFonts(data.embeddedFonts);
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
        vectorMask: this.sanitizeVectorMask(sLayer.vectorMask),
        adjustment: this.sanitizeAdjustment(sLayer.adjustment),
        filters: this.sanitizeFilters(sLayer.filters),
      });

      // Strictly allow ONLY verified base64 raster data URIs; reject session blob: URLs
      await this.restoreCanvas(layer, sLayer.dataUrl, layer.name);
      await this.restoreMask(layer, sLayer.maskDataUrl, sLayer.maskEnabled ?? true);
      if (layer.type === 'text' && layer.textData?.fontFamily && typeof document !== 'undefined') {
        void loadGoogleFont(layer.textData.fontFamily).then(() => {
          // Only re-render automatically when no pixel snapshot was saved.
          if (typeof sLayer.dataUrl !== 'string') {
            layer.renderTextLayer();
          }
        }).catch(() => undefined);
      }

      usedLayerIds.add(layer.id);
      loadedLayers.push(layer);
    }

    // Drop dangling or cyclic group references so a corrupted file cannot hide layers or hang exporters.
    const validIds = new Set(loadedLayers.map((l) => l.id));
    const byId = new Map(loadedLayers.map((l) => [l.id, l]));
    for (const layer of loadedLayers) {
      if (layer.groupId && !validIds.has(layer.groupId)) {
        layer.groupId = null;
        continue;
      }
      const visited = new Set<string>([layer.id]);
      let gid = layer.groupId;
      while (gid) {
        if (visited.has(gid)) {
          layer.groupId = null;
          break;
        }
        visited.add(gid);
        gid = byId.get(gid)?.groupId ?? null;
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
      ...this.deserializeSelections(data, docW, docH),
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
          // Clear constructor-rendered text/shape pixels before painting the saved snapshot.
          layer.ctx.clearRect(0, 0, layer.width, layer.height);
          layer.ctx.drawImage(img, 0, 0);
          layer.invalidateRenderCache();
          resolve();
        } catch (drawErr: unknown) {
          reject(
            new Error(
              `Failed to render image on layer "${label}": ${drawErr instanceof Error ? drawErr.message : 'Draw error'}`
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
        } catch (err: unknown) {
          reject(new Error(`Failed to decode layer mask: ${err instanceof Error ? err.message : 'Draw error'}`));
        }
      };
      img.onerror = () => reject(new Error(`Failed to decode embedded layer mask on "${layer.name}"`));
      img.src = maskDataUrl;
    });

    layer.invalidateRenderCache();
  }

  public static downloadProject(project: ProjectSelections & {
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
