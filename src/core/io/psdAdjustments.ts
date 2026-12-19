import type { AdjustmentLayer, CurvesAdjustment, LevelsAdjustmentChannel } from 'ag-psd';
import { AdjustmentData } from '../../types/editor';

/**
 * Maps the editor's simplified adjustment model onto real Photoshop adjustment
 * layers and back.
 *
 * The point of this module is non-destructive PSD export: instead of baking an
 * adjustment into pixels (or dropping it), the document is written with an
 * actual adjustment layer that Photoshop can still edit. The inverse mapping
 * runs on import, so a PSD that came from this app round-trips.
 *
 * `sepia` has no native PSD equivalent — it is a colour matrix, not a
 * Photoshop adjustment — so it is reported instead of being silently written
 * as something that looks different.
 */

export interface PsdAdjustmentConversion {
  adjustment: AdjustmentLayer | null;
  warning: string | null;
}

export interface EditorAdjustmentConversion {
  data: AdjustmentData | null;
  warning: string | null;
  /** True when the PSD values were changed to fit our simpler model. */
  approximated?: boolean;
}

/** Photoshop's factory Black & White mix, used because our model has no mix. */
const DEFAULT_BLACK_WHITE_MIX = {
  reds: 40,
  yellows: 60,
  greens: 40,
  cyans: 60,
  blues: 20,
  magentas: 80,
};

function clamp(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.max(min, Math.min(max, n));
}

/**
 * Samples a 256-entry lookup table into Photoshop curve control points.
 * 17 samples keeps every knee of a hand-drawn curve within a byte of the
 * original while staying well inside what Photoshop writes.
 */
export function lutToCurvePoints(lut: ArrayLike<number>, samples = 17): { input: number; output: number }[] {
  const points: { input: number; output: number }[] = [];
  const steps = Math.max(2, samples - 1);
  for (let i = 0; i <= steps; i++) {
    const input = Math.round((i * 255) / steps);
    const output = Math.max(0, Math.min(255, Math.round(lut[input] ?? input)));
    points.push({ input, output });
  }
  return points;
}

/** Rebuilds a 256-entry LUT from Photoshop curve control points. */
export function curvePointsToLut(points: { input: number; output: number }[]): Uint8Array {
  const lut = new Uint8Array(256);
  if (!points || points.length === 0) {
    for (let i = 0; i < 256; i++) lut[i] = i;
    return lut;
  }

  const sorted = [...points].sort((a, b) => a.input - b.input);
  const first = sorted[0];
  const last = sorted[sorted.length - 1];

  for (let value = 0; value < 256; value++) {
    if (value <= first.input) {
      lut[value] = clamp(first.output, 0, 255, value);
      continue;
    }
    if (value >= last.input) {
      lut[value] = clamp(last.output, 0, 255, value);
      continue;
    }
    for (let s = 0; s < sorted.length - 1; s++) {
      const a = sorted[s];
      const b = sorted[s + 1];
      if (value >= a.input && value <= b.input) {
        const span = b.input - a.input;
        const t = span === 0 ? 0 : (value - a.input) / span;
        lut[value] = clamp(a.output + (b.output - a.output) * t, 0, 255, value);
        break;
      }
    }
  }

  return lut;
}

/** Editor adjustment → PSD adjustment layer (or a warning when impossible). */
export function toPsdAdjustment(data: AdjustmentData): PsdAdjustmentConversion {
  const params = data.params || {};

  switch (data.type) {
    case 'brightness-contrast':
      return {
        adjustment: {
          type: 'brightness/contrast',
          brightness: clamp(params.brightness, -150, 150, 0),
          contrast: clamp(params.contrast, -100, 100, 0),
        },
        warning: null,
      };

    case 'levels': {
      const channel: LevelsAdjustmentChannel = {
        shadowInput: clamp(params.inBlack, 0, 253, 0),
        highlightInput: clamp(params.inWhite, 2, 255, 255),
        shadowOutput: clamp(params.outBlack, 0, 255, 0),
        highlightOutput: clamp(params.outWhite, 0, 255, 255),
        midtoneInput: clamp(params.inGamma, 0.01, 9.99, 1),
      };
      const adjustment: AdjustmentLayer = { type: 'levels', channels: [channel] };
      return { adjustment, warning: null };
    }

    case 'curves': {
      // Our curve is stored as a LUT; PSD stores control points.
      let points: { input: number; output: number }[] | null = null;
      if (Array.isArray(params.points) && params.points.length > 0) {
        // `{ x, y }` is the shape the curve editor and createCurveLut use.
        points = params.points.map((p: { x?: number; y?: number; input?: number; output?: number }) => ({
          input: Math.round(clamp(p.input ?? p.x, 0, 255, 0)),
          output: Math.round(clamp(p.output ?? p.y, 0, 255, 0)),
        }));
      } else if (params.masterLut && typeof (params.masterLut as ArrayLike<number>).length === 'number') {
        points = lutToCurvePoints(params.masterLut as ArrayLike<number>);
      }
      if (!points) {
        // An empty Curves layer is a no-op: write the identity curve so the
        // layer still exists and Photoshop shows an editable Curves box.
        points = [
          { input: 0, output: 0 },
          { input: 255, output: 255 },
        ];
      }
      const adjustment: CurvesAdjustment = {
        type: 'curves',
        channels: [points.map((p) => ({ input: p.input, output: p.output }))],
      };
      return { adjustment, warning: null };
    }

    case 'hue-saturation':
      return {
        adjustment: {
          type: 'hue/saturation',
          master: {
            hue: clamp(params.hue, -180, 180, 0),
            saturation: clamp(params.saturation, -100, 100, 0),
            lightness: clamp(params.lightness, -100, 100, 0),
          },
        },
        warning: null,
      };

    case 'invert':
      return { adjustment: { type: 'invert' }, warning: null };

    case 'black-white':
      return {
        adjustment: { type: 'black & white', ...DEFAULT_BLACK_WHITE_MIX },
        warning:
          'Black & White layers are exported with the default mix; this app has no per-channel mix to carry over.',
      };

    case 'threshold':
      return {
        adjustment: { type: 'threshold', level: clamp(params.threshold, 0, 255, 128) },
        warning: null,
      };

    case 'posterize':
      return {
        adjustment: { type: 'posterize', levels: Math.round(clamp(params.levels, 2, 255, 4)) },
        warning: null,
      };

    case 'sepia':
      return {
        adjustment: null,
        warning:
          'Sepia has no Photoshop adjustment-layer equivalent (it is a colour matrix), so it was not written to the PSD.',
      };

    default:
      return {
        adjustment: null,
        warning: `Adjustment "${data.type}" has no PSD equivalent and was not written to the PSD.`,
      };
  }
}

/** PSD adjustment layer → editor adjustment (or a warning when unsupported). */
export function fromPsdAdjustment(adj: AdjustmentLayer): EditorAdjustmentConversion {
  switch (adj.type) {
    case 'brightness/contrast':
      return {
        data: {
          type: 'brightness-contrast',
          params: {
            brightness: clamp(adj.brightness, -150, 150, 0),
            contrast: clamp(adj.contrast, -100, 100, 0),
          },
        },
        warning: null,
      };

    case 'levels': {
      const channel = adj.channels?.[0];
      if (!channel) {
        return { data: { type: 'levels', params: {} }, warning: null };
      }
      return {
        data: {
          type: 'levels',
          params: {
            inBlack: clamp(channel.shadowInput, 0, 253, 0),
            inGamma: clamp(channel.midtoneInput, 0.01, 9.99, 1),
            inWhite: clamp(channel.highlightInput, 2, 255, 255),
            outBlack: clamp(channel.shadowOutput, 0, 255, 0),
            outWhite: clamp(channel.highlightOutput, 0, 255, 255),
          },
        },
        warning: null,
      };
    }

    case 'curves': {
      const channel = adj.channels?.[0];
      if (!channel || channel.length === 0) {
        return { data: { type: 'curves', params: {} }, warning: null };
      }
      const points = channel.map((p) => ({ x: p.input, y: p.output }));
      return {
        data: { type: 'curves', params: { points } },
        warning:
          adj.channels && adj.channels.length > 1
            ? 'Per-channel curves were imported as a single master curve.'
            : null,
        approximated: Boolean(adj.channels && adj.channels.length > 1),
      };
    }

    case 'hue/saturation': {
      const master = adj.master ?? { hue: 0, saturation: 0, lightness: 0 };
      const hasPerChannel = Boolean(
        adj.reds || adj.yellows || adj.greens || adj.cyans || adj.blues || adj.magentas
      );
      return {
        data: {
          type: 'hue-saturation',
          params: {
            hue: clamp(master.hue, -180, 180, 0),
            saturation: clamp(master.saturation, -100, 100, 0),
            lightness: clamp(master.lightness, -100, 100, 0),
          },
        },
        warning: hasPerChannel
          ? 'Per-channel Hue/Saturation ranges were imported as a master adjustment only.'
          : null,
        approximated: hasPerChannel,
      };
    }

    case 'invert':
      return { data: { type: 'invert', params: {} }, warning: null };

    case 'black & white':
      return {
        data: { type: 'black-white', params: {} },
        warning: 'Black & White was imported without its per-channel mix; this app uses luminance.',
        approximated: true,
      };

    case 'threshold':
      return {
        data: { type: 'threshold', params: { threshold: clamp(adj.level, 0, 255, 128) } },
        warning: null,
      };

    case 'posterize':
      return {
        data: { type: 'posterize', params: { levels: Math.round(clamp(adj.levels, 2, 255, 4)) } },
        warning: null,
      };

    default:
      return {
        data: null,
        warning: `Adjustment layer type "${(adj as { type?: string }).type ?? 'unknown'}" is not supported and was skipped.`,
      };
  }
}
