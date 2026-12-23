import { Rect, Point, SelectionMode } from '../types/editor';
import { createCanvas } from '../utils/canvasHelper';
import { maskOutline, maskRuns, maskTightBounds, remapMask } from './selectionShape';

export type SelectionType = 'rect' | 'ellipse' | 'lasso' | 'mask';

/** Immutable snapshot of a SelectionMask stored in HistoryManager entries. */
export interface SelectionSnapshot {
  type: SelectionType | null;
  rect: Rect | null;
  points: Point[];
  active: boolean;
  maskData: Uint8Array | null;
  docWidth?: number;
  docHeight?: number;
}

/** How a new selection shape combines with the existing one. */
export type { SelectionMode };

export class SelectionMask {
  public type: SelectionType | null = null;
  public rect: Rect | null = null;
  public points: Point[] = [];
  public active: boolean = false;
  public maskData: Uint8Array | null = null;
  public maskCanvas: HTMLCanvasElement | null = null;

  /**
   * Shape data worked out from a pixel mask, kept until the mask or its rect
   * changes. Masks are replaced, not edited in place, so the array itself is
   * the key.
   */
  private shapeCache: {
    mask: Uint8Array;
    rectKey: string;
    bounds?: Rect | null;
    runs?: Int32Array;
    outline?: Int32Array;
    runsPath?: Path2D | null;
    outlinePath?: Path2D | null;
  } | null = null;

  private maskShape() {
    if (this.type !== 'mask' || !this.maskData || !this.rect) return null;
    const rectKey = `${this.rect.x},${this.rect.y},${this.rect.width},${this.rect.height}`;
    if (!this.shapeCache || this.shapeCache.mask !== this.maskData || this.shapeCache.rectKey !== rectKey) {
      this.shapeCache = { mask: this.maskData, rectKey };
    }
    return this.shapeCache;
  }

  private maskWidth(): number {
    return this.rect ? Math.round(this.rect.width) : 0;
  }

  private maskHeight(): number {
    return this.rect ? Math.round(this.rect.height) : 0;
  }

  /** Runs of selected pixels (`x, y, length`, mask coordinates). Empty for other types. */
  public getMaskRuns(): Int32Array {
    const cache = this.maskShape();
    if (!cache) return new Int32Array(0);
    if (!cache.runs) cache.runs = maskRuns(cache.mask, this.maskWidth(), this.maskHeight());
    return cache.runs;
  }

  /**
   * Outline of a pixel mask selection in document coordinates, as flat quads
   * `x1, y1, x2, y2`. Empty for rect, ellipse and lasso selections, which draw
   * their own shape.
   */
  public getMaskOutline(): Int32Array {
    const cache = this.maskShape();
    if (!cache || !this.rect) return new Int32Array(0);
    if (!cache.outline) {
      const local = maskOutline(cache.mask, this.maskWidth(), this.maskHeight());
      const ox = Math.round(this.rect.x);
      const oy = Math.round(this.rect.y);
      for (let i = 0; i < local.length; i += 2) {
        local[i] += ox;
        local[i + 1] += oy;
      }
      cache.outline = local;
    }
    return cache.outline;
  }

  /** The outline as a reusable Path2D in document coordinates, or null where Path2D is missing. */
  public getMaskOutlinePath(): Path2D | null {
    const cache = this.maskShape();
    if (!cache || typeof Path2D === 'undefined') return null;
    if (cache.outlinePath === undefined) {
      const seg = this.getMaskOutline();
      const path = new Path2D();
      for (let i = 0; i < seg.length; i += 4) {
        path.moveTo(seg[i], seg[i + 1]);
        path.lineTo(seg[i + 2], seg[i + 3]);
      }
      cache.outlinePath = path;
    }
    return cache.outlinePath;
  }

  /**
   * The selected area of a pixel mask as a Path2D in mask coordinates (one
   * rect per run of pixels); translate by `rect.x, rect.y` to place it.
   */
  public getMaskAreaPath(): Path2D | null {
    const cache = this.maskShape();
    if (!cache || typeof Path2D === 'undefined') return null;
    if (cache.runsPath === undefined) {
      const runs = this.getMaskRuns();
      const path = new Path2D();
      for (let i = 0; i < runs.length; i += 3) path.rect(runs[i], runs[i + 1], runs[i + 2], 1);
      cache.runsPath = path;
    }
    return cache.runsPath;
  }

  /**
   * Moves and scales the selection so its bounds become `to`, keeping its
   * shape: rects stay rects, ellipses stay ellipses, a lasso's points and a
   * pixel mask's pixels follow. Used when the picture is resized and when a
   * selection is transformed.
   */
  public mapToRect(to: Rect, srcDocW: number, srcDocH: number, dstDocW: number = srcDocW, dstDocH: number = srcDocH): void {
    if (!this.hasSelection()) return;
    const from = this.getBounds();
    if (!from || to.width <= 0 || to.height <= 0) return;

    if (this.type === 'rect' && !this.maskData) {
      this.setRect(to.x, to.y, to.width, to.height);
      return;
    }
    if (this.type === 'ellipse' && !this.maskData) {
      this.setEllipse(to.x, to.y, to.width, to.height);
      return;
    }
    if (this.type === 'lasso' && this.points.length >= 3) {
      const sx = from.width > 0 ? to.width / from.width : 1;
      const sy = from.height > 0 ? to.height / from.height : 1;
      this.setLasso(this.points.map((p) => ({ x: to.x + (p.x - from.x) * sx, y: to.y + (p.y - from.y) * sy })));
      return;
    }

    const source = this.getMaskData(srcDocW, srcDocH);
    const mapped = remapMask(source, srcDocW, srcDocH, from, to, dstDocW, dstDocH);
    this.syncFromMaskData(mapped, dstDocW, dstDocH);
  }

  /** Moves the outline by whole pixels. At least one pixel of its bounds stays on the document. */
  public moveBy(dx: number, dy: number, docWidth: number, docHeight: number): void {
    const from = this.hasSelection() ? this.getBounds() : null;
    if (!from) return;
    const x = Math.max(1 - from.width, Math.min(docWidth - 1, from.x + Math.round(dx)));
    const y = Math.max(1 - from.height, Math.min(docHeight - 1, from.y + Math.round(dy)));
    if (x === from.x && y === from.y) return;
    this.mapToRect({ ...from, x, y }, docWidth, docHeight);
  }

  /** Captures a copy-safe snapshot of the current selection for undo/redo. */
  public captureSnapshot(docWidth?: number, docHeight?: number): SelectionSnapshot {
    if (!this.active) {
      return {
        type: null,
        rect: null,
        points: [],
        active: false,
        maskData: null,
        docWidth,
        docHeight,
      };
    }
    return {
      type: this.type,
      rect: this.rect ? { ...this.rect } : null,
      points: this.points.map((p) => ({ x: p.x, y: p.y })),
      active: true,
      maskData: this.maskData ? new Uint8Array(this.maskData) : null,
      docWidth,
      docHeight,
    };
  }

  /** Restores selection geometry and raster mask from a history snapshot. */
  public restoreSnapshot(snapshot: SelectionSnapshot, fallbackDocWidth?: number, fallbackDocHeight?: number): void {
    if (!snapshot.active) {
      this.clear();
      return;
    }
    this.type = snapshot.type;
    this.rect = snapshot.rect ? { ...snapshot.rect } : null;
    this.points = snapshot.points.map((p) => ({ x: p.x, y: p.y }));
    this.active = true;
    if (snapshot.maskData) {
      const w = snapshot.docWidth ?? fallbackDocWidth ?? 0;
      const h = snapshot.docHeight ?? fallbackDocHeight ?? 0;
      const copy = new Uint8Array(snapshot.maskData);
      if (w > 0 && h > 0 && copy.length === w * h) {
        this.syncFromMaskData(copy, w, h);
        this.type = snapshot.type ?? 'mask';
        if (snapshot.rect) this.rect = { ...snapshot.rect };
        if (snapshot.points.length > 0) this.points = snapshot.points.map((p) => ({ x: p.x, y: p.y }));
      } else {
        this.maskData = copy;
        this.maskCanvas = null;
      }
    } else {
      this.maskData = null;
      this.maskCanvas = null;
    }
  }

  public setRect(x: number, y: number, width: number, height: number): void {
    const rx = width < 0 ? x + width : x;
    const ry = height < 0 ? y + height : y;
    const rw = Math.abs(width);
    const rh = Math.abs(height);

    this.type = 'rect';
    this.rect = { x: rx, y: ry, width: rw, height: rh };
    this.points = [
      { x: rx, y: ry },
      { x: rx + rw, y: ry },
      { x: rx + rw, y: ry + rh },
      { x: rx, y: ry + rh },
    ];
    this.active = rw > 0 && rh > 0;
  }

  public selectAll(width: number, height: number): void {
    this.setRect(0, 0, width, height);
  }

  /**
   * Grows the selection by `amount` pixels.
   * Rectangular and elliptical marquees keep their analytic shape; irregular
   * selections (lasso, magic wand, imported mask) are dilated with a circular
   * structuring element so their outline is preserved instead of turning into
   * its bounding box.
   */
  public expand(amount: number, docWidth?: number, docHeight?: number): void {
    if (!this.hasSelection() || amount === 0) return;
    const radius = Math.max(0, Math.round(amount));

    if (this.isAnalyticShape()) {
      if (!this.rect) return;
      const nx = Math.max(0, this.rect.x - radius);
      const ny = Math.max(0, this.rect.y - radius);
      const nw = Math.min(docWidth ?? this.rect.x + this.rect.width + radius, this.rect.x + this.rect.width + radius) - nx;
      const nh = Math.min(docHeight ?? this.rect.y + this.rect.height + radius, this.rect.y + this.rect.height + radius) - ny;
      if (nw <= 0 || nh <= 0) return;

      if (this.type === 'ellipse') {
        this.setEllipse(nx, ny, nw, nh);
      } else {
        this.setRect(nx, ny, nw, nh);
      }
      return;
    }

    this.applyMorphology(radius, docWidth, docHeight, 'dilate');
  }

  /**
   * Shrinks the selection by `amount` pixels without changing its topology.
   */
  public contract(amount: number, docWidth?: number, docHeight?: number): void {
    if (!this.hasSelection() || amount === 0) return;
    const radius = Math.max(0, Math.round(amount));

    if (this.isAnalyticShape()) {
      if (!this.rect) return;
      const nx = this.rect.x + radius;
      const ny = this.rect.y + radius;
      const nw = this.rect.width - radius * 2;
      const nh = this.rect.height - radius * 2;

      // A selection can never shrink to nothing; clamp to one pixel.
      if (nw < 1 || nh < 1) {
        if (this.type === 'ellipse') {
          this.setEllipse(
            this.rect.x + this.rect.width / 2 - 0.5,
            this.rect.y + this.rect.height / 2 - 0.5,
            1,
            1
          );
        } else {
          this.setRect(this.rect.x + this.rect.width / 2 - 0.5, this.rect.y + this.rect.height / 2 - 0.5, 1, 1);
        }
        return;
      }

      if (this.type === 'ellipse') {
        this.setEllipse(nx, ny, nw, nh);
      } else {
        this.setRect(nx, ny, nw, nh);
      }
      return;
    }

    this.applyMorphology(radius, docWidth, docHeight, 'erode');
  }

  /** True when the selection is described by an analytic rect/ellipse primitive. */
  private isAnalyticShape(): boolean {
    return (this.type === 'rect' || this.type === 'ellipse') && !this.maskData;
  }

  /**
   * Combines a freshly drawn selection (`draft`) with the current one using a
   * selection mode. Used by the marquee, lasso and magic wand tools.
   */
  public combine(
    draft: SelectionMask,
    mode: SelectionMode,
    docWidth: number,
    docHeight: number
  ): void {
    if (!draft.hasSelection()) {
      if (mode === 'new') this.clear();
      return;
    }

    if (mode === 'new') {
      this.adopt(draft);
      return;
    }

    if (!this.hasSelection()) {
      // Adding to an empty selection yields the new shape; subtracting or
      // intersecting with nothing leaves nothing selected.
      if (mode === 'add') this.adopt(draft);
      return;
    }

    const base = this.getMaskData(docWidth, docHeight);
    const incoming = draft.getMaskData(docWidth, docHeight);
    const out = new Uint8Array(base.length);

    for (let i = 0; i < base.length; i++) {
      const a = base[i];
      const b = incoming[i];
      if (mode === 'add') out[i] = Math.max(a, b);
      else if (mode === 'subtract') out[i] = Math.max(0, a - b);
      else out[i] = Math.min(a, b);
    }

    this.syncFromMaskData(out, docWidth, docHeight);
  }

  /** Copies another selection's geometry into this instance. */
  public adopt(source: SelectionMask): void {
    this.type = source.type;
    this.rect = source.rect ? { ...source.rect } : null;
    this.points = [...source.points];
    this.active = source.active;
    this.maskData = source.maskData ? new Uint8Array(source.maskData) : null;
    this.maskCanvas = source.maskCanvas;
  }

  public invert(docWidth: number, docHeight: number): void {
    if (!this.hasSelection()) {
      this.selectAll(docWidth, docHeight);
      return;
    }

    const maskData = new Uint8Array(docWidth * docHeight);
    for (let y = 0; y < docHeight; y++) {
      for (let x = 0; x < docWidth; x++) {
        maskData[y * docWidth + x] = this.isInside(x, y) ? 0 : 255;
      }
    }

    this.type = 'mask';
    this.rect = { x: 0, y: 0, width: docWidth, height: docHeight };
    this.maskData = maskData;
    this.maskCanvas = null;
    this.shapeCache = null;
    this.points = [];
    this.active = true;
  }

  /**
   * Generates a full document mask buffer from the current selection.
   * Values are 0..255; feathered selections keep their partial alpha.
   */
  public getMaskData(docWidth: number, docHeight: number): Uint8Array {
    // Fast path: an already rasterized document-sized mask can be copied directly.
    if (
      this.type === 'mask' &&
      this.maskData &&
      this.rect &&
      this.rect.x === 0 &&
      this.rect.y === 0 &&
      this.rect.width === docWidth &&
      this.rect.height === docHeight &&
      this.maskData.length === docWidth * docHeight
    ) {
      return new Uint8Array(this.maskData);
    }

    const data = new Uint8Array(docWidth * docHeight);
    if (!this.hasSelection()) return data;

    // Shapes lie inside their bounding box: skip the rest of the document.
    let x0 = 0, y0 = 0, x1 = docWidth - 1, y1 = docHeight - 1;
    if (this.rect && (this.type === 'rect' || this.type === 'ellipse' || this.type === 'lasso')) {
      x0 = Math.max(0, Math.floor(this.rect.x));
      y0 = Math.max(0, Math.floor(this.rect.y));
      x1 = Math.min(docWidth - 1, Math.ceil(this.rect.x + this.rect.width));
      y1 = Math.min(docHeight - 1, Math.ceil(this.rect.y + this.rect.height));
    }

    if (this.type === 'lasso' && this.points.length >= 3) {
      this.fillLassoRows(data, docWidth, x0, y0, x1, y1);
      return data;
    }

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if (this.isInside(x, y)) {
          data[y * docWidth + x] = 255;
        }
      }
    }
    return data;
  }

  /**
   * Same result as `isInside` for every pixel of a lasso, one row at a time:
   * a pixel is inside when an odd number of edge crossings lie to its right.
   * That is O(edges + width) a row instead of O(edges) a pixel.
   */
  private fillLassoRows(data: Uint8Array, docWidth: number, x0: number, y0: number, x1: number, y1: number): void {
    const pts = this.points;
    const crossings: number[] = [];
    for (let y = y0; y <= y1; y++) {
      crossings.length = 0;
      for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
        const xi = pts[i].x, yi = pts[i].y;
        const xj = pts[j].x, yj = pts[j].y;
        if ((yi > y) !== (yj > y)) crossings.push((xj - xi) * (y - yi) / (yj - yi) + xi);
      }
      if (crossings.length === 0) continue;
      crossings.sort((a, b) => a - b);
      // `right` = crossings with c > x; the pointer moves past those with c <= x.
      let k = 0;
      while (k < crossings.length && crossings[k] <= x0) k++;
      const row = y * docWidth;
      for (let x = x0; x <= x1; x++) {
        while (k < crossings.length && crossings[k] <= x) k++;
        if ((crossings.length - k) % 2 === 1) data[row + x] = 255;
      }
    }
  }

  /**
   * Recreates this.maskCanvas and updates this.rect from this.maskData.
   */
  public syncFromMaskData(maskData: Uint8Array, docWidth: number, docHeight: number): void {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    let anyActive = false;

    for (let y = 0; y < docHeight; y++) {
      for (let x = 0; x < docWidth; x++) {
        if (maskData[y * docWidth + x] > 0) {
          anyActive = true;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (!anyActive) {
      this.clear();
      return;
    }

    const canvas = createCanvas(docWidth, docHeight);
    const ctx = canvas.getContext('2d');
    if (ctx) {
      const imgData = ctx.createImageData(docWidth, docHeight);
      const d = imgData.data;
      for (let i = 0; i < maskData.length; i++) {
        const val = maskData[i];
        const idx = i * 4;
        d[idx] = 255;
        d[idx + 1] = 255;
        d[idx + 2] = 255;
        d[idx + 3] = val;
      }
      ctx.putImageData(imgData, 0, 0);
    }

    this.type = 'mask';
    this.rect = { x: 0, y: 0, width: docWidth, height: docHeight };
    this.maskData = maskData;
    this.maskCanvas = canvas;
    this.points = [];
    this.active = true;
  }

  /**
   * Replaces the selection with a border band of `width` pixels centred on the
   * existing edge. Uses Euclidean distance transforms, so cost is linear in the
   * selected area instead of O(area x radius^2).
   */
  public border(width: number, docWidth: number, docHeight: number): void {
    if (!this.hasSelection()) return;
    const band = Math.max(0, Math.round(width));
    if (band === 0) return;

    const outerR = Math.ceil(band / 2);
    const innerR = Math.floor(band / 2);

    const raster = this.getMaskData(docWidth, docHeight);
    const region = this.computeActiveRegion(raster, docWidth, docHeight, outerR + 1);
    if (!region) {
      this.clear();
      return;
    }

    const distIn = SelectionMask.distanceTransform(region.data, region.width, region.height, 1);
    const distOut = SelectionMask.distanceTransform(region.data, region.width, region.height, 0);
    const out = new Uint8Array(docWidth * docHeight);
    const outerR2 = outerR * outerR;
    const innerR2 = innerR * innerR;

    for (let y = 0; y < region.height; y++) {
      for (let x = 0; x < region.width; x++) {
        const i = y * region.width + x;
        const withinOuter = distIn[i] <= outerR2;
        const insideCore = distOut[i] > innerR2;
        if (withinOuter && !insideCore) {
          out[(region.y + y) * docWidth + (region.x + x)] = 255;
        }
      }
    }

    this.syncFromMaskData(out, docWidth, docHeight);
  }

  /**
   * Feathers the selection edge with a separable Gaussian / box blur.
   */
  public feather(radius: number, docWidth: number, docHeight: number): void {
    if (!this.hasSelection() || radius <= 0) return;
    const currentMask = this.getMaskData(docWidth, docHeight);
    const r = Math.max(1, Math.min(50, Math.round(radius)));
    const temp = new Float32Array(docWidth * docHeight);
    const output = new Uint8Array(docWidth * docHeight);

    // Horizontal box pass
    for (let y = 0; y < docHeight; y++) {
      let sum = 0;
      let count = 0;
      const yOffset = y * docWidth;

      for (let x = -r; x <= r; x++) {
        if (x >= 0 && x < docWidth) {
          sum += currentMask[yOffset + x];
          count++;
        }
      }

      for (let x = 0; x < docWidth; x++) {
        temp[yOffset + x] = sum / count;
        const removeX = x - r;
        const addX = x + r + 1;
        if (removeX >= 0) {
          sum -= currentMask[yOffset + removeX];
          count--;
        }
        if (addX < docWidth) {
          sum += currentMask[yOffset + addX];
          count++;
        }
      }
    }

    // Vertical box pass
    for (let x = 0; x < docWidth; x++) {
      let sum = 0;
      let count = 0;

      for (let y = -r; y <= r; y++) {
        if (y >= 0 && y < docHeight) {
          sum += temp[y * docWidth + x];
          count++;
        }
      }

      for (let y = 0; y < docHeight; y++) {
        output[y * docWidth + x] = Math.round(sum / count);
        const removeY = y - r;
        const addY = y + r + 1;
        if (removeY >= 0) {
          sum -= temp[removeY * docWidth + x];
          count--;
        }
        if (addY < docHeight) {
          sum += temp[addY * docWidth + x];
          count++;
        }
      }
    }

    this.syncFromMaskData(output, docWidth, docHeight);
  }

  /**
   * Smooths the selection edge with a majority (median-like) filter over a
   * square window, using a summed-area table so the cost does not depend on
   * the radius.
   */
  public smooth(radius: number, docWidth: number, docHeight: number): void {
    if (!this.hasSelection()) return;
    const r = Math.max(1, Math.min(50, Math.round(radius)));
    const currentMask = this.getMaskData(docWidth, docHeight);

    // Integral image of the binary mask.
    const stride = docWidth + 1;
    const integral = new Int32Array(stride * (docHeight + 1));
    for (let y = 0; y < docHeight; y++) {
      let rowSum = 0;
      for (let x = 0; x < docWidth; x++) {
        rowSum += currentMask[y * docWidth + x] > 128 ? 1 : 0;
        integral[(y + 1) * stride + (x + 1)] = integral[y * stride + (x + 1)] + rowSum;
      }
    }

    const smoothed = new Uint8Array(docWidth * docHeight);
    for (let y = 0; y < docHeight; y++) {
      const yMin = Math.max(0, y - r);
      const yMax = Math.min(docHeight - 1, y + r);
      for (let x = 0; x < docWidth; x++) {
        const xMin = Math.max(0, x - r);
        const xMax = Math.min(docWidth - 1, x + r);
        const area = (xMax - xMin + 1) * (yMax - yMin + 1);
        const inside =
          integral[(yMax + 1) * stride + (xMax + 1)] -
          integral[yMin * stride + (xMax + 1)] -
          integral[(yMax + 1) * stride + xMin] +
          integral[yMin * stride + xMin];

        smoothed[y * docWidth + x] = inside * 2 >= area ? 255 : 0;
      }
    }

    this.syncFromMaskData(smoothed, docWidth, docHeight);
  }

  /** Bounding region of the active pixels, padded and clamped to the document. */
  private computeActiveRegion(
    raster: Uint8Array,
    docWidth: number,
    docHeight: number,
    padding: number
  ): { x: number; y: number; width: number; height: number; data: Uint8Array } | null {
    let minX = docWidth;
    let minY = docHeight;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < docHeight; y++) {
      const row = y * docWidth;
      for (let x = 0; x < docWidth; x++) {
        if (raster[row + x] > 127) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) return null;

    const x0 = Math.max(0, minX - padding);
    const y0 = Math.max(0, minY - padding);
    const x1 = Math.min(docWidth - 1, maxX + padding);
    const y1 = Math.min(docHeight - 1, maxY + padding);
    const width = x1 - x0 + 1;
    const height = y1 - y0 + 1;
    const data = new Uint8Array(width * height);

    for (let y = 0; y < height; y++) {
      const srcRow = (y0 + y) * docWidth + x0;
      const dstRow = y * width;
      for (let x = 0; x < width; x++) {
        data[dstRow + x] = raster[srcRow + x];
      }
    }

    return { x: x0, y: y0, width, height, data };
  }

  /**
   * Dilation / erosion with a circular structuring element, backed by an exact
   * squared Euclidean distance transform (Felzenszwalb & Huttenlocher).
   */
  private applyMorphology(
    radius: number,
    docWidth?: number,
    docHeight?: number,
    mode: 'dilate' | 'erode' = 'dilate'
  ): void {
    const bounds = this.rect;
    const docW = docWidth ?? Math.max(1, Math.ceil((bounds?.x ?? 0) + (bounds?.width ?? 1)));
    const docH = docHeight ?? Math.max(1, Math.ceil((bounds?.y ?? 0) + (bounds?.height ?? 1)));
    const raster = this.getMaskData(docW, docH);
    const region = this.computeActiveRegion(raster, docW, docH, radius + 1);
    if (!region) {
      this.clear();
      return;
    }

    const dist = SelectionMask.distanceTransform(
      region.data,
      region.width,
      region.height,
      mode === 'dilate' ? 1 : 0
    );
    const r2 = radius * radius;
    const out = new Uint8Array(docW * docH);

    for (let y = 0; y < region.height; y++) {
      const row = y * region.width;
      for (let x = 0; x < region.width; x++) {
        const d = dist[row + x];
        const keep = mode === 'dilate' ? d <= r2 : d > r2;
        if (keep) {
          out[(region.y + y) * docW + (region.x + x)] = 255;
        }
      }
    }

    this.syncFromMaskData(out, docW, docH);
  }

  /**
   * Exact squared Euclidean distance (in pixels^2) from every pixel to the
   * nearest pixel whose binary value equals `seedValue`.
   */
  private static distanceTransform(
    binary: Uint8Array,
    width: number,
    height: number,
    seedValue: 0 | 1
  ): Float32Array {
    const n = width * height;
    const INF = 1e20;
    const grid = new Float32Array(n);

    for (let i = 0; i < n; i++) {
      const isSeed = (binary[i] > 127 ? 1 : 0) === seedValue;
      grid[i] = isSeed ? 0 : INF;
    }

    const maxDim = Math.max(width, height);
    const f = new Float64Array(maxDim);
    const d = new Float64Array(maxDim);
    const v = new Int32Array(maxDim);
    const z = new Float64Array(maxDim + 1);

    // Column pass (distance along y for every x)
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) f[y] = grid[y * width + x];
      SelectionMask.distanceTransform1D(f, d, v, z, height, INF);
      for (let y = 0; y < height; y++) grid[y * width + x] = d[y];
    }

    // Row pass (distance along x for every y)
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) f[x] = grid[row + x];
      SelectionMask.distanceTransform1D(f, d, v, z, width, INF);
      for (let x = 0; x < width; x++) grid[row + x] = d[x];
    }

    return grid;
  }

  /** One-dimensional squared distance transform of a sampled parabola envelope. */
  private static distanceTransform1D(
    f: Float64Array,
    d: Float64Array,
    v: Int32Array,
    z: Float64Array,
    n: number,
    INF: number
  ): void {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;

    for (let q = 1; q < n; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }

    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      const dq = q - v[k];
      const val = dq * dq + f[v[k]];
      d[q] = val > INF ? INF : val;
    }
  }

  public setEllipse(x: number, y: number, width: number, height: number): void {
    const rx = width < 0 ? x + width : x;
    const ry = height < 0 ? y + height : y;
    const rw = Math.abs(width);
    const rh = Math.abs(height);

    this.type = 'ellipse';
    this.rect = { x: rx, y: ry, width: rw, height: rh };
    this.active = rw > 0 && rh > 0;
  }

  public setLasso(points: Point[]): void {
    this.type = 'lasso';
    this.points = [...points];
    this.active = points.length >= 3;

    if (this.active) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      this.rect = { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    } else {
      this.rect = null;
    }
  }

  public setMask(rect: Rect, maskData: Uint8Array, maskCanvas: HTMLCanvasElement): void {
    this.type = 'mask';
    this.rect = { ...rect };
    this.maskData = maskData;
    this.maskCanvas = maskCanvas;
    this.points = [];
    this.active = rect.width > 0 && rect.height > 0;
  }

  public getBounds(): Rect | null {
    // A pixel mask's rect is often the whole document; its bounds are where
    // the selected pixels actually are.
    const cache = this.maskShape();
    if (cache && this.rect) {
      if (cache.bounds === undefined) {
        const local = maskTightBounds(cache.mask, this.maskWidth(), this.maskHeight());
        cache.bounds = local
          ? { x: this.rect.x + local.x, y: this.rect.y + local.y, width: local.width, height: local.height }
          : null;
      }
      return cache.bounds ? { ...cache.bounds } : null;
    }
    if (this.rect) return { ...this.rect };
    if (this.points.length > 0) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const p of this.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
      return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
    }
    return null;
  }

  public clear(): void {
    this.shapeCache = null;
    this.type = null;
    this.rect = null;
    this.points = [];
    this.active = false;
    this.maskData = null;
    if (this.maskCanvas) {
      try {
        this.maskCanvas.width = 0;
        this.maskCanvas.height = 0;
      } catch {}
      this.maskCanvas = null;
    }
  }

  public hasSelection(): boolean {
    return this.active && this.rect !== null && this.rect.width > 0 && this.rect.height > 0;
  }

  public isInside(x: number, y: number): boolean {
    if (!this.hasSelection() || !this.rect) return true;

    if (this.type === 'rect') {
      return (
        x >= this.rect.x &&
        x <= this.rect.x + this.rect.width &&
        y >= this.rect.y &&
        y <= this.rect.y + this.rect.height
      );
    }

    if (this.type === 'ellipse') {
      const cx = this.rect.x + this.rect.width / 2;
      const cy = this.rect.y + this.rect.height / 2;
      const rx = this.rect.width / 2;
      const ry = this.rect.height / 2;
      if (rx === 0 || ry === 0) return false;
      const normX = (x - cx) / rx;
      const normY = (y - cy) / ry;
      return normX * normX + normY * normY <= 1;
    }

    if (this.type === 'lasso' && this.points.length >= 3) {
      // Ray casting algorithm
      let inside = false;
      for (let i = 0, j = this.points.length - 1; i < this.points.length; j = i++) {
        const xi = this.points[i].x, yi = this.points[i].y;
        const xj = this.points[j].x, yj = this.points[j].y;
        const intersect = ((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi);
        if (intersect) inside = !inside;
      }
      return inside;
    }

    if (this.type === 'mask') {
      if (
        x < this.rect.x ||
        y < this.rect.y ||
        x >= this.rect.x + this.rect.width ||
        y >= this.rect.y + this.rect.height
      ) {
        return false;
      }
      if (!this.maskData) return true;
      const ix = Math.floor(x - this.rect.x);
      const iy = Math.floor(y - this.rect.y);
      const idx = iy * this.rect.width + ix;
      const val = this.maskData[idx] ?? 0;
      return val > 128 || val === 1;
    }

    return true;
  }

  public isPointInside(x: number, y: number): boolean {
    return this.isInside(x, y);
  }

  public clipContext(ctx: CanvasRenderingContext2D, offsetX: number = 0, offsetY: number = 0): void {
    this.applyClip(ctx, offsetX, offsetY);
  }

  /**
   * Adds the selection's shape to the context's current path, offset so that
   * document point (offsetX, offsetY) lands at 0,0. Does not begin a new path.
   */
  public tracePath(ctx: CanvasRenderingContext2D, offsetX: number = 0, offsetY: number = 0): void {
    if (!this.hasSelection() || !this.rect) return;
    if (this.type === 'ellipse') {
      const cx = this.rect.x - offsetX + this.rect.width / 2;
      const cy = this.rect.y - offsetY + this.rect.height / 2;
      const rx = Math.max(0, this.rect.width / 2);
      const ry = Math.max(0, this.rect.height / 2);
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    } else if (this.type === 'lasso' && this.points.length > 0) {
      ctx.moveTo(this.points[0].x - offsetX, this.points[0].y - offsetY);
      for (let i = 1; i < this.points.length; i++) {
        ctx.lineTo(this.points[i].x - offsetX, this.points[i].y - offsetY);
      }
      ctx.closePath();
    } else if (this.type === 'mask' && this.maskData) {
      const runs = this.getMaskRuns();
      const ox = this.rect.x - offsetX;
      const oy = this.rect.y - offsetY;
      for (let i = 0; i < runs.length; i += 3) ctx.rect(ox + runs[i], oy + runs[i + 1], runs[i + 2], 1);
    } else {
      ctx.rect(this.rect.x - offsetX, this.rect.y - offsetY, this.rect.width, this.rect.height);
    }
  }

  public applyClip(ctx: CanvasRenderingContext2D, offsetX: number = 0, offsetY: number = 0): void {
    if (!this.hasSelection() || !this.rect) return;

    ctx.beginPath();
    if (this.type === 'mask' && this.maskData) {
      // A pixel mask clips to its selected pixels, not to its bounding box.
      // The cached path is reused across brush dabs; only the offset changes.
      const path = this.getMaskAreaPath();
      if (path) {
        const dx = this.rect.x - offsetX;
        const dy = this.rect.y - offsetY;
        ctx.translate(dx, dy);
        ctx.clip(path);
        ctx.translate(-dx, -dy);
        return;
      }
    }
    this.tracePath(ctx, offsetX, offsetY);
    ctx.clip();
  }
}
