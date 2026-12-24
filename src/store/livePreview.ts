import type { Layer } from '../core/Layer';
import type { Rect } from '../types/editor';
import { limitToSelection } from '../core/filters/limitToSelection';
import { requestViewportRepaint } from '../core/viewportRepaint';
import { measureViewport } from '../core/viewportSize';
import { filterRunner } from '../core/workers/FilterRunner';
import type { ImageJob } from '../core/workers/filterJob';
import { yieldToMainThread } from '../utils/scheduling';
import { useEditorStore } from './useEditorStore';
import { runWithProgress } from './useProgressStore';

/** A change to pixels that a dialog shows while its sliders move. */
export interface PreviewEffect {
  /** Changes the pixels in place. `scale` is their size compared to the real photo (1 = full size). */
  apply: (pixels: ImageData, scale: number) => void;
  /**
   * For effects that look at neighbouring pixels. Without it, each pixel must depend only on
   * itself, because the photo is then worked through in strips.
   */
  spatial?: {
    /** The same change as a background job, for the whole photo. */
    job: ImageJob;
    /** How far a pixel looks, in photo pixels; 'layer' when it needs the whole photo. */
    reach: number | 'layer';
  };
}

/** Time one preview frame may spend changing pixels. */
const FRAME_MS = 12;
const MIN_FRAME_PIXELS = 200_000;
const MAX_FRAME_PIXELS = 1_500_000;
/** The whole photo is worked through once the sliders have been still this long. */
const SETTLE_MS = 180;
const SLICE_MS = 10;
/** Longer than this and Apply shows a progress bar. */
const PROGRESS_AFTER_MS = 250;
/** Extra screen pixels around the view, so a small pan shows no old edge. */
const VIEW_MARGIN = 48;

interface Proxy {
  key: string;
  rect: Rect;
  scale: number;
  pixels: ImageData;
  /** Selection strength per pixel, or null without a selection. */
  mask: Uint8Array | null;
  canvas: HTMLCanvasElement;
}

function intersect(a: Rect, b: Rect): Rect | null {
  const x = Math.max(a.x, b.x);
  const y = Math.max(a.y, b.y);
  const width = Math.min(a.x + a.width, b.x + b.width) - x;
  const height = Math.min(a.y + a.height, b.y + b.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : null;
}

/** A smaller copy of part of an image, each pixel the average of a few it stands for. */
export function shrinkRegion(source: ImageData, rect: Rect, width: number, height: number): ImageData {
  const out = new ImageData(width, height);
  const src = source.data;
  const dst = out.data;
  const stepX = rect.width / width;
  const stepY = rect.height / height;
  const tapsX = Math.min(3, Math.max(1, Math.round(stepX)));
  const tapsY = Math.min(3, Math.max(1, Math.round(stepY)));
  const columns = new Int32Array(width * tapsX);
  for (let x = 0; x < width; x++)
    for (let t = 0; t < tapsX; t++)
      columns[x * tapsX + t] = (rect.x + Math.min(rect.width - 1, Math.floor((x + (t + 0.5) / tapsX) * stepX))) * 4;

  let o = 0;
  for (let y = 0; y < height; y++) {
    const rows: number[] = [];
    for (let t = 0; t < tapsY; t++)
      rows.push((rect.y + Math.min(rect.height - 1, Math.floor((y + (t + 0.5) / tapsY) * stepY))) * source.width * 4);
    for (let x = 0; x < width; x++, o += 4) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let ty = 0; ty < tapsY; ty++)
        for (let tx = 0; tx < tapsX; tx++) {
          const i = rows[ty] + columns[x * tapsX + tx];
          const alpha = src[i + 3];
          // Weighted by alpha, so hidden colors of clear pixels do not leak in.
          r += src[i] * alpha;
          g += src[i + 1] * alpha;
          b += src[i + 2] * alpha;
          a += alpha;
        }
      if (a > 0) {
        dst[o] = r / a;
        dst[o + 1] = g / a;
        dst[o + 2] = b / a;
        dst[o + 3] = a / (tapsX * tapsY);
      }
    }
  }
  return out;
}

/**
 * Shows an effect on a layer while a dialog is open.
 *
 * Changing every pixel of a 22-megapixel photo for each step of a slider takes from
 * 100 ms to seconds. So while a slider moves, only the part of the photo on screen is
 * changed, at the size it is shown. Once the slider rests, the whole photo is changed
 * at full size in short slices that never hold up the page.
 */
export class LivePreview {
  /** The layer's pixels from before the dialog opened. */
  public readonly original: ImageData;
  private readonly layer: Layer;
  private readonly onBusy?: (busy: boolean) => void;
  private latest: PreviewEffect | null = null;
  /** What the layer's pixels hold: the original, one effect everywhere, or a mix of both. */
  private written: PreviewEffect | 'original' | 'mixed' = 'original';
  private msPerPixel = 0;
  private proxy: Proxy | null = null;
  private selection: { mask: Uint8Array; width: number; height: number; bounds: Rect | null } | null | undefined;
  private frame: number | null = null;
  private settleTimer: ReturnType<typeof setTimeout> | null = null;
  /** Changes whenever running work is out of date. */
  private run = 0;
  private jobRunning = false;
  private committing = false;
  private closed = false;

  constructor(layer: Layer, onBusy?: (busy: boolean) => void) {
    this.layer = layer;
    this.onBusy = onBusy;
    this.original = layer.ctx.getImageData(0, 0, layer.width, layer.height);
  }

  /** Shows an effect, or the original with null. Call it as often as you like. */
  public show(effect: PreviewEffect | null): void {
    if (this.closed || this.committing || (effect === this.latest && effect !== null)) return;
    this.latest = effect;
    this.stopWork();
    if (!effect) {
      this.restore();
      this.onBusy?.(false);
      return;
    }
    this.onBusy?.(true);
    if (this.frame === null) {
      this.frame = requestAnimationFrame(() => {
        this.frame = null;
        if (this.latest && !this.closed && !this.committing) this.drawFrame(this.latest);
      });
    }
    this.settleTimer = setTimeout(() => {
      this.settleTimer = null;
      void this.settle(effect);
    }, SETTLE_MS);
  }

  /** Puts the original back and ends the preview. Returns false while Apply is still working. */
  public cancel(): boolean {
    if (this.committing) return false;
    this.close(true);
    return true;
  }

  /** Ends the preview when its dialog goes away; the original comes back unless it was applied. */
  public dispose(): void {
    this.close(!this.committing);
  }

  /**
   * Leaves the effect on the whole layer and ends the preview. Resolves to false when
   * there is nothing to do because the preview has ended or is already being applied.
   */
  public async commit(effect: PreviewEffect | null, label: string): Promise<boolean> {
    if (this.closed || this.committing) return false;
    this.committing = true;
    let done = true;
    this.stopWork();
    this.cancelFrame();
    try {
      if (!effect) this.restore();
      else if (this.written !== effect) {
        const run = this.run;
        // Not measured yet: guess a middling effect.
        const expected = (this.msPerPixel || 5e-5) * this.layer.width * this.layer.height;
        if (effect.spatial || expected > PROGRESS_AFTER_MS) {
          done = await runWithProgress({ label, detail: 'Changing the photo…', percent: 10, completeDetail: `${label}: done` }, ({ report }) =>
            this.writeAll(effect, run, (done) => report(10 + done * 85))
          );
        } else {
          this.writeRows(effect, 0, this.layer.height);
          this.finishWrite(effect);
        }
      }
    } catch (error) {
      this.committing = false;
      throw error;
    }
    if (!done) return false;
    this.close(false);
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    return true;
  }

  private close(restore: boolean): void {
    if (this.closed) return;
    this.stopWork();
    this.cancelFrame();
    if (restore) this.restore();
    this.closed = true;
    if (this.proxy) this.proxy.canvas.width = this.proxy.canvas.height = 0;
    this.proxy = null;
  }

  private cancelFrame(): void {
    if (this.frame !== null) cancelAnimationFrame(this.frame);
    this.frame = null;
  }

  private stopWork(): void {
    this.run++;
    if (this.settleTimer !== null) clearTimeout(this.settleTimer);
    this.settleTimer = null;
    // The worker cannot be interrupted, and the next job would wait behind this one.
    if (this.jobRunning) filterRunner.cancel();
    this.jobRunning = false;
  }

  private restore(): void {
    if (this.written === 'original') return;
    this.layer.ctx.putImageData(this.original, 0, 0);
    this.written = 'original';
    this.pixelsReplaced();
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
  }

  /** The whole layer changed; undo must not trust a smaller tracked area. */
  private pixelsReplaced(): void {
    this.layer.invalidateRenderCache();
    this.layer.clearDirtyRegion();
  }

  private getSelection() {
    if (this.selection === undefined) {
      const { selectionMask, document: doc } = useEditorStore.getState();
      this.selection = selectionMask.hasSelection()
        ? {
            mask: selectionMask.getMaskData(doc.width, doc.height),
            width: doc.width,
            height: doc.height,
            bounds: selectionMask.getBounds(),
          }
        : null;
    }
    return this.selection;
  }

  /** The part of the layer that is on screen and may change, in layer pixels. */
  private visibleRect(): Rect | null {
    const { pan, zoom } = useEditorStore.getState();
    const { layer } = this;
    const view = measureViewport();
    const offsetX = Math.round(layer.x);
    const offsetY = Math.round(layer.y);
    const x0 = Math.floor((-pan.x - VIEW_MARGIN) / zoom) - offsetX;
    const y0 = Math.floor((-pan.y - VIEW_MARGIN) / zoom) - offsetY;
    const x1 = Math.ceil((view.w - pan.x + VIEW_MARGIN) / zoom) - offsetX;
    const y1 = Math.ceil((view.h - pan.y + VIEW_MARGIN) / zoom) - offsetY;
    const visible = intersect(
      { x: x0, y: y0, width: x1 - x0, height: y1 - y0 },
      { x: 0, y: 0, width: layer.width, height: layer.height }
    );
    const bounds = this.getSelection()?.bounds;
    if (!visible || !bounds) return visible;
    const bx = Math.floor(bounds.x) - 1;
    const by = Math.floor(bounds.y) - 1;
    return intersect(visible, {
      x: bx - offsetX,
      y: by - offsetY,
      width: Math.ceil(bounds.x + bounds.width) + 1 - bx,
      height: Math.ceil(bounds.y + bounds.height) + 1 - by,
    });
  }

  private getProxy(rect: Rect): Proxy | null {
    const area = rect.width * rect.height;
    const budget = this.msPerPixel
      ? Math.min(MAX_FRAME_PIXELS, Math.max(MIN_FRAME_PIXELS, FRAME_MS / this.msPerPixel))
      : MIN_FRAME_PIXELS * 2;
    const shown = useEditorStore.getState().zoom * (globalThis.devicePixelRatio || 1);
    const wanted = Math.min(1, shown, Math.sqrt(budget / area));
    const key = `${rect.x},${rect.y},${rect.width},${rect.height}`;
    const old = this.proxy;
    // Timings vary a little from frame to frame; that is no reason to start over.
    if (old && old.key === key && wanted > old.scale * 0.75 && wanted < Math.max(old.scale * 1.3, old.scale + 0.01)) return old;

    const width = Math.max(1, Math.round(rect.width * wanted));
    const height = Math.max(1, Math.round(rect.height * wanted));
    const canvas = old?.canvas ?? document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    this.proxy = {
      key,
      rect,
      scale: wanted,
      pixels: shrinkRegion(this.original, rect, width, height),
      mask: this.shrinkMask(rect, width, height),
      canvas,
    };
    return this.proxy;
  }

  private shrinkMask(rect: Rect, width: number, height: number): Uint8Array | null {
    const selection = this.getSelection();
    if (!selection) return null;
    const out = new Uint8Array(width * height);
    for (let y = 0; y < height; y++) {
      const docY = Math.round(this.layer.y) + rect.y + Math.floor(((y + 0.5) * rect.height) / height);
      if (docY < 0 || docY >= selection.height) continue;
      for (let x = 0; x < width; x++) {
        const docX = Math.round(this.layer.x) + rect.x + Math.floor(((x + 0.5) * rect.width) / width);
        if (docX >= 0 && docX < selection.width) out[y * width + x] = selection.mask[docY * selection.width + docX];
      }
    }
    return out;
  }

  /** Applies the effect and learns how long it takes per pixel. */
  private timedApply(effect: PreviewEffect, pixels: ImageData, scale: number): void {
    const started = performance.now();
    effect.apply(pixels, scale);
    const cost = (performance.now() - started) / (pixels.width * pixels.height);
    this.msPerPixel = this.msPerPixel ? this.msPerPixel * 0.6 + cost * 0.4 : cost;
  }

  /** Changes what is on screen, at the size it is shown. */
  private drawFrame(effect: PreviewEffect): void {
    const { layer } = this;
    const visible = this.visibleRect();
    if (!visible) return;
    const full = { x: 0, y: 0, width: layer.width, height: layer.height };
    const reach = effect.spatial?.reach ?? 0;
    const rect =
      reach === 'layer'
        ? full
        : reach > 0
        ? intersect({ x: visible.x - reach, y: visible.y - reach, width: visible.width + reach * 2, height: visible.height + reach * 2 }, full)!
        : visible;
    const proxy = this.getProxy(rect);
    const ctx = proxy?.canvas.getContext('2d');
    if (!proxy || !ctx) return;

    const { width, height, data: before } = proxy.pixels;
    const pixels = new ImageData(new Uint8ClampedArray(before), width, height);
    this.timedApply(effect, pixels, proxy.scale);
    if (proxy.mask) {
      const after = pixels.data;
      for (let p = 0, i = 0; p < proxy.mask.length; p++, i += 4) {
        const keep = proxy.mask[p] / 255;
        if (keep === 1) continue;
        for (let c = i; c < i + 4; c++) after[c] = before[c] + (after[c] - before[c]) * keep;
      }
    }
    ctx.putImageData(pixels, 0, 0);

    const kx = width / rect.width;
    const ky = height / rect.height;
    const target = layer.ctx;
    target.save();
    target.setTransform(1, 0, 0, 1, 0, 0);
    target.globalAlpha = 1;
    target.globalCompositeOperation = 'source-over';
    target.imageSmoothingEnabled = proxy.scale < 1;
    target.clearRect(visible.x, visible.y, visible.width, visible.height);
    target.drawImage(
      proxy.canvas,
      (visible.x - rect.x) * kx,
      (visible.y - rect.y) * ky,
      visible.width * kx,
      visible.height * ky,
      visible.x,
      visible.y,
      visible.width,
      visible.height
    );
    target.restore();
    this.written = 'mixed';
    layer.invalidateRegionEdit();
    layer.markPixelsDirty(visible.x, visible.y, visible.width, visible.height);
    // Undo tracks its own area; this one is only for the view.
    layer.clearDirtyRegion();
    requestViewportRepaint();
  }

  /** Changes rows of the layer at full size. */
  private writeRows(effect: PreviewEffect, from: number, to: number): void {
    const { width, x, y } = this.layer;
    const before = this.original.data.subarray(from * width * 4, to * width * 4);
    const strip = new ImageData(new Uint8ClampedArray(before), width, to - from);
    this.timedApply(effect, strip, 1);
    this.keepOutsideSelection(before, strip.data, { width, height: to - from, x, y: Math.round(y) + from });
    this.written = 'mixed';
    this.layer.ctx.putImageData(strip, 0, from);
  }

  private keepOutsideSelection(
    before: Uint8ClampedArray,
    after: Uint8ClampedArray,
    area: { width: number; height: number; x: number; y: number }
  ): void {
    const selection = this.getSelection();
    if (selection) limitToSelection(before, after, area, selection.mask, selection.width, selection.height);
  }

  private finishWrite(effect: PreviewEffect): void {
    this.written = effect;
    this.pixelsReplaced();
  }

  /** Changes the whole layer without holding up the page. Returns false when it was stopped. */
  private async writeAll(effect: PreviewEffect, run: number, onProgress?: (done: number) => void): Promise<boolean> {
    const { width, height } = this.layer;
    if (effect.spatial) {
      this.jobRunning = true;
      let pixels: Uint8ClampedArray;
      try {
        pixels = (await filterRunner.run(this.original.data, width, height, effect.spatial.job)).pixels;
      } catch (error) {
        if (run !== this.run) return false;
        // The background job failed: do the work here instead of losing the edit.
        console.warn('Preview job failed', error);
        const copy = new ImageData(new Uint8ClampedArray(this.original.data), width, height);
        effect.apply(copy, 1);
        pixels = copy.data;
      }
      if (run !== this.run) return false;
      this.jobRunning = false;
      this.keepOutsideSelection(this.original.data, pixels, this.layer);
      this.layer.ctx.putImageData(new ImageData(pixels as Uint8ClampedArray<ArrayBuffer>, width, height), 0, 0);
      this.finishWrite(effect);
      return true;
    }

    for (let row = 0; row < height; ) {
      const rows = Math.max(8, Math.floor(SLICE_MS / Math.max(1e-6, this.msPerPixel * width)));
      const next = Math.min(height, row + rows);
      this.writeRows(effect, row, next);
      row = next;
      onProgress?.(row / height);
      if (row < height) await yieldToMainThread();
      if (run !== this.run) return false;
    }
    this.finishWrite(effect);
    return true;
  }

  private async settle(effect: PreviewEffect): Promise<void> {
    const done = await this.writeAll(effect, this.run);
    if (!done || this.closed) return;
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
    this.onBusy?.(false);
  }
}
