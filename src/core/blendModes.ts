import type { BlendMode } from '../types/editor';

export const BLEND_MODE_OPTIONS: readonly { label: string; value: BlendMode }[] = [
  { label: 'Normal', value: 'source-over' },
  { label: 'Dissolve', value: 'dissolve' },
  { label: 'Darken', value: 'darken' },
  { label: 'Multiply', value: 'multiply' },
  { label: 'Color burn', value: 'color-burn' },
  { label: 'Linear burn', value: 'linear-burn' },
  { label: 'Darker color', value: 'darker-color' },
  { label: 'Lighten', value: 'lighten' },
  { label: 'Screen', value: 'screen' },
  { label: 'Color dodge', value: 'color-dodge' },
  { label: 'Linear dodge (Add)', value: 'linear-dodge' },
  { label: 'Lighter color', value: 'lighter-color' },
  { label: 'Overlay', value: 'overlay' },
  { label: 'Soft light', value: 'soft-light' },
  { label: 'Hard light', value: 'hard-light' },
  { label: 'Vivid light', value: 'vivid-light' },
  { label: 'Linear light', value: 'linear-light' },
  { label: 'Pin light', value: 'pin-light' },
  { label: 'Hard mix', value: 'hard-mix' },
  { label: 'Difference', value: 'difference' },
  { label: 'Exclusion', value: 'exclusion' },
  { label: 'Subtract', value: 'subtract' },
  { label: 'Divide', value: 'divide' },
  { label: 'Hue', value: 'hue' },
  { label: 'Saturation', value: 'saturation' },
  { label: 'Color', value: 'color' },
  { label: 'Luminosity', value: 'luminosity' },
];

/**
 * The 11 Photoshop blend modes that Canvas 2D's `globalCompositeOperation` does
 * not provide natively. PhotoEditooo composites these in pixel space so all 27
 * Photoshop blend modes render faithfully on the canvas and in exports.
 */
export const CUSTOM_BLEND_MODES = [
  'dissolve',
  'linear-burn',
  'linear-dodge',
  'vivid-light',
  'linear-light',
  'pin-light',
  'hard-mix',
  'darker-color',
  'lighter-color',
  'subtract',
  'divide',
] as const;

export type CustomBlendMode = (typeof CUSTOM_BLEND_MODES)[number];

const CUSTOM_SET = new Set<string>(CUSTOM_BLEND_MODES);

export function isCustomBlendMode(mode: BlendMode | string): mode is CustomBlendMode {
  return CUSTOM_SET.has(mode);
}

/** Deterministic per-pixel hash in [0, 1) so Dissolve never flickers on repaint. */
function dissolveHash(x: number, y: number): number {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Per-channel blend function B(cb, cs) for separable custom modes (inputs in 0..1). */
function blendChannel(mode: CustomBlendMode, cb: number, cs: number): number {
  switch (mode) {
    case 'linear-burn':
      return clamp01(cb + cs - 1);
    case 'linear-dodge':
      return clamp01(cb + cs);
    case 'vivid-light':
      if (cs <= 0.5) {
        const d = 2 * cs;
        return d <= 0 ? 0 : clamp01(1 - (1 - cb) / d);
      } else {
        const d = 2 * (1 - cs);
        return d <= 0 ? 1 : clamp01(cb / d);
      }
    case 'linear-light':
      return clamp01(cb + 2 * cs - 1);
    case 'pin-light':
      return cs < 0.5 ? Math.min(cb, 2 * cs) : Math.max(cb, 2 * cs - 1);
    case 'hard-mix':
      return cb + cs >= 1 ? 1 : 0;
    case 'subtract':
      return clamp01(cb - cs);
    case 'divide':
      return cs <= 0 ? 1 : clamp01(cb / cs);
    default:
      return cs;
  }
}

/**
 * Composites `src` over `dst` in-place using a non-native Photoshop blend mode.
 * Implements W3C Compositing Level 1 Porter-Duff blending for premultiplied
 * straight RGBA buffers, so semi-transparent edges blend identically to Photoshop.
 */
export function blendImageData(
  dst: ImageData,
  src: ImageData,
  mode: CustomBlendMode,
  opacity = 1,
  originX = 0,
  originY = 0
): void {
  const width = Math.min(dst.width, src.width);
  const height = Math.min(dst.height, src.height);
  const dData = dst.data;
  const sData = src.data;
  const op = clamp01(opacity);
  if (op <= 0 || width <= 0 || height <= 0) return;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * dst.width + x) * 4;
      const j = (y * src.width + x) * 4;
      const rawAs = (sData[j + 3] / 255) * op;
      if (rawAs <= 0) continue;

      if (mode === 'dissolve') {
        if (dissolveHash(originX + x, originY + y) < rawAs) {
          dData[i] = sData[j];
          dData[i + 1] = sData[j + 1];
          dData[i + 2] = sData[j + 2];
          dData[i + 3] = 255;
        }
        continue;
      }

      const ab = dData[i + 3] / 255;
      const as = rawAs;
      const br = dData[i] / 255;
      const bg = dData[i + 1] / 255;
      const bb = dData[i + 2] / 255;
      const sr = sData[j] / 255;
      const sg = sData[j + 1] / 255;
      const sb = sData[j + 2] / 255;

      let rr: number;
      let rg: number;
      let rb: number;
      if (mode === 'darker-color') {
        const sumB = br + bg + bb;
        const sumS = sr + sg + sb;
        if (sumS < sumB) {
          rr = sr;
          rg = sg;
          rb = sb;
        } else {
          rr = br;
          rg = bg;
          rb = bb;
        }
      } else if (mode === 'lighter-color') {
        const sumB = br + bg + bb;
        const sumS = sr + sg + sb;
        if (sumS > sumB) {
          rr = sr;
          rg = sg;
          rb = sb;
        } else {
          rr = br;
          rg = bg;
          rb = bb;
        }
      } else {
        rr = blendChannel(mode, br, sr);
        rg = blendChannel(mode, bg, sg);
        rb = blendChannel(mode, bb, sb);
      }

      const ao = as + ab * (1 - as);
      if (ao <= 0) continue;

      // W3C formula: Co = (as*(1-ab)*Cs + ab*(1-as)*Cb + as*ab*B(Cb,Cs)) / ao
      const wSrc = as * (1 - ab);
      const wDst = ab * (1 - as);
      const wBld = as * ab;

      dData[i] = Math.round(clamp01((wSrc * sr + wDst * br + wBld * rr) / ao) * 255);
      dData[i + 1] = Math.round(clamp01((wSrc * sg + wDst * bg + wBld * rg) / ao) * 255);
      dData[i + 2] = Math.round(clamp01((wSrc * sb + wDst * bb + wBld * rb) / ao) * 255);
      dData[i + 3] = Math.round(clamp01(ao) * 255);
    }
  }
}

/**
 * Composites a source canvas onto `ctx` using a non-native Photoshop blend mode.
 * Reads only the overlapping bounding region to stay fast on large documents.
 */
export function compositeCustomBlend(
  ctx: CanvasRenderingContext2D,
  source: HTMLCanvasElement,
  dx: number,
  dy: number,
  mode: CustomBlendMode,
  opacity: number
): void {
  const dstW = ctx.canvas.width;
  const dstH = ctx.canvas.height;
  if (dstW <= 0 || dstH <= 0 || source.width <= 0 || source.height <= 0) return;

  const rx0 = Math.max(0, Math.floor(dx));
  const ry0 = Math.max(0, Math.floor(dy));
  const rx1 = Math.min(dstW, Math.ceil(dx + source.width));
  const ry1 = Math.min(dstH, Math.ceil(dy + source.height));
  const rw = rx1 - rx0;
  const rh = ry1 - ry0;
  if (rw <= 0 || rh <= 0) return;

  const scratch = document.createElement('canvas');
  scratch.width = rw;
  scratch.height = rh;
  const sCtx = scratch.getContext('2d');
  if (!sCtx) {
    scratch.width = 0;
    scratch.height = 0;
    return;
  }

  try {
    sCtx.drawImage(source, Math.floor(dx) - rx0, Math.floor(dy) - ry0);
    const dstImg = ctx.getImageData(rx0, ry0, rw, rh);
    const srcImg = sCtx.getImageData(0, 0, rw, rh);
    blendImageData(dstImg, srcImg, mode, opacity, rx0, ry0);
    ctx.putImageData(dstImg, rx0, ry0);
  } catch {
    // Graceful fallback in restricted/tainted canvas environments.
    ctx.save();
    ctx.globalAlpha = clamp01(opacity);
    ctx.globalCompositeOperation = 'source-over';
    ctx.drawImage(source, dx, dy);
    ctx.restore();
  } finally {
    scratch.width = 0;
    scratch.height = 0;
  }
}
