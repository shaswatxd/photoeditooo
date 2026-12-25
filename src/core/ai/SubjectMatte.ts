import { AiCancelled } from './aiCancel';
import { Layer } from '../Layer';
import {
  DownloadError,
  segmentAtPoints,
  segmentSkin,
  segmentSubject,
  detectFaces,
  SegmentEngine,
  MaskEngine,
  RawAlphaMask,
  DetectedFace,
} from './MediaPipeSegmenter';
import {
  boxMean,
  corePoint,
  flattenedLuma,
  looksLikePerson,
  maskCrispness,
  MERGE_CRISPNESS,
  mergeConfidence,
  OBJECT_PROBES,
  objectScore,
  plausibleObjectMask,
  keepClickedRegion,
  keepSupportedRegions,
  refineMatte,
} from './MatteRefine';
import { estimateLayerDepth } from './DepthEstimator';
import { resizeMap, skyConfidence } from './depthMaps';
import { segmentPersonOnCpu } from './CpuSelfieSegmenter';
import { yieldToPaint } from '../../store/useProgressStore';
import { useSettingsStore } from '../../store/useSettingsStore';

export type SubjectMatteProgress = (percent: number, detail: string) => void;

export interface SubjectMatte {
  /** Alpha 0..255 at layer resolution, one byte per pixel, row-major. */
  alpha: Uint8ClampedArray;
  width: number;
  height: number;
  engine: MaskEngine;
  /** Foreground share of the frame as reported by the model. */
  coverage: number;
}

/** Model input is 256x256; anything above this only costs time. */
const SEG_MAX_EDGE = 1024;
/** Below this the model probably saw no real subject — try the next engine. */
const MIN_USABLE_COVERAGE = 0.02;
/** Below this there is essentially nothing to cut out. */
const GIVE_UP_COVERAGE = 0.004;
/** A pixel this faint or fainter reads as gone. */
const MIN_VISIBLE_ALPHA = 20;
/** A cut-out that keeps less than this share of the layer visible is rejected. */
const MIN_VISIBLE_SHARE = 0.001;
/** A matte keeping at least this share of the frame found no subject. */
const MAX_SUBJECT_SHARE = 0.98;
/** Probes scoring at least this share of the best probe join the cut-out. */
const PROBE_MERGE_SHARE = 0.5;

function preferredEngines(): SegmentEngine[] {
  // Default to the compact models (selfie ~250 KB, deeplab ~1.2 MB).
  // The 16 MB multiclass model is only fetched when explicitly enabled in Settings.
  const highQuality = useSettingsStore.getState().highQualitySegmentation;
  return highQuality ? ['selfie-multiclass', 'selfie', 'deeplab'] : ['selfie', 'deeplab'];
}

function drawScaled(source: HTMLCanvasElement, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  // Flatten transparency onto white: the models expect an opaque photo.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(source, 0, 0, width, height);
  return canvas;
}

function upsampleAlpha(
  source: Float32Array,
  sw: number,
  sh: number,
  dw: number,
  dh: number
): Uint8ClampedArray {
  const out = new Uint8ClampedArray(dw * dh);
  const scaleX = sw / dw;
  const scaleY = sh / dh;

  for (let y = 0; y < dh; y++) {
    const fy = Math.min(sh - 1, Math.max(0, (y + 0.5) * scaleY - 0.5));
    const y0 = Math.floor(fy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const wy = fy - y0;
    const rowOffset = y * dw;

    for (let x = 0; x < dw; x++) {
      const fx = Math.min(sw - 1, Math.max(0, (x + 0.5) * scaleX - 0.5));
      const x0 = Math.floor(fx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const wx = fx - x0;

      const topLeft = source[y0 * sw + x0];
      const topRight = source[y0 * sw + x1];
      const bottomLeft = source[y1 * sw + x0];
      const bottomRight = source[y1 * sw + x1];

      const top = topLeft + (topRight - topLeft) * wx;
      const bottom = bottomLeft + (bottomRight - bottomLeft) * wx;
      out[rowOffset + x] = Math.round((top + (bottom - top) * wy) * 255);
    }
  }
  return out;
}

/** Separable box blur with clamped edges, radius 1-2 px. */
function boxBlur(alpha: Uint8ClampedArray, width: number, height: number, radius: number): void {
  if (radius <= 0) return;
  const window = radius * 2 + 1;
  const temp = new Uint8ClampedArray(alpha.length);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        const sx = Math.min(width - 1, Math.max(0, x + k));
        sum += alpha[row + sx];
      }
      temp[row + x] = sum / window;
    }
  }

  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        const sy = Math.min(height - 1, Math.max(0, y + k));
        sum += temp[sy * width + x];
      }
      alpha[y * width + x] = sum / window;
    }
  }
}

/**
 * A 256x256 model mask, stretched to a 4000px photo, would give a ~40px wide
 * dinner-plate edge. Tightening the soft band first and then re-softening by a
 * pixel keeps hair detail readable without the halo.
 */
function refineAlpha(alpha: Uint8ClampedArray, width: number, height: number, edge: number): void {
  const lo = 0.32;
  const hi = 0.68;

  for (let i = 0; i < alpha.length; i++) {
    const v = alpha[i] / 255;
    const t = (v - lo) / (hi - lo);
    const s = t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t);
    alpha[i] = Math.round(s * 255);
  }

  boxBlur(alpha, width, height, edge > 1200 ? 2 : 1);

  for (let i = 0; i < alpha.length; i++) {
    if (alpha[i] < 10) alpha[i] = 0;
  }
}

/** Grey guide image (0..1) at the mask's resolution, from the canvas the model saw. */
function guideLuma(source: HTMLCanvasElement, width: number, height: number): Float32Array {
  let canvas = source;
  if (source.width !== width || source.height !== height) {
    canvas = drawScaled(source, width, height);
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2d context unavailable');
  const data = ctx.getImageData(0, 0, width, height).data;
  const guide = new Float32Array(width * height);
  for (let i = 0; i < guide.length; i++) guide[i] = flattenedLuma(data, i * 4);
  return guide;
}

function pickBest(candidates: RawAlphaMask[]): RawAlphaMask | null {
  let best: RawAlphaMask | null = null;
  for (const candidate of candidates) {
    if (!best || candidate.coverage > best.coverage) best = candidate;
  }
  return best;
}

function prepareModelCanvas(layer: Layer): { canvas: HTMLCanvasElement; scale: number } | null {
  const width = layer.width;
  const height = layer.height;
  if (!width || !height) return null;

  const edge = Math.max(width, height);
  const scale = Math.min(1, SEG_MAX_EDGE / edge);
  const segWidth = Math.max(32, Math.round(width * scale));
  const segHeight = Math.max(32, Math.round(height * scale));

  try {
    return { canvas: drawScaled(layer.canvas, segWidth, segHeight), scale };
  } catch {
    return null;
  }
}

/**
 * Detects faces on a layer using MediaPipe BlazeFace (~230 KB).
 * Returns face boxes in layer pixel coordinates, or throws if MediaPipe cannot load.
 */
export async function detectSubjectFaces(
  layer: Layer,
  onProgress?: SubjectMatteProgress
): Promise<DetectedFace[]> {
  onProgress?.(15, 'Preparing image for face detection…');
  await yieldToPaint();

  const prepared = prepareModelCanvas(layer);
  if (!prepared) return [];

  const detections = await detectFaces(prepared.canvas, (stage) => {
    if (stage === 'loading-model') {
      onProgress?.(35, 'Loading face detector model…');
    } else {
      onProgress?.(68, 'Detecting faces…');
    }
  });

  const invScale = 1 / prepared.scale;
  return detections.map((d) => ({
    x: d.x * invScale,
    y: d.y * invScale,
    width: d.width * invScale,
    height: d.height * invScale,
    score: d.score,
  }));
}

/**
 * Computes a soft foreground matte for a layer from the person and
 * general-object models. Returns null when the models ran but found no clear
 * subject, and throws when no model could run, so callers use the classic
 * saliency pass only when the models are unavailable.
 */
export async function computeSubjectMatte(
  layer: Layer,
  onProgress?: SubjectMatteProgress
): Promise<SubjectMatte | null> {
  const width = layer.width;
  const height = layer.height;
  if (!width || !height) return null;

  onProgress?.(12, 'Preparing image for AI segmentation…');
  await yieldToPaint();

  const prepared = prepareModelCanvas(layer);
  if (!prepared) return null;
  const source = prepared.canvas;
  const edge = Math.max(width, height);

  // deeplab is a broad-class model: with the general-object model on hand it
  // only matters as a last resort, so it is not loaded up front.
  const engines = preferredEngines().filter((engine) => engine !== 'deeplab');
  const attempts: RawAlphaMask[] = [];
  for (let i = 0; i < engines.length; i++) {
    const engine = engines[i];
    const basePct = 22 + Math.round((i / engines.length) * 32);
    let mask: RawAlphaMask | null;
    try {
      mask = await segmentSubject(source, engine, (stage) => {
        if (stage === 'loading-model') {
          onProgress?.(basePct, 'Loading on-device AI model…');
        } else {
          onProgress?.(basePct + 18, 'Detecting subject…');
        }
      });
    } catch (error) {
      if (error instanceof DownloadError || error instanceof AiCancelled) throw error;
      mask = null;
    }
    if (!mask) continue;
    attempts.push(mask);
    if (mask.coverage >= MIN_USABLE_COVERAGE) break;
  }
  if (attempts.length === 0) {
    // MediaPipe could not run (it needs WebGL): run the person model on the CPU.
    try {
      attempts.push(
        await segmentPersonOnCpu(source, (stage) => {
          onProgress?.(
            stage === 'loading-model' ? 22 : 40,
            stage === 'loading-model' ? 'Loading on-device AI model…' : 'Detecting subject…'
          );
        })
      );
    } catch {
      // No CPU runtime either: the caller's classic pass runs.
    }
  }

  const person = pickBest(attempts);
  let hasPerson = !!person && person.coverage >= MIN_USABLE_COVERAGE;
  if (person && hasPerson) {
    // Person models misfire on objects; a face (or a very sure mask) confirms.
    let faces: number;
    try {
      faces = (await detectFaces(source)).length;
    } catch {
      faces = 0;
    }
    hasPerson = looksLikePerson(person.alpha, faces);
  }

  // The general-object model fills in what person models miss (aprons,
  // headwraps) and handles photos with no person at all (products, pets).
  let object: RawAlphaMask | null = null;
  let objectModelRan = false;
  const onObjectStage = (stage: 'loading-model' | 'running-inference') =>
    onProgress?.(stage === 'loading-model' ? 58 : 68, 'Finding the whole subject…');
  try {
    if (hasPerson && person) {
      const point = corePoint(person.alpha, person.width, person.height);
      if (point) object = await segmentAtPoints(source, [point], onObjectStage);
      if (object) objectModelRan = true;
    } else {
      // No person: probe a few central points and keep the most object-like cut.
      let bestScore = -1;
      let probeRgba: Uint8ClampedArray | undefined;
      try {
        probeRgba = source.getContext('2d')?.getImageData(0, 0, source.width, source.height).data;
      } catch {
        probeRgba = undefined;
      }
      const scored: Array<{ mask: RawAlphaMask; score: number; crisp: number }> = [];
      for (const probe of OBJECT_PROBES) {
        const candidate = await segmentAtPoints(source, [probe], onObjectStage);
        if (!candidate) continue;
        objectModelRan = true;
        const sameSize = candidate.width === source.width && candidate.height === source.height;
        const score = objectScore(
          candidate.alpha,
          candidate.width,
          candidate.height,
          sameSize ? probeRgba : undefined
        );
        if (score > 0) scored.push({ mask: candidate, score, crisp: maskCrispness(candidate.alpha) });
        if (score > bestScore) bestScore = score;
      }
      // Parts of one subject can come out as separate probes (a head and a
      // body): merge every probe that scores close to the best one.
      // Merge only clear-cut probes: hazy ones drag floor patches and shadows
      // in between objects. Keep the best probe when none is clear-cut.
      scored.sort((a, b) => b.score - a.score);
      const good = scored.filter(({ score }) => score >= bestScore * PROBE_MERGE_SHARE);
      const crisp = good.filter(({ crisp: c }) => c >= MERGE_CRISPNESS);
      const chosen = (crisp.length > 0 ? crisp : good.slice(0, 1)).map(({ mask }) => mask);
      const base = chosen[0];
      if (base) {
        let alpha = base.alpha;
        for (const mask of chosen.slice(1)) {
          if (mask.width === base.width && mask.height === base.height) {
            alpha = mergeConfidence(alpha, mask.alpha);
          }
        }
        let sum = 0;
        for (let i = 0; i < alpha.length; i++) sum += alpha[i];
        object = { ...base, alpha, coverage: sum / alpha.length };
      }
      if (bestScore < 0) object = null;
    }
  } catch {
    object = null;
  }
  if (object && !plausibleObjectMask(object.coverage)) object = null;

  let generalModelRan = objectModelRan;
  if (!hasPerson && !object && preferredEngines().includes('deeplab')) {
    try {
      const fallback = await segmentSubject(source, 'deeplab', (stage) => {
        onProgress?.(stage === 'loading-model' ? 70 : 74, 'Detecting subject…');
      });
      generalModelRan = true;
      if (fallback) attempts.push(fallback);
    } catch {
      // Unavailable offline — the caller's classic pass still runs.
    }
  }
  const fallbackPerson = hasPerson ? person : pickBest(attempts);

  let best: RawAlphaMask | null = hasPerson ? person : null;
  if (best && object && object.width === best.width && object.height === best.height) {
    const alpha = mergeConfidence(best.alpha, object.alpha);
    let sum = 0;
    for (let i = 0; i < alpha.length; i++) sum += alpha[i];
    best = { ...best, alpha, coverage: sum / alpha.length };
  } else if (!best) {
    best = object ?? fallbackPerson;
  }
  if (!hasPerson && !generalModelRan) {
    // No model that could judge this photo ran (offline, no WebGL for the
    // object model, old browser): a person model alone cannot tell a product
    // from the background, so let the caller use its classic fallback. A null
    // result below means "the models ran and found no subject".
    throw new Error('On-device segmentation models are unavailable');
  }
  if (!best || best.coverage < GIVE_UP_COVERAGE) return null;

  onProgress?.(76, 'Refining edges & hair detail…');
  await yieldToPaint();

  let alpha: Uint8ClampedArray | null;
  try {
    const guide = guideLuma(source, best.width, best.height);
    const rgba = layer.ctx.getImageData(0, 0, width, height).data;
    alpha = refineMatte(best.alpha, guide, best.width, best.height, rgba, width, height);
    // Cleanup found only haze: treat as "no subject" so the caller falls back.
    if (!alpha) return null;
  } catch {
    alpha = null;
  }
  if (!alpha) {
    // Guided refinement unavailable (e.g. tainted canvas) — use the plain soft edge.
    alpha = upsampleAlpha(best.alpha, best.width, best.height, width, height);
    refineAlpha(alpha, width, height, edge);
  }

  // A "subject" covering (almost) the whole frame separates nothing.
  let solid = 0;
  for (let i = 0; i < alpha.length; i++) if (alpha[i] >= 128) solid++;
  if (solid >= alpha.length * MAX_SUBJECT_SHARE) return null;

  onProgress?.(90, 'Finalizing subject matte…');

  return {
    alpha,
    width,
    height,
    engine: best.engine,
    coverage: best.coverage,
  };
}

/**
 * Cuts out the object under one point of the layer (layer pixel coordinates),
 * with the click-to-segment model. Any kind of object, not only people.
 * Returns null when the point is outside the layer or nothing clear was found;
 * throws when the model is unavailable.
 */
export async function computeObjectMatteAt(
  layer: Layer,
  layerX: number,
  layerY: number,
  onProgress?: SubjectMatteProgress
): Promise<SubjectMatte | null> {
  const width = layer.width;
  const height = layer.height;
  if (!width || !height) return null;
  if (layerX < 0 || layerY < 0 || layerX >= width || layerY >= height) return null;

  onProgress?.(15, 'Preparing image…');
  await yieldToPaint();
  const prepared = prepareModelCanvas(layer);
  if (!prepared) return null;
  const source = prepared.canvas;

  const click = { x: (layerX + 0.5) / width, y: (layerY + 0.5) / height };
  const raw = await segmentAtPoints(source, [click], (stage) =>
    onProgress?.(stage === 'loading-model' ? 30 : 60, stage === 'loading-model' ? 'Loading on-device AI model…' : 'Finding the object…')
  );
  if (!raw || raw.coverage < GIVE_UP_COVERAGE) return null;
  const clicked = keepClickedRegion(raw.alpha, raw.width, raw.height, click.x, click.y);
  if (!clicked) return null;
  raw.alpha = clicked;

  onProgress?.(78, 'Refining edges…');
  await yieldToPaint();
  return matteFromConfidence(layer, source, raw);
}

/**
 * Turns model confidence into a full-size matte with edges snapped to the
 * photo. `source` is the picture the model saw. Returns null when nothing,
 * or nearly everything, ended up selected.
 */
function matteFromConfidence(layer: Layer, source: HTMLCanvasElement, raw: RawAlphaMask, maxShare = MAX_SUBJECT_SHARE): SubjectMatte | null {
  const { width, height } = layer;
  let alpha: Uint8ClampedArray | null;
  try {
    const guide = guideLuma(source, raw.width, raw.height);
    const rgba = layer.ctx.getImageData(0, 0, width, height).data;
    alpha = refineMatte(raw.alpha, guide, raw.width, raw.height, rgba, width, height);
  } catch {
    alpha = null;
  }
  if (!alpha) {
    alpha = upsampleAlpha(raw.alpha, raw.width, raw.height, width, height);
    refineAlpha(alpha, width, height, Math.max(width, height));
  }

  let solid = 0;
  for (let i = 0; i < alpha.length; i++) if (alpha[i] >= 128) solid++;
  if (solid === 0 || solid >= alpha.length * maxShare) return null;

  return { alpha, width, height, engine: raw.engine, coverage: raw.coverage };
}

/**
 * Every person in the layer (not other objects), with the people model.
 * Returns null when no one is found; throws when the model is unavailable.
 */
export async function computePeopleMatte(layer: Layer, onProgress?: SubjectMatteProgress): Promise<SubjectMatte | null> {
  onProgress?.(15, 'Preparing image…');
  await yieldToPaint();
  const prepared = prepareModelCanvas(layer);
  if (!prepared) return null;
  const stage = (s: 'loading-model' | 'running-inference') =>
    onProgress?.(s === 'loading-model' ? 30 : 60, s === 'loading-model' ? 'Loading on-device AI model…' : 'Finding people…');
  const multi = await segmentSubject(prepared.canvas, 'selfie-multiclass', stage).catch(() => null);
  const selfie = await segmentSubject(prepared.canvas, 'selfie', stage).catch((error) => {
    if (!multi) throw error;
    return null;
  });
  let raw = multi ?? selfie;
  if (multi && selfie) {
    // The detailed model sometimes sees people in plain walls; keep what the other model backs.
    raw = { ...multi, alpha: keepSupportedRegions(multi.alpha, multi.width, multi.height, selfie.alpha, selfie.width, selfie.height) };
  }
  if (!raw || raw.coverage < GIVE_UP_COVERAGE) return null;
  onProgress?.(78, 'Refining edges…');
  await yieldToPaint();
  return matteFromConfidence(layer, prepared.canvas, raw);
}

/**
 * The sky, from the depth model: what lies "at infinity" and reaches the top
 * edge. Returns null when the photo has no sky; throws when the model is unavailable.
 */
export async function computeSkyMatte(layer: Layer, onProgress?: SubjectMatteProgress): Promise<SubjectMatte | null> {
  const depth = await estimateLayerDepth(layer, onProgress);
  const conf = skyConfidence(depth.raw, depth.width, depth.height);
  if (!conf) return null;
  onProgress?.(78, 'Refining edges…');
  await yieldToPaint();
  const source = drawScaled(layer.canvas, depth.width, depth.height);
  let sum = 0;
  for (const v of conf) sum += v;
  const raw: RawAlphaMask = { alpha: conf, width: depth.width, height: depth.height, engine: 'depth', coverage: sum / conf.length };
  return matteFromConfidence(layer, source, raw, 0.995);
}

/** Multiplies the layer's existing alpha by the matte (non-destructive to colour). */
export function applySubjectMatte(layer: Layer, matte: SubjectMatte): boolean {
  if (matte.width !== layer.width || matte.height !== layer.height) return false;

  let imageData: ImageData;
  try {
    imageData = layer.ctx.getImageData(0, 0, layer.width, layer.height);
  } catch {
    return false;
  }

  const data = imageData.data;
  let removed = 0;
  let visible = 0;

  for (let i = 0, offset = 3; i < matte.alpha.length; i++, offset += 4) {
    const a = matte.alpha[i];
    if (a >= 255) {
      if (data[offset] >= MIN_VISIBLE_ALPHA) visible++;
      continue;
    }
    if (a === 0) {
      if (data[offset] !== 0) {
        data[offset] = 0;
        removed++;
      }
      continue;
    }
    const before = data[offset];
    data[offset] = Math.round((before * a) / 255);
    if (before - data[offset] >= MIN_VISIBLE_ALPHA) removed++;
    if (data[offset] >= MIN_VISIBLE_ALPHA) visible++;
  }

  // A matte that would erase (or all but erase) the layer is a failed
  // detection, not a result: faint 1-19 alpha leftovers look empty too.
  if (visible < Math.max(1, matte.alpha.length * MIN_VISIBLE_SHARE)) return false;
  // A matte that changes (almost) nothing found no background: say so
  // instead of reporting a removal that did not happen.
  if (removed < Math.max(1, matte.alpha.length * MIN_VISIBLE_SHARE)) return false;

  layer.ctx.putImageData(imageData, 0, 0);
  return true;
}

/** Rasterises the matte into a document-space selection (50% cut). */
export function matteToDocumentMask(
  matte: SubjectMatte,
  layerX: number,
  layerY: number,
  docWidth: number,
  docHeight: number
): { mask: Uint8Array; hasPixels: boolean } {
  const mask = new Uint8Array(docWidth * docHeight);
  let hasPixels = false;
  // A moved layer can sit at a fractional position; array indexes must be whole.
  layerX = Math.round(layerX);
  layerY = Math.round(layerY);

  for (let y = 0; y < matte.height; y++) {
    const docY = y + layerY;
    if (docY < 0 || docY >= docHeight) continue;
    const row = y * matte.width;
    const docRow = docY * docWidth;

    for (let x = 0; x < matte.width; x++) {
      if (matte.alpha[row + x] < 128) continue;
      const docX = x + layerX;
      if (docX < 0 || docX >= docWidth) continue;
      mask[docRow + docX] = 255;
      hasPixels = true;
    }
  }

  return { mask, hasPixels };
}

let skinCache: { key: string; skin: Float32Array } | null = null;

/**
 * Face and body skin, 0..1 per layer pixel with a soft edge, from the people
 * model. Returns null when there is no visible skin; throws when the model is
 * unavailable. The last result is kept for the same pixels.
 */
export async function computeSkinMask(layer: Layer, onProgress?: SubjectMatteProgress): Promise<Float32Array | null> {
  layer.settlePixelWrites();
  const key = `${layer.id}|${layer.contentVersion}|${layer.width}x${layer.height}`;
  if (skinCache?.key === key) return skinCache.skin;
  onProgress?.(15, 'Preparing image…');
  await yieldToPaint();
  const prepared = prepareModelCanvas(layer);
  if (!prepared) return null;
  const raw = await segmentSkin(prepared.canvas, (stage) =>
    onProgress?.(stage === 'loading-model' ? 30 : 60, stage === 'loading-model' ? 'Loading on-device AI model…' : 'Finding skin…')
  );
  if (!raw || raw.coverage < 0.003) return null;
  const { width, height } = layer;
  const full = resizeMap(raw.alpha, raw.width, raw.height, width, height);
  const skin = new Float32Array(full.length);
  boxMean(full, width, height, Math.max(1, Math.round(Math.max(width, height) / 400)), skin);
  skinCache = { key, skin };
  return skin;
}
