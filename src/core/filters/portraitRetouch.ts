/**
 * Portrait retouch on skin only: edge-preserving smoothing that keeps fine
 * texture (so skin does not turn to plastic), evening out blotchy colour, and
 * a gentle lift. `skin` is 0..1 per pixel at image size.
 */
import { boxMean, guidedCoefficients } from '../ai/MatteRefine';

export interface RetouchSettings {
  /** 0..100: how much blemishes and uneven texture are smoothed. */
  smooth: number;
  /** 0..100: how much red or blotchy patches are evened toward the skin's own colour. */
  tone: number;
  /** 0..100: how much the skin is brightened. */
  brighten: number;
}

export const DEFAULT_RETOUCH: RetouchSettings = { smooth: 55, tone: 35, brighten: 20 };

/** Below this share of the frame there is no skin worth retouching. */
export const MIN_SKIN_SHARE = 0.003;

export function retouchPortrait(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  skin: Float32Array,
  settings: RetouchSettings
): Uint8ClampedArray<ArrayBuffer> {
  const n = width * height;
  const out = new Uint8ClampedArray(new ArrayBuffer(n * 4));
  out.set(rgba);
  const s = Math.min(1, Math.max(0, settings.smooth / 100));
  const t = Math.min(1, Math.max(0, settings.tone / 100));
  const b = Math.min(1, Math.max(0, settings.brighten / 100));
  if (s === 0 && t === 0 && b === 0) return out;

  const edge = Math.max(width, height);
  const radius = Math.max(2, Math.round(edge / 260));
  const eps = (0.02 + 0.1 * s) ** 2;
  const toneRadius = Math.max(4, Math.round(edge / 60));
  const fineRadius = Math.max(1, Math.round(radius / 3));

  const channel = new Float32Array(n);
  const smooth = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const fine = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  const broad = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let c = 0; c < 3; c++) {
    for (let i = 0; i < n; i++) channel[i] = rgba[i * 4 + c] / 255;
    // Self-guided filter: flattens blemishes, keeps real edges (eyes, lips, jaw).
    const { a, b: bb } = guidedCoefficients(channel, channel, width, height, radius, eps);
    for (let i = 0; i < n; i++) smooth[c][i] = a[i] * channel[i] + bb[i];
    // Finest texture (pores) is added back so the skin still looks like skin.
    boxMean(channel, width, height, fineRadius, fine[c]);
    for (let i = 0; i < n; i++) fine[c][i] = channel[i] - fine[c][i];
    if (t > 0) boxMean(channel, width, height, toneRadius, broad[c]);
  }

  for (let i = 0; i < n; i++) {
    const m = skin[i];
    if (m <= 0.002) continue;
    const o = i * 4;
    let r = rgba[o] / 255;
    let g = rgba[o + 1] / 255;
    let bl = rgba[o + 2] / 255;
    if (s > 0) {
      const k = s * m;
      const keep = 0.5;
      r += k * (smooth[0][i] + fine[0][i] * keep - r);
      g += k * (smooth[1][i] + fine[1][i] * keep - g);
      bl += k * (smooth[2][i] + fine[2][i] * keep - bl);
    }
    if (t > 0) {
      // Move colour (not brightness) toward the skin's broad colour.
      const y = 0.299 * r + 0.587 * g + 0.114 * bl;
      const by = 0.299 * broad[0][i] + 0.587 * broad[1][i] + 0.114 * broad[2][i];
      const k = t * m * 0.6;
      r += k * (broad[0][i] - by - (r - y));
      g += k * (broad[1][i] - by - (g - y));
      bl += k * (broad[2][i] - by - (bl - y));
    }
    if (b > 0) {
      // Soft lift that spares highlights.
      const k = b * m * 0.25;
      r += k * r * (1 - r);
      g += k * g * (1 - g);
      bl += k * bl * (1 - bl);
    }
    out[o] = r * 255;
    out[o + 1] = g * 255;
    out[o + 2] = bl * 255;
  }
  return out;
}
