import { Adjustments } from './Adjustments';

export type LookId =
  | 'vivid'
  | 'bw'
  | 'noir'
  | 'sepia'
  | 'warm'
  | 'cool'
  | 'fade'
  | 'matte'
  | 'vintage'
  | 'cinematic'
  | 'high-contrast'
  | 'soft';

export interface LookPreset {
  id: LookId;
  name: string;
  description: string;
  apply: (target: ImageData) => void;
}

const NOIR_CURVE_LUT = Adjustments.createCurveLut([
  { x: 0, y: 0 },
  { x: 52, y: 24 },
  { x: 128, y: 124 },
  { x: 204, y: 232 },
  { x: 255, y: 255 },
]);

const FADE_CURVE_LUT = Adjustments.createCurveLut([
  { x: 0, y: 24 },
  { x: 64, y: 74 },
  { x: 192, y: 198 },
  { x: 255, y: 240 },
]);

const HIGH_CONTRAST_LUT = Adjustments.createCurveLut([
  { x: 0, y: 0 },
  { x: 56, y: 34 },
  { x: 196, y: 222 },
  { x: 255, y: 255 },
]);

export const LOOK_PRESETS: LookPreset[] = [
  {
    id: 'vivid',
    name: 'Vivid',
    description: 'Punchy color and crisp contrast',
    apply: (img) => {
      Adjustments.applyProAdjustments(img, {
        contrast: 18,
        clarity: 14,
        vibrance: 40,
        saturation: 25,
      });
    },
  },
  {
    id: 'bw',
    name: 'B&W',
    description: 'Clean monochrome with balanced midtones',
    apply: (img) => {
      Adjustments.applyGrayscale(img);
      Adjustments.applyProAdjustments(img, {
        contrast: 12,
        clarity: 10,
      });
    },
  },
  {
    id: 'noir',
    name: 'Noir',
    description: 'Deep shadows and dramatic monochrome',
    apply: (img) => {
      Adjustments.applyChannelMixer(img, {
        monochrome: true,
        mono: { r: 30, g: 55, b: 15, constant: 0 },
      });
      Adjustments.applyCurves(img, NOIR_CURVE_LUT);
    },
  },
  {
    id: 'sepia',
    name: 'Sepia',
    description: 'Classic warm archival tone',
    apply: (img) => {
      Adjustments.applySepia(img);
      Adjustments.applyProAdjustments(img, {
        exposure: 4,
        contrast: 8,
      });
    },
  },
  {
    id: 'warm',
    name: 'Warm',
    description: 'Golden sunlight and gentle warmth',
    apply: (img) => {
      Adjustments.applyProAdjustments(img, {
        exposure: 4,
        temperature: 34,
        tint: 6,
        vibrance: 16,
      });
    },
  },
  {
    id: 'cool',
    name: 'Cool',
    description: 'Crisp blue balance and airy highlights',
    apply: (img) => {
      Adjustments.applyProAdjustments(img, {
        contrast: 8,
        highlights: 8,
        temperature: -36,
        tint: -6,
      });
    },
  },
  {
    id: 'fade',
    name: 'Fade',
    description: 'Lifted blacks with soft muted color',
    apply: (img) => {
      Adjustments.applyCurves(img, FADE_CURVE_LUT);
      Adjustments.applyProAdjustments(img, {
        contrast: -10,
        saturation: -18,
      });
    },
  },
  {
    id: 'matte',
    name: 'Matte',
    description: 'Flat filmic shadows and tamed highlights',
    apply: (img) => {
      Adjustments.applyProAdjustments(img, {
        contrast: -14,
        highlights: -12,
        blacks: 24,
        clarity: 10,
        saturation: -12,
      });
    },
  },
  {
    id: 'vintage',
    name: 'Vintage',
    description: 'Warm nostalgic print with gentle grain tone',
    apply: (img) => {
      Adjustments.applyColorBalance(
        img,
        { cyanRed: -10, magentaGreen: 4, yellowBlue: -16 },
        { cyanRed: 12, magentaGreen: 2, yellowBlue: -14 },
        { cyanRed: 14, magentaGreen: 0, yellowBlue: -18 },
        true
      );
      Adjustments.applyProAdjustments(img, {
        contrast: -8,
        blacks: 14,
        saturation: -15,
      });
    },
  },
  {
    id: 'cinematic',
    name: 'Cinematic',
    description: 'Teal shadows and warm orange highlights',
    apply: (img) => {
      Adjustments.applyColorBalance(
        img,
        { cyanRed: -26, magentaGreen: 6, yellowBlue: 22 },
        { cyanRed: 0, magentaGreen: 0, yellowBlue: 0 },
        { cyanRed: 26, magentaGreen: 6, yellowBlue: -22 },
        true
      );
      Adjustments.applyProAdjustments(img, {
        contrast: 18,
        clarity: 12,
        vibrance: 24,
      });
    },
  },
  {
    id: 'high-contrast',
    name: 'High Contrast',
    description: 'Bold S-curve tonal separation',
    apply: (img) => {
      Adjustments.applyCurves(img, HIGH_CONTRAST_LUT);
      Adjustments.applyProAdjustments(img, {
        clarity: 20,
      });
    },
  },
  {
    id: 'soft',
    name: 'Soft',
    description: 'Gentle glow with lifted shadows',
    apply: (img) => {
      Adjustments.applyProAdjustments(img, {
        brightness: 8,
        contrast: -14,
        highlights: -10,
        shadows: 18,
        clarity: -16,
        gamma: 1.06,
      });
    },
  },
];

export function getLookPreset(lookId: LookId): LookPreset | undefined {
  return LOOK_PRESETS.find((preset) => preset.id === lookId);
}

function cloneImageData(source: ImageData): ImageData {
  const copyData = new Uint8ClampedArray(source.data);
  if (typeof ImageData !== 'undefined') {
    return new ImageData(copyData, source.width, source.height);
  }
  return {
    width: source.width,
    height: source.height,
    data: copyData,
    colorSpace: source.colorSpace ?? 'srgb',
  } as ImageData;
}

/**
 * Applies a preset look to a copy of `imageData`, blending the result with the
 * original by `intensity` (0–100). Leaves alpha untouched and returns an exact
 * identity copy at intensity 0.
 */
export function applyLook(
  imageData: ImageData,
  lookId: LookId,
  intensity: number = 100
): ImageData {
  const result = cloneImageData(imageData);
  const clampedIntensity = Math.max(0, Math.min(100, Number.isFinite(intensity) ? intensity : 100));
  if (clampedIntensity === 0) {
    return result;
  }

  const preset = getLookPreset(lookId);
  if (!preset) {
    return result;
  }

  preset.apply(result);

  const orig = imageData.data;
  const out = result.data;
  const len = out.length;

  if (clampedIntensity < 100) {
    const t = clampedIntensity / 100;
    const invT = 1 - t;
    for (let i = 0; i < len; i += 4) {
      out[i] = Math.round(orig[i] * invT + out[i] * t);
      out[i + 1] = Math.round(orig[i + 1] * invT + out[i + 1] * t);
      out[i + 2] = Math.round(orig[i + 2] * invT + out[i + 2] * t);
      out[i + 3] = orig[i + 3];
    }
  } else {
    for (let i = 3; i < len; i += 4) {
      out[i] = orig[i];
    }
  }

  return result;
}
