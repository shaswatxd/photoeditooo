import { BaseTool } from './BaseTool';
import { Layer } from '../Layer';
import { PixelWindow, type DabPixels } from './PixelWindow';
import { Point } from '../../types/editor';

export type BlurSharpenMode = 'blur' | 'sharpen' | 'smudge';

export interface BlurSharpenOptions {
  mode: BlurSharpenMode;
  size: number;
  strength: number; // 0.05 to 1.0
}

export class BlurSharpenTool extends BaseTool {
  public readonly name = 'blur-sharpen';
  public options: BlurSharpenOptions;
  public lastPoint: Point | null = null;
  private smudgeBuffer: { r: number; g: number; b: number; a: number }[] | null = null;
  private smudgeBufferSize: number = 0;

  constructor(options?: Partial<BlurSharpenOptions>) {
    super();
    this.options = {
      mode: options?.mode ?? 'blur',
      size: options?.size ?? 30,
      strength: options?.strength ?? 0.5,
    };
  }

  public onPointerDown(x: number, y: number, layer: Layer): void {
    if (layer.locked) return;
    this.lastPoint = { x, y };

    if (this.options.mode === 'smudge') {
      this.initSmudgeBuffer(x, y, layer);
    }

    this.applyAt(x, y, layer);
  }

  public onPointerMove(x: number, y: number, layer: Layer): void {
    if (layer.locked || !this.lastPoint) return;

    const dx = x - this.lastPoint.x;
    const dy = y - this.lastPoint.y;
    const dist = Math.hypot(dx, dy);
    const step = Math.max(2, this.options.size / 4);

    if (dist >= step) {
      const steps = Math.floor(dist / step);
      // Room for the dab, its 1px border and rounding.
      const pixels = PixelWindow.around(layer, [{ x: this.lastPoint.x, y: this.lastPoint.y }, { x, y }], this.options.size / 2 + 4);
      if (pixels) {
      for (let i = 1; i <= steps; i++) {
        const ix = this.lastPoint.x + (dx * i) / steps;
        const iy = this.lastPoint.y + (dy * i) / steps;
        this.applyAt(ix, iy, layer, pixels);
      }
      pixels.flush();
      }
      this.lastPoint = { x, y };
    }
  }

  public onPointerUp(_layer: Layer): void {
    this.reset();
  }

  public override reset(): void {
    this.lastPoint = null;
    this.smudgeBuffer = null;
    this.smudgeBufferSize = 0;
  }

  private initSmudgeBuffer(docX: number, docY: number, layer: Layer): void {
    const lx = Math.round(docX - layer.x);
    const ly = Math.round(docY - layer.y);
    const r = Math.round(this.options.size / 2);
    const diam = Math.max(1, Math.min(r * 2, Math.min(layer.width, layer.height)));
    this.smudgeBufferSize = diam;
    this.smudgeBuffer = [];

    const startX = Math.max(0, Math.min(layer.width - diam, lx - Math.floor(diam / 2)));
    const startY = Math.max(0, Math.min(layer.height - diam, ly - Math.floor(diam / 2)));
    const imgData = layer.ctx.getImageData(startX, startY, diam, diam);
    layer.invalidateRegionEdit();
    const data = imgData.data;

    for (let i = 0; i < data.length; i += 4) {
      this.smudgeBuffer.push({
        r: data[i],
        g: data[i + 1],
        b: data[i + 2],
        a: data[i + 3],
      });
    }
  }

  public applyAt(docX: number, docY: number, layer: Layer, pixels: DabPixels = layer.ctx): void {
    if (layer.locked) return;

    const lx = Math.round(docX - layer.x);
    const ly = Math.round(docY - layer.y);
    const radius = Math.max(1, Math.round(this.options.size / 2));

    const minX = Math.max(1, lx - radius);
    const maxX = Math.min(layer.width - 2, lx + radius);
    const minY = Math.max(1, ly - radius);
    const maxY = Math.min(layer.height - 2, ly + radius);

    const rw = maxX - minX + 1;
    const rh = maxY - minY + 1;
    if (rw <= 0 || rh <= 0) return;

    // Read full bounding box + 1px border for convolution
    const sampleMinX = Math.max(0, minX - 1);
    const sampleMinY = Math.max(0, minY - 1);
    const sampleMaxX = Math.min(layer.width - 1, maxX + 1);
    const sampleMaxY = Math.min(layer.height - 1, maxY + 1);
    const sampleW = sampleMaxX - sampleMinX + 1;
    const sampleH = sampleMaxY - sampleMinY + 1;

    const imgData = pixels.getImageData(sampleMinX, sampleMinY, sampleW, sampleH);
    layer.invalidateRegionEdit();
    const srcData = new Uint8ClampedArray(imgData.data);
    const dstData = imgData.data;

    const strength = Math.max(0.05, Math.min(1.0, this.options.strength));
    const mode = this.options.mode;

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        // Doc coords for selection clipping
        const worldX = x + layer.x;
        const worldY = y + layer.y;
        if (this.selectionMask?.hasSelection() && !this.selectionMask.isInside(worldX, worldY)) {
          continue;
        }

        const dist = Math.hypot(x - lx, y - ly);
        if (dist > radius) continue;

        const falloff = (1 - dist / radius);
        const effAlpha = falloff * strength;

        const localX = x - sampleMinX;
        const localY = y - sampleMinY;
        const idx = (localY * sampleW + localX) * 4;

        if (mode === 'blur') {
          // 3x3 Box/Gaussian blur kernel
          let sumR = 0, sumG = 0, sumB = 0, sumA = 0;
          let count = 0;

          for (let ky = -1; ky <= 1; ky++) {
            for (let kx = -1; kx <= 1; kx++) {
              const sx = localX + kx;
              const sy = localY + ky;
              if (sx >= 0 && sx < sampleW && sy >= 0 && sy < sampleH) {
                const sIdx = (sy * sampleW + sx) * 4;
                sumR += srcData[sIdx];
                sumG += srcData[sIdx + 1];
                sumB += srcData[sIdx + 2];
                sumA += srcData[sIdx + 3];
                count++;
              }
            }
          }

          if (count > 0) {
            const avgR = sumR / count;
            const avgG = sumG / count;
            const avgB = sumB / count;
            const avgA = sumA / count;

            dstData[idx] = Math.round(srcData[idx] * (1 - effAlpha) + avgR * effAlpha);
            dstData[idx + 1] = Math.round(srcData[idx + 1] * (1 - effAlpha) + avgG * effAlpha);
            dstData[idx + 2] = Math.round(srcData[idx + 2] * (1 - effAlpha) + avgB * effAlpha);
            dstData[idx + 3] = Math.round(srcData[idx + 3] * (1 - effAlpha) + avgA * effAlpha);
          }
        } else if (mode === 'sharpen') {
          // Unsharp mask 3x3 kernel
          // Center = 5, top/bottom/left/right = -1
          const cR = srcData[idx];
          const cG = srcData[idx + 1];
          const cB = srcData[idx + 2];

          const topIdx = ((localY - 1) * sampleW + localX) * 4;
          const botIdx = ((localY + 1) * sampleW + localX) * 4;
          const leftIdx = (localY * sampleW + (localX - 1)) * 4;
          const rightIdx = (localY * sampleW + (localX + 1)) * 4;

          const sharpR = Math.max(0, Math.min(255, 5 * cR - (srcData[topIdx] + srcData[botIdx] + srcData[leftIdx] + srcData[rightIdx])));
          const sharpG = Math.max(0, Math.min(255, 5 * cG - (srcData[topIdx + 1] + srcData[botIdx + 1] + srcData[leftIdx + 1] + srcData[rightIdx + 1])));
          const sharpB = Math.max(0, Math.min(255, 5 * cB - (srcData[topIdx + 2] + srcData[botIdx + 2] + srcData[leftIdx + 2] + srcData[rightIdx + 2])));

          dstData[idx] = Math.round(cR * (1 - effAlpha) + sharpR * effAlpha);
          dstData[idx + 1] = Math.round(cG * (1 - effAlpha) + sharpG * effAlpha);
          dstData[idx + 2] = Math.round(cB * (1 - effAlpha) + sharpB * effAlpha);
        } else if (mode === 'smudge' && this.smudgeBuffer) {
          // Smear from smudgeBuffer into canvas
          const diam = this.smudgeBufferSize;
          const bufX = Math.max(0, Math.min(diam - 1, Math.round(((x - minX) / Math.max(1, rw)) * (diam - 1))));
          const bufY = Math.max(0, Math.min(diam - 1, Math.round(((y - minY) / Math.max(1, rh)) * (diam - 1))));
          const bufIdx = Math.max(0, Math.min(this.smudgeBuffer.length - 1, bufY * diam + bufX));
          const sm = this.smudgeBuffer[bufIdx];

          if (sm) {
            dstData[idx] = Math.round(srcData[idx] * (1 - effAlpha) + sm.r * effAlpha);
            dstData[idx + 1] = Math.round(srcData[idx + 1] * (1 - effAlpha) + sm.g * effAlpha);
            dstData[idx + 2] = Math.round(srcData[idx + 2] * (1 - effAlpha) + sm.b * effAlpha);

            // Pickup new color into buffer
            sm.r = Math.round(sm.r * 0.6 + dstData[idx] * 0.4);
            sm.g = Math.round(sm.g * 0.6 + dstData[idx + 1] * 0.4);
            sm.b = Math.round(sm.b * 0.6 + dstData[idx + 2] * 0.4);
          }
        }
      }
    }

    pixels.putImageData(imgData, sampleMinX, sampleMinY);
    layer.markPixelsDirty(sampleMinX, sampleMinY, sampleW, sampleH);
  }
}
