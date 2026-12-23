import type { AdjustmentData } from '../../types/editor';
import { FILTER_IDS, applyJobToPixels, type FilterId, type FilterParams, type ProAdjustmentParams } from '../workers/filterJob';
import { Adjustments } from './Adjustments';
import { Convolution } from './Convolution';
import { autoEnhance } from './autoEnhance';

/** One-click edits with fixed settings. */
const PRESETS = {
  'auto-enhance': (d: ImageData) => void autoEnhance(d),
  invert: (d: ImageData) => Adjustments.applyInvert(d),
  grayscale: (d: ImageData) => Adjustments.applyGrayscale(d),
  sepia: (d: ImageData) => Adjustments.applySepia(d),
  'auto-contrast': (d: ImageData) => Adjustments.applyAutoContrast(d),
  threshold: (d: ImageData) => Adjustments.applyThreshold(d, 128),
  solarize: (d: ImageData) => Adjustments.applySolarize(d, 128),
  'gaussian-blur': (d: ImageData) => Convolution.applyGaussianBlur(d),
  sharpen: (d: ImageData) => Convolution.applySharpen(d),
  'high-pass': (d: ImageData) => Convolution.applyHighPass(d),
  ripple: (d: ImageData) => Convolution.applyRipple(d, 8, 30),
  twirl: (d: ImageData) => Convolution.applyTwirl(d, 60),
  halftone: (d: ImageData) => Convolution.applyHalftone(d, 6),
  clouds: (d: ImageData) => Convolution.applyClouds(d),
  'edge-detect': (d: ImageData) => Convolution.applyEdgeDetect(d),
  emboss: (d: ImageData) => Convolution.applyEmboss(d),
  vignette: (d: ImageData) => Convolution.applyVignette(d, 0.5),
} as const;

export type PixelPreset = keyof typeof PRESETS;
type CurvePoints = { x: number; y: number }[];

/**
 * A change to a layer's own pixels, described as plain JSON so an action can
 * store it and run it again on another photo.
 */
export type PixelEdit =
  | { kind: 'preset'; preset: PixelPreset }
  | { kind: 'filter'; filter: FilterId; params: FilterParams }
  | { kind: 'adjustments'; adjustments: Partial<ProAdjustmentParams> }
  | { kind: 'data'; adjustment: AdjustmentData }
  | { kind: 'curves'; points: Record<'rgb' | 'r' | 'g' | 'b', CurvePoints> };

export function applyPixelEdit(d: ImageData, edit: PixelEdit): void {
  switch (edit.kind) {
    case 'preset':
      PRESETS[edit.preset](d);
      break;
    case 'filter':
      applyJobToPixels(d.data, d.width, d.height, edit);
      break;
    case 'adjustments':
      Adjustments.applyProAdjustments(d, edit.adjustments);
      break;
    case 'data':
      Adjustments.applyAdjustmentData(d, edit.adjustment);
      break;
    case 'curves': {
      const lut = (c: keyof typeof edit.points) => Adjustments.createCurveLut(edit.points[c]);
      Adjustments.applyCurves(d, lut('rgb'), lut('r'), lut('g'), lut('b'));
      break;
    }
  }
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isNumber = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const DATA_TYPES: readonly string[] = ['levels', 'color-balance', 'channel-mixer', 'selective-color', 'gradient-map'];

/** Checks an edit read from a file or saved storage. Returns null when it cannot be run. */
export function parsePixelEdit(raw: unknown): PixelEdit | null {
  if (!isObject(raw)) return null;
  switch (raw.kind) {
    case 'preset':
      return typeof raw.preset === 'string' && Object.keys(PRESETS).includes(raw.preset)
        ? { kind: 'preset', preset: raw.preset as PixelPreset }
        : null;
    case 'filter': {
      if (!FILTER_IDS.includes(raw.filter as FilterId) || !isObject(raw.params)) return null;
      const params = Object.fromEntries(
        Object.entries(raw.params).filter(([k, v]) => (k === 'radialMode' ? v === 'spin' || v === 'zoom' : isNumber(v)))
      );
      return { kind: 'filter', filter: raw.filter as FilterId, params };
    }
    case 'adjustments':
      if (!isObject(raw.adjustments)) return null;
      return {
        kind: 'adjustments',
        adjustments: Object.fromEntries(Object.entries(raw.adjustments).filter(([, v]) => isNumber(v))),
      };
    case 'data': {
      const a = raw.adjustment;
      if (!isObject(a) || typeof a.type !== 'string' || !DATA_TYPES.includes(a.type) || !isObject(a.params)) return null;
      return { kind: 'data', adjustment: { type: a.type as AdjustmentData['type'], params: a.params } };
    }
    case 'curves': {
      const points = raw.points;
      if (!isObject(points)) return null;
      const valid = (['rgb', 'r', 'g', 'b'] as const).every((c) => {
        const list = points[c];
        return Array.isArray(list) && list.every((p) => isObject(p) && isNumber(p.x) && isNumber(p.y));
      });
      return valid ? { kind: 'curves', points: points as Record<'rgb' | 'r' | 'g' | 'b', CurvePoints> } : null;
    }
    default:
      return null;
  }
}
