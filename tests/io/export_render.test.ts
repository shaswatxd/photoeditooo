import { describe, it, expect, vi } from 'vitest';
import { Layer } from '../../src/core/Layer';
import { SelectionMask } from '../../src/core/SelectionMask';
import { SvgExporter } from '../../src/core/io/SvgExporter';
import { crc32 } from '../../src/core/io/zipBuilder';
import { createCanvas } from '../../src/utils/canvasHelper';
import {
  cropCanvas,
  fitCanvasLimits,
  layerSubtree,
  opaqueBounds,
  renderLayerAlone,
  renderSelectionArea,
  selectionExportRect,
  withPngDpi,
} from '../../src/core/io/exportRender';

function alphaAt(canvas: HTMLCanvasElement, x: number, y: number): number {
  return canvas.getContext('2d')!.getImageData(x, y, 1, 1).data[3];
}

function filledLayer(name: string, w: number, h: number, x = 0, y = 0, extra: Partial<ConstructorParameters<typeof Layer>[0]> = {}): Layer {
  const layer = new Layer({ name, width: w, height: h, x, y, ...extra });
  layer.ctx.fillRect(0, 0, w, h);
  return layer;
}

describe('Export: one layer on its own', () => {
  it('renders the layer the way the canvas shows it (render canvas, position)', () => {
    const layer = filledLayer('Logo', 10, 10, 20, 5);
    const spy = vi.spyOn(layer, 'getRenderCanvas');
    const out = renderLayerAlone(layer, [layer], 60, 40);
    expect(spy).toHaveBeenCalled();
    expect(out.width).toBe(60);
    expect(alphaAt(out, 25, 10)).toBe(255);
    expect(alphaAt(out, 5, 10)).toBe(0);
  });

  it('still renders a hidden layer, and leaves it hidden', () => {
    const layer = filledLayer('Hidden', 10, 10, 0, 0, { visible: false });
    const out = renderLayerAlone(layer, [layer], 20, 20);
    expect(alphaAt(out, 5, 5)).toBe(255);
    expect(layer.visible).toBe(false);
  });

  it("renders a group's children, and nothing outside the group", () => {
    const outside = filledLayer('Background', 40, 40);
    const group = new Layer({ name: 'Group', width: 40, height: 40, isGroup: true });
    const child = filledLayer('Child', 5, 5, 30, 30, { groupId: group.id });
    const all = [outside, group, child];
    expect(layerSubtree(group, all).map((l) => l.name)).toEqual(['Group', 'Child']);

    const out = renderLayerAlone(group, all, 40, 40);
    expect(alphaAt(out, 32, 32)).toBe(255);
    expect(alphaAt(out, 2, 2)).toBe(0);
  });
});

describe('Export: selection area', () => {
  it('rounds the selection box out to whole pixels and keeps it inside the document', () => {
    expect(selectionExportRect({ x: 10.4, y: -5, width: 20.2, height: 30 }, 100, 20)).toEqual({
      x: 10,
      y: 0,
      width: 21,
      height: 20,
    });
    expect(selectionExportRect({ x: 200, y: 0, width: 10, height: 10 }, 100, 100)).toBeNull();
    expect(selectionExportRect(null, 100, 100)).toBeNull();
  });

  it("crops to the selection's own size and keeps an ellipse's shape", () => {
    const layer = filledLayer('Photo', 100, 80);
    const selection = new SelectionMask();
    selection.setEllipse(20, 10, 40, 30);
    const out = renderSelectionArea([layer], selection, 100, 80)!;
    expect(out.width).toBe(40);
    expect(out.height).toBe(30);
    expect(alphaAt(out, 20, 15)).toBe(255);
    expect(alphaAt(out, 0, 0)).toBe(0);
    expect(alphaAt(out, 39, 29)).toBe(0);
  });
});

describe('Export: sizes and trimming', () => {
  it('shrinks a size the browser cannot hold in one canvas, keeping its shape', () => {
    const limits = { maxDimension: 16384, maxArea: 67108864 };
    expect(fitCanvasLimits(4000, 3000, limits)).toEqual({ width: 4000, height: 3000 });
    const big = fitCanvasLimits(12000, 9000, limits);
    expect(big.width * big.height).toBeLessThanOrEqual(limits.maxArea);
    expect(Math.abs(big.width / big.height - 4 / 3)).toBeLessThan(0.01);
    expect(fitCanvasLimits(40000, 100, limits).width).toBe(16384);
  });

  it('finds the box around visible pixels and crops to it', () => {
    const canvas = createCanvas(50, 50);
    canvas.getContext('2d')!.fillRect(10, 20, 5, 3);
    const box = opaqueBounds(canvas);
    expect(box).toEqual({ x: 10, y: 20, width: 5, height: 3 });
    const cropped = cropCanvas(canvas, box!);
    expect(cropped.width).toBe(5);
    expect(alphaAt(cropped, 0, 0)).toBe(255);
    expect(opaqueBounds(createCanvas(10, 10))).toBeNull();
  });
});

function chunk(type: string, data: number[]): number[] {
  const body = [...type].map((c) => c.charCodeAt(0)).concat(data);
  const len = data.length;
  const crc = crc32(Uint8Array.from(body));
  return [len >>> 24, (len >>> 16) & 255, (len >>> 8) & 255, len & 255, ...body, crc >>> 24, (crc >>> 16) & 255, (crc >>> 8) & 255, crc & 255];
}

const SIGNATURE = [137, 80, 78, 71, 13, 10, 26, 10];
const IHDR = chunk('IHDR', [0, 0, 0, 1, 0, 0, 0, 1, 8, 6, 0, 0, 0]);
const IEND = chunk('IEND', []);

function chunkTypes(bytes: Uint8Array): string[] {
  const types: string[] = [];
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let at = 8;
  while (at + 12 <= bytes.length) {
    const len = view.getUint32(at);
    types.push(String.fromCharCode(...bytes.subarray(at + 4, at + 8)));
    at += 12 + len;
  }
  return types;
}

describe('Export: PNG print resolution', () => {
  it('writes the chosen DPI into the PNG right after its header, with a valid checksum', () => {
    const png = Uint8Array.from([...SIGNATURE, ...IHDR, ...IEND]);
    const out = withPngDpi(png, 300);
    expect(chunkTypes(out)).toEqual(['IHDR', 'pHYs', 'IEND']);

    const at = 8 + IHDR.length;
    const view = new DataView(out.buffer, out.byteOffset);
    expect(view.getUint32(at + 8)).toBe(11811); // 300 dpi in pixels per metre
    expect(view.getUint32(at + 12)).toBe(11811);
    expect(out[at + 16]).toBe(1);
    expect(view.getUint32(at + 17)).toBe(crc32(out.subarray(at + 4, at + 17)));
  });

  it('replaces an old resolution instead of writing two, and leaves other files alone', () => {
    const old = chunk('pHYs', [0, 0, 11, 19, 0, 0, 11, 19, 1]);
    const png = Uint8Array.from([...SIGNATURE, ...IHDR, ...old, ...IEND]);
    expect(chunkTypes(withPngDpi(png, 72))).toEqual(['IHDR', 'pHYs', 'IEND']);
    const notPng = Uint8Array.from([1, 2, 3]);
    expect(withPngDpi(notPng, 300)).toBe(notPng);
  });
});

describe('Export: SVG size', () => {
  it('scales the whole document into the chosen size instead of cropping it', () => {
    const layer = filledLayer('Art', 100, 50);
    const { svg } = SvgExporter.exportToSvg([layer], 100, 50, { width: 200, height: 100 });
    expect(svg).toContain('width="200" height="100" viewBox="0 0 100 50"');
  });
});
