import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';

export interface PaintBucketOptions {
  color: string;
  tolerance: number; // 0 to 255
}

export class PaintBucketTool extends BaseTool {
  public readonly name = 'paint-bucket';
  public options: PaintBucketOptions;

  constructor(options?: Partial<PaintBucketOptions>) {
    super();
    this.options = {
      color: options?.color ?? '#000000',
      tolerance: options?.tolerance ?? 32,
    };
  }

  public onPointerDown(x: number, y: number, layer: Layer): void {
    if (layer.locked) return;
    this.fill(x, y, layer);
  }

  public onPointerMove(_x: number, _y: number, _layer: Layer): void {}
  public onPointerUp(_layer: Layer): void {}

  public fill(startX: number, startY: number, layer: Layer): void {
    const lx = Math.floor(startX - layer.x);
    const ly = Math.floor(startY - layer.y);

    if (lx < 0 || lx >= layer.width || ly < 0 || ly >= layer.height) return;
    if (this.selectionMask?.hasSelection() && !this.selectionMask.isInside(startX, startY)) return;

    const imgData = layer.ctx.getImageData(0, 0, layer.width, layer.height);
    layer.invalidateRenderCache();
    const data = imgData.data;
    const width = layer.width;
    const height = layer.height;

    const fillColor = this.parseHexColor(this.options.color);
    const startIdx = (ly * width + lx) * 4;
    const targetR = data[startIdx];
    const targetG = data[startIdx + 1];
    const targetB = data[startIdx + 2];
    const targetA = data[startIdx + 3];

    // If target color already matches fill color within tolerance, no-op
    if (this.colorMatch(targetR, targetG, targetB, targetA, fillColor[0], fillColor[1], fillColor[2], fillColor[3], 0)) {
      return;
    }

    // Use flat Int32Array queue to prevent GC thrashing, bounded to safe allocation limit
    const initialQueue = Math.min(1000000, width * height * 2);
    let queue = new Int32Array(initialQueue);
    let qHead = 0;
    let qTail = 0;

    queue[qTail++] = lx;
    queue[qTail++] = ly;

    const visited = new Uint8Array(width * height);
    visited[ly * width + lx] = 1;

    const tol = this.options.tolerance;
    const hasSel = this.selectionMask?.hasSelection() ?? false;
    const selRect = this.selectionMask?.rect;

    while (qHead < qTail) {
      const cx = queue[qHead++];
      const cy = queue[qHead++];
      const idx = (cy * width + cx) * 4;

      // Color current pixel
      data[idx] = fillColor[0];
      data[idx + 1] = fillColor[1];
      data[idx + 2] = fillColor[2];
      data[idx + 3] = fillColor[3];

      // 4-way neighbors
      const neighbors = [
        cx + 1, cy,
        cx - 1, cy,
        cx, cy + 1,
        cx, cy - 1,
      ];

      for (let i = 0; i < 8; i += 2) {
        const nx = neighbors[i];
        const ny = neighbors[i + 1];

        if (nx >= 0 && nx < width && ny >= 0 && ny < height) {
          const nVisitedIdx = ny * width + nx;
          if (visited[nVisitedIdx] === 0) {
            visited[nVisitedIdx] = 1;

            if (hasSel) {
              const docX = nx + layer.x;
              const docY = ny + layer.y;
              // Fast bounding box reject before ray casting
              if (
                selRect &&
                (docX < selRect.x ||
                  docX > selRect.x + selRect.width ||
                  docY < selRect.y ||
                  docY > selRect.y + selRect.height)
              ) {
                continue;
              }
              if (!this.selectionMask!.isInside(docX, docY)) {
                continue;
              }
            }

            const nIdx = nVisitedIdx * 4;
            const nr = data[nIdx];
            const ng = data[nIdx + 1];
            const nb = data[nIdx + 2];
            const na = data[nIdx + 3];

            if (this.colorMatch(nr, ng, nb, na, targetR, targetG, targetB, targetA, tol)) {
              if (qTail >= queue.length - 2) {
                if (queue.length * 2 <= 8000000) {
                  const nextQueue = new Int32Array(queue.length * 2);
                  nextQueue.set(queue);
                  queue = nextQueue;
                } else {
                  continue;
                }
              }
              queue[qTail++] = nx;
              queue[qTail++] = ny;
            }
          }
        }
      }
    }

    layer.ctx.putImageData(imgData, 0, 0);
  }

  private colorMatch(
    r1: number, g1: number, b1: number, a1: number,
    r2: number, g2: number, b2: number, a2: number,
    tolerance: number
  ): boolean {
    const diff = Math.abs(r1 - r2) + Math.abs(g1 - g2) + Math.abs(b1 - b2) + Math.abs(a1 - a2);
    return diff <= tolerance * 4;
  }

  private parseHexColor(hex: string): [number, number, number, number] {
    let clean = hex.replace('#', '');
    if (clean.length === 3) {
      clean = clean.split('').map((c) => c + c).join('');
    }
    const num = parseInt(clean, 16);
    return [(num >> 16) & 255, (num >> 8) & 255, num & 255, 255];
  }
}
