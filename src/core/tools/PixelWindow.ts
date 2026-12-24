import type { Layer } from '../Layer';
import type { Point } from '../../types/editor';

/** What a dab reads from and writes to: a layer's context, or a window over it. */
export interface DabPixels {
  getImageData(x: number, y: number, width: number, height: number): ImageData;
  putImageData(image: ImageData, x: number, y: number): void;
}

/**
 * The part of a layer that a run of dabs touches, held in memory.
 *
 * Reading pixels back from the graphics chip takes about as long for one small dab as for
 * a whole stretch of the stroke. A fast stroke lays down dozens of dabs per move, so they
 * share one read and one write.
 */
export class PixelWindow implements DabPixels {
  private readonly image: ImageData;

  private constructor(
    private readonly layer: Layer,
    private readonly x: number,
    private readonly y: number,
    width: number,
    height: number
  ) {
    this.image = layer.ctx.getImageData(x, y, width, height);
  }

  /** A window over everything within `reach` of the points (document pixels); null when all of it is off the layer. */
  public static around(layer: Layer, points: Point[], reach: number): PixelWindow | null {
    const xs = points.map((p) => p.x - layer.x);
    const ys = points.map((p) => p.y - layer.y);
    const x0 = Math.max(0, Math.floor(Math.min(...xs) - reach));
    const y0 = Math.max(0, Math.floor(Math.min(...ys) - reach));
    const x1 = Math.min(layer.width, Math.ceil(Math.max(...xs) + reach));
    const y1 = Math.min(layer.height, Math.ceil(Math.max(...ys) + reach));
    return x1 > x0 && y1 > y0 ? new PixelWindow(layer, x0, y0, x1 - x0, y1 - y0) : null;
  }

  public getImageData(x: number, y: number, width: number, height: number): ImageData {
    const data = new Uint8ClampedArray(width * height * 4);
    for (let row = 0; row < height; row++) {
      const from = ((y - this.y + row) * this.image.width + x - this.x) * 4;
      data.set(this.image.data.subarray(from, from + width * 4), row * width * 4);
    }
    return { data, width, height } as unknown as ImageData;
  }

  public putImageData(image: ImageData, x: number, y: number): void {
    for (let row = 0; row < image.height; row++) {
      this.image.data.set(
        image.data.subarray(row * image.width * 4, (row + 1) * image.width * 4),
        ((y - this.y + row) * this.image.width + x - this.x) * 4
      );
    }
  }

  /** Writes the window back to the layer. */
  public flush(): void {
    this.layer.ctx.putImageData(this.image, this.x, this.y);
  }
}
