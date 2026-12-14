/**
 * Texture overlays, drawn from noise so nothing is downloaded. Each texture is
 * gray around 128, the value that Overlay, Soft light and Hard light leave
 * unchanged: only the texture's detail shows on the photo.
 *
 * Sizes are in document pixels, so a preview drawn small (`sampleScale` > 1)
 * shows the same pattern as the full-size layer.
 */

export type TextureKind = 'grain' | 'paper' | 'canvas' | 'concrete' | 'dust' | 'grunge';
export type TextureBlend = 'overlay' | 'soft-light' | 'hard-light';

export interface TextureOptions {
  kind: TextureKind;
  /** Pattern size multiplier, 0.5…4. */
  scale: number;
  /** Detail contrast, 0…1. The layer's opacity is the overall strength. */
  contrast: number;
  seed: number;
}

export interface TextureInfo {
  kind: TextureKind;
  label: string;
  hint: string;
  blend: TextureBlend;
  /** Layer opacity to start from. */
  strength: number;
}

export const TEXTURES: TextureInfo[] = [
  { kind: 'grain', label: 'Film grain', hint: 'Fine photographic grain', blend: 'overlay', strength: 0.35 },
  { kind: 'paper', label: 'Paper', hint: 'Soft mottled paper with fibres', blend: 'soft-light', strength: 0.7 },
  { kind: 'canvas', label: 'Canvas', hint: 'Woven painting canvas', blend: 'soft-light', strength: 0.6 },
  { kind: 'concrete', label: 'Concrete', hint: 'Rough stone with small pits', blend: 'soft-light', strength: 0.65 },
  { kind: 'dust', label: 'Dust & scratches', hint: 'Old film specks and scratches', blend: 'overlay', strength: 0.6 },
  { kind: 'grunge', label: 'Grunge', hint: 'Stains and worn patches', blend: 'soft-light', strength: 0.6 },
];

export const DEFAULT_TEXTURE: TextureOptions = { kind: 'grain', scale: 1, contrast: 0.6, seed: 1 };

// ---------------------------------------------------------------- noise

/** Integer hash to 0…1. */
function hash(x: number, y: number, seed: number): number {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(seed | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

/** Smooth value noise, 0…1, one lattice cell per unit. */
function noise(x: number, y: number, seed: number): number {
  const ix = Math.floor(x), iy = Math.floor(y);
  let fx = x - ix, fy = y - iy;
  fx = fx * fx * (3 - 2 * fx);
  fy = fy * fy * (3 - 2 * fy);
  const a = hash(ix, iy, seed), b = hash(ix + 1, iy, seed);
  const c = hash(ix, iy + 1, seed), d = hash(ix + 1, iy + 1, seed);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** Fractal noise, about 0…1: `octaves` layers, each half the size. */
function fbm(x: number, y: number, octaves: number, seed: number): number {
  let sum = 0, amp = 0.5, norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += noise(x, y, seed + o * 101) * amp;
    norm += amp;
    x *= 2;
    y *= 2;
    amp *= 0.5;
  }
  return sum / norm;
}

// ------------------------------------------------------------ textures

/** Gray value (0…255, 128 = no change) at output pixel (x, y). */
type Sampler = (x: number, y: number) => number;

/**
 * A smooth noise field over the output, computed on a coarse grid and read
 * back bilinearly: features `minFeature` doc px and larger come out the same,
 * at a fraction of the cost of evaluating every pixel.
 */
function field(
  fn: (u: number, v: number) => number,
  minFeature: number,
  width: number,
  height: number,
  sampleScale: number
): Sampler {
  const step = Math.max(1, Math.floor(minFeature / (3 * sampleScale)));
  if (step === 1) return (x, y) => fn(x * sampleScale, y * sampleScale);
  const gw = Math.ceil(width / step) + 2, gh = Math.ceil(height / step) + 2;
  const grid = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++)
    for (let gx = 0; gx < gw; gx++) grid[gy * gw + gx] = fn(gx * step * sampleScale, gy * step * sampleScale);
  return (x, y) => {
    const fx = x / step, fy = y / step;
    const ix = fx | 0, iy = fy | 0;
    const tx = fx - ix, ty = fy - iy;
    const i = iy * gw + ix;
    const a = grid[i], b = grid[i + 1], c = grid[i + gw], d = grid[i + gw + 1];
    return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
  };
}

const TILE = 512;

/**
 * Fine detail (a few px) as a repeating 512 px tile. Repeats of small random
 * detail do not show, and the large features on top never repeat. Small
 * outputs such as previews are evaluated directly.
 */
function fine(fn: (u: number, v: number) => number, width: number, height: number, ss: number): Sampler {
  if (ss !== 1 || width * height <= TILE * TILE * 2) return (x, y) => fn(x * ss, y * ss);
  const tile = new Float32Array(TILE * TILE);
  for (let v = 0; v < TILE; v++) for (let u = 0; u < TILE; u++) tile[v * TILE + u] = fn(u, v);
  return (x, y) => tile[(y & (TILE - 1)) * TILE + (x & (TILE - 1))];
}

function sampler(opts: TextureOptions, width: number, height: number, ss: number): Sampler {
  const s = Math.max(0.25, Math.min(8, opts.scale));
  const k = Math.max(0, Math.min(1, opts.contrast)) * 2;
  const seed = opts.seed | 0;
  const F = (fn: (u: number, v: number) => number, minFeature: number) =>
    minFeature <= 6 ? fine(fn, width, height, ss) : field(fn, minFeature, width, height, ss);
  switch (opts.kind) {
    case 'grain': {
      // Two hashes summed: a bell-shaped grain rather than flat white noise.
      const grain = F((u, v) => {
        const gx = Math.floor(u / s), gy = Math.floor(v / s);
        return hash(gx, gy, seed) + hash(gx, gy, seed + 7) - 1;
      }, 1);
      return (x, y) => 128 + grain(x, y) * 70 * k;
    }
    case 'paper': {
      const mottle = F((u, v) => fbm(u / (90 * s), v / (90 * s), 4, seed) - 0.5, 11 * s);
      const fibre = F((u, v) => noise(u / (1.5 * s), v / (18 * s), seed + 3) - 0.5, 1.5 * s);
      const fleck = F((u, v) => hash(Math.floor(u / s), Math.floor(v / s), seed + 5) - 0.5, 1);
      return (x, y) => 128 + (mottle(x, y) * 60 + fibre(x, y) * 26 + fleck(x, y) * 14) * k;
    }
    case 'canvas': {
      const slub = F((u, v) => noise(u / (3 * s), v / (40 * s), seed) - 0.5, 3 * s);
      const p = 7 * s;
      // Threads run across and down, passing over and under in a checker. Each
      // depends on one axis only, so both are worked out once per row / column.
      const down = new Float32Array(width), col = new Int32Array(width);
      for (let x = 0; x < width; x++) {
        down[x] = Math.sin((Math.PI * x * ss) / p) ** 2;
        col[x] = Math.floor((x * ss) / p);
      }
      let rowY = -1, across = 0, row = 0;
      return (x, y) => {
        if (y !== rowY) {
          rowY = y;
          across = Math.sin((Math.PI * y * ss) / p) ** 2;
          row = Math.floor((y * ss) / p);
        }
        const weave = (col[x] + row) % 2 === 0 ? across * 0.7 + down[x] * 0.3 : down[x] * 0.7 + across * 0.3;
        return 128 + ((weave - 0.5) * 70 + slub(x, y) * 24) * k;
      };
    }
    case 'concrete': {
      const big = F((u, v) => fbm(u / (120 * s), v / (120 * s), 4, seed) - 0.5, 15 * s);
      const rough = F((u, v) => fbm(u / (6 * s), v / (6 * s), 3, seed + 11) - 0.5, 1.5 * s);
      const pitField = F((u, v) => noise(u / (4 * s), v / (4 * s), seed + 13), 4 * s);
      return (x, y) => {
        const pit = pitField(x, y);
        const pits = pit > 0.86 ? -(pit - 0.86) * 500 : 0;
        return 128 + (big(x, y) * 70 + rough(x, y) * 50 + pits) * k;
      };
    }
    case 'dust': {
      const speckField = F((u, v) => noise(u / (2.2 * s), v / (2.2 * s), seed), 2.2 * s);
      const darkField = F((u, v) => noise(u / (3 * s), v / (3 * s), seed + 17), 3 * s);
      return (x, y) => {
        let g = 0;
        const speck = speckField(x, y);
        if (speck > 0.9) g += (speck - 0.9) * 1400;
        const dark = darkField(x, y);
        if (dark > 0.93) g -= (dark - 0.93) * 1400;
        // A few long vertical scratches that fade in and out.
        const col = Math.floor((x * ss) / Math.max(1, s));
        if (hash(col, 0, seed + 19) < 0.0035) {
          const along = noise(col * 0.37, (y * ss) / (260 * s), seed + 23);
          if (along > 0.45) g += (along - 0.45) * 260;
        }
        return 128 + Math.max(-120, Math.min(120, g)) * k;
      };
    }
    case 'grunge': {
      const stainField = F((u, v) => fbm(u / (160 * s), v / (160 * s), 5, seed), 10 * s);
      const wear = F((u, v) => fbm(u / (14 * s), v / (14 * s), 3, seed + 29) - 0.5, 3.5 * s);
      const grit = F((u, v) => hash(Math.floor(u / s), Math.floor(v / s), seed + 31) - 0.5, 1);
      return (x, y) => {
        const stain = stainField(x, y);
        const blotch = stain > 0.55 ? -(stain - 0.55) * 380 : 0;
        return 128 + (blotch + wear(x, y) * 50 + grit(x, y) * 22) * k;
      };
    }
  }
}

/**
 * Draws a texture into RGBA `data` (`width` × `height`). Pixel (x, y) shows the
 * texture at document point (x · sampleScale, y · sampleScale).
 */
export function renderTexture(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  opts: TextureOptions,
  sampleScale = 1
): void {
  const at = sampler(opts, width, height, sampleScale);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const g = at(x, y);
      const i = (y * width + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = g;
      data[i + 3] = 255;
    }
  }
}
