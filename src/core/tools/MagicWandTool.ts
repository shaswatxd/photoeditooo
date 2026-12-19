import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { SelectionMask } from '../SelectionMask';
import { Rect } from '../../types/editor';
import { createCanvas } from '../../utils/canvasHelper';

export interface MagicWandOptions {
  tolerance: number; // 0 to 100
  contiguous: boolean;
}

export class MagicWandTool extends BaseTool {
  public readonly name = 'magic-wand';
  public options: MagicWandOptions;

  constructor(options?: Partial<MagicWandOptions>) {
    super();
    this.options = {
      tolerance: options?.tolerance ?? 32,
      contiguous: options?.contiguous ?? true,
    };
  }

  public onPointerDown(_x: number, _y: number, _layer: Layer): void {}
  public onPointerMove(_x: number, _y: number, _layer: Layer): void {}
  public onPointerUp(_layer: Layer): void {}

  public select(
    docX: number,
    docY: number,
    layer: Layer,
    selectionMask: SelectionMask
  ): Rect | null {
    if (!layer.visible) return null;

    const lx = Math.floor(docX - layer.x);
    const ly = Math.floor(docY - layer.y);

    if (lx < 0 || ly < 0 || lx >= layer.width || ly >= layer.height) {
      return null;
    }

    const width = layer.width;
    const height = layer.height;
    const imgData = layer.ctx.getImageData(0, 0, width, height);
    const data = imgData.data;

    const seedIdx = (ly * width + lx) * 4;
    const targetR = data[seedIdx];
    const targetG = data[seedIdx + 1];
    const targetB = data[seedIdx + 2];
    const targetA = data[seedIdx + 3];

    // Tolerance mapping: 0 to 100 -> Euclidean color distance threshold
    const tol = Math.max(0, Math.min(100, this.options.tolerance));
    const maxColorDelta = tol * 2.55;
    const tolSq = maxColorDelta * maxColorDelta;

    const isMatch = (pixelIndex: number) => {
      const idx = pixelIndex * 4;
      const dr = data[idx] - targetR;
      const dg = data[idx + 1] - targetG;
      const db = data[idx + 2] - targetB;
      const da = data[idx + 3] - targetA;
      return dr * dr + dg * dg + db * db + da * da <= tolSq;
    };

    const visited = new Uint8Array(width * height);
    let minX = width;
    let minY = height;
    let maxX = -1;
    let maxY = -1;

    if (this.options.contiguous) {
      // Breadth-First-Search (BFS) flood fill
      // Each pixel is queued at most once, so the image size is always enough. The old
      // cap of 1,000,000 stopped fills partway on photos above about one megapixel.
      const queue = new Int32Array(width * height);
      let head = 0;
      let tail = 0;

      const seedPixel = ly * width + lx;
      queue[tail++] = seedPixel;
      visited[seedPixel] = 1;

      while (head < tail) {
        const curr = queue[head++];
        const cx = curr % width;
        const cy = Math.floor(curr / width);

        if (cx < minX) minX = cx;
        if (cy < minY) minY = cy;
        if (cx > maxX) maxX = cx;
        if (cy > maxY) maxY = cy;

        // Check 4 adjacent cardinal neighbors without temporary array allocations
        // North
        if (cy > 0) {
          const n = (cy - 1) * width + cx;
          if (visited[n] === 0) {
            if (isMatch(n)) {
              visited[n] = 1;
              if (tail < queue.length) queue[tail++] = n;
            } else {
              visited[n] = 2;
            }
          }
        }
        // South
        if (cy < height - 1) {
          const n = (cy + 1) * width + cx;
          if (visited[n] === 0) {
            if (isMatch(n)) {
              visited[n] = 1;
              if (tail < queue.length) queue[tail++] = n;
            } else {
              visited[n] = 2;
            }
          }
        }
        // West
        if (cx > 0) {
          const n = cy * width + (cx - 1);
          if (visited[n] === 0) {
            if (isMatch(n)) {
              visited[n] = 1;
              if (tail < queue.length) queue[tail++] = n;
            } else {
              visited[n] = 2;
            }
          }
        }
        // East
        if (cx < width - 1) {
          const n = cy * width + (cx + 1);
          if (visited[n] === 0) {
            if (isMatch(n)) {
              visited[n] = 1;
              if (tail < queue.length) queue[tail++] = n;
            } else {
              visited[n] = 2;
            }
          }
        }
      }
    } else {
      // Non-contiguous: Scan entire layer for matching colors
      const totalPixels = width * height;
      for (let p = 0; p < totalPixels; p++) {
        if (isMatch(p)) {
          visited[p] = 1;
          const cx = p % width;
          const cy = Math.floor(p / width);
          if (cx < minX) minX = cx;
          if (cy < minY) minY = cy;
          if (cx > maxX) maxX = cx;
          if (cy > maxY) maxY = cy;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      return null;
    }

    const selW = maxX - minX + 1;
    const selH = maxY - minY + 1;
    const maskData = new Uint8Array(selW * selH);

    // Build compact sub-rectangle mask buffer
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const fullIdx = y * width + x;
        if (visited[fullIdx] === 1) {
          const subIdx = (y - minY) * selW + (x - minX);
          maskData[subIdx] = 255;
        }
      }
    }

    const maskCanvas = createCanvas(selW, selH);
    const mCtx = maskCanvas.getContext('2d');
    if (mCtx) {
      try {
        const mImgData = mCtx.createImageData(selW, selH);
        for (let i = 0; i < maskData.length; i++) {
          if (maskData[i] > 0) {
            const pIdx = i * 4;
            mImgData.data[pIdx] = 56;
            mImgData.data[pIdx + 1] = 189;
            mImgData.data[pIdx + 2] = 248;
            mImgData.data[pIdx + 3] = 75; // Translucent sky-blue tint
          }
        }
        mCtx.putImageData(mImgData, 0, 0);
      } catch {
        // Safe fallback in headless test environments
      }
    }

    const boundingBox: Rect = {
      x: layer.x + minX,
      y: layer.y + minY,
      width: selW,
      height: selH,
    };

    selectionMask.setMask(boundingBox, maskData, maskCanvas);
    return boundingBox;
  }
}
