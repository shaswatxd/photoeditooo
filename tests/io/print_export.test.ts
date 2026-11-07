import { describe, it, expect, beforeEach } from 'vitest';
import { TiffEncoder } from '../../src/core/io/TiffEncoder';
import { PdfExporter } from '../../src/core/io/PdfExporter';
import { Layer } from '../../src/core/Layer';
import { BrushTool } from '../../src/core/tools/BrushTool';
import { EraserTool } from '../../src/core/tools/EraserTool';
import { useEditorStore } from '../../src/store/useEditorStore';

const ascii = (bytes: Uint8Array, start: number, length: number) =>
  String.fromCharCode(...Array.from(bytes.subarray(start, start + length)));

const u16 = (bytes: Uint8Array, at: number) => bytes[at] | (bytes[at + 1] << 8);
const u32 = (bytes: Uint8Array, at: number) =>
  (bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16) | (bytes[at + 3] << 24)) >>> 0;

/** Reads the tags of the first IFD into a map, for structural assertions. */
function readTiffTags(bytes: Uint8Array): Map<number, { type: number; count: number; value: number; offset: number }> {
  const tags = new Map<number, { type: number; count: number; value: number; offset: number }>();
  const ifdOffset = u32(bytes, 4);
  const count = u16(bytes, ifdOffset);
  for (let i = 0; i < count; i++) {
    const at = ifdOffset + 2 + i * 12;
    const tag = u16(bytes, at);
    const type = u16(bytes, at + 2);
    const valueCount = u32(bytes, at + 4);
    const value = u32(bytes, at + 8);
    tags.set(tag, { type, count: valueCount, value, offset: at + 8 });
  }
  return tags;
}

describe('TIFF export', () => {
  const rgba = new Uint8ClampedArray([
    // 2x2: red, green / blue, transparent white
    255, 0, 0, 255,
    0, 255, 0, 255,
    0, 0, 255, 255,
    255, 255, 255, 0,
  ]);

  it('writes a little-endian baseline TIFF with RGBA and resolution tags', () => {
    const bytes = TiffEncoder.encode({ width: 2, height: 2, data: rgba }, { dpi: 300 });

    expect(ascii(bytes, 0, 2)).toBe('II');
    expect(u16(bytes, 2)).toBe(42);

    const tags = readTiffTags(bytes);
    expect(tags.get(256)?.value).toBe(2); // ImageWidth
    expect(tags.get(257)?.value).toBe(2); // ImageLength
    expect(tags.get(259)?.value).toBe(1); // no compression
    expect(tags.get(262)?.value).toBe(2); // RGB
    expect(tags.get(277)?.value).toBe(4); // RGBA
    expect(tags.get(338)?.value).toBe(2); // unassociated alpha
    expect(tags.get(296)?.value).toBe(2); // inches

    // BitsPerSample points at [8,8,8,8]
    const bitsAt = tags.get(258)!.value;
    expect([u16(bytes, bitsAt), u16(bytes, bitsAt + 2), u16(bytes, bitsAt + 4), u16(bytes, bitsAt + 6)]).toEqual([
      8, 8, 8, 8,
    ]);

    // Resolution is a rational: 300/1
    const xResAt = tags.get(282)!.value;
    expect(u32(bytes, xResAt)).toBe(300000);
    expect(u32(bytes, xResAt + 4)).toBe(1000);
  });

  it('stores the actual pixel values in strip order', () => {
    const bytes = TiffEncoder.encode({ width: 2, height: 2, data: rgba });
    const tags = readTiffTags(bytes);
    const stripAt = tags.get(273)!.value;

    expect(Array.from(bytes.subarray(stripAt, stripAt + 8))).toEqual([255, 0, 0, 255, 0, 255, 0, 255]);
  });

  it('composites transparency onto white when alpha is dropped', () => {
    const bytes = TiffEncoder.encode({ width: 2, height: 2, data: rgba }, { alpha: false });
    const tags = readTiffTags(bytes);
    expect(tags.get(277)?.value).toBe(3); // RGB only
    expect(tags.has(338)).toBe(false);

    const stripAt = tags.get(273)!.value;
    const lastPixel = stripAt + 3 * 3;
    expect(Array.from(bytes.subarray(lastPixel, lastPixel + 3))).toEqual([255, 255, 255]);
  });

  it('splits a tall image into multiple strips', () => {
    const height = 200;
    const width = 400;
    const data = new Uint8ClampedArray(width * height * 4).fill(200);
    const bytes = TiffEncoder.encode({ width, height, data });

    const tags = readTiffTags(bytes);
    expect(tags.get(278)!.value).toBeLessThan(height); // RowsPerStrip
    expect(tags.get(279)!.count).toBeGreaterThan(1); // more than one StripByteCounts entry
  });

  it('refuses an empty document instead of writing a corrupt file', () => {
    expect(() =>
      TiffEncoder.encode({ width: 0, height: 10, data: new Uint8ClampedArray(0) })
    ).toThrow(/non-empty/);
  });
});

describe('PDF export', () => {
  const image = {
    width: 300,
    height: 150,
    data: new Uint8ClampedArray(300 * 150 * 4).fill(128),
  };

  it('writes a single-page PDF sized from the DPI', async () => {
    const bytes = await PdfExporter.encode(image, {
      dpi: 300,
      title: 'Poster (final)',
      createdAt: new Date(Date.UTC(2026, 10, 7, 12, 0, 0)),
    });
    const text = new TextDecoder().decode(bytes.subarray(0, 4000));

    expect(text.startsWith('%PDF-1.4')).toBe(true);
    expect(text).toContain('/Type /Catalog');
    expect(text).toContain('/Type /Page');
    // 300 px at 300 DPI = 72 pt by 36 pt
    expect(text).toContain('/MediaBox [0 0 72.00 36.00]');
    expect(text).toContain('/Width 300 /Height 150');
    expect(text).toContain('/CreationDate (D:20261107120000Z)');
    // Parentheses in the title must not break the PDF string.
    expect(text).toContain('/Title (Poster _final_)');
    expect(text).toContain('%%EOF');
  });

  it('compresses the image stream and keeps the xref offsets accurate', async () => {
    const bytes = await PdfExporter.encode(image, { dpi: 72 });
    // Latin-1 keeps one character per byte so the offsets in the file match
    // string indices (the header contains a binary comment).
    const text = new TextDecoder('latin1').decode(bytes);

    const xrefAt = text.lastIndexOf('\nxref\n') + 1;
    const trailer = text.slice(xrefAt);
    expect(trailer).toContain('/Size 7');
    expect(trailer).toContain('/Root 1 0 R');

    const startxref = Number(text.slice(text.lastIndexOf('startxref') + 9).trim().split('\n')[0]);
    expect(text.slice(startxref, startxref + 4)).toBe('xref');

    // Every non-free xref entry must point at "<id> 0 obj".
    const entries = trailer.split('\n').filter((line) => /^\d{10} \d{5} n/.test(line));
    expect(entries.length).toBe(6);
    entries.forEach((line, index) => {
      const offset = Number(line.slice(0, 10));
      expect(text.slice(offset, offset + `${index + 1} 0 obj`.length)).toBe(`${index + 1} 0 obj`);
    });

    // Chromium and Node both expose CompressionStream, so the stream is filtered.
    if (typeof CompressionStream === 'function') {
      expect(text).toContain('/Filter /FlateDecode');
    }
  });

  it('refuses an empty document', async () => {
    await expect(
      PdfExporter.encode({ width: 0, height: 0, data: new Uint8ClampedArray(0) })
    ).rejects.toThrow(/non-empty/);
  });
});

describe('Distribute layers', () => {
  beforeEach(() => {
    useEditorStore.getState().closeDocument();
  });

  function seedThreeLayers() {
    const store = useEditorStore.getState();
    store.initDocument({ width: 400, height: 200, name: 'Distribute' });
    const base = useEditorStore.getState().layers[0];
    base.x = 0;
    base.y = 0;
    base.width = 20;
    base.height = 20;

    const second = base.clone('second');
    second.x = 30;
    second.y = 10;
    const third = base.clone('third');
    third.x = 380;
    third.y = 50;

    useEditorStore.setState({ layers: [base, second, third] });
    // A baseline entry so undo has a state to return to.
    useEditorStore.getState().pushHistory('Seed layers');
    return { base, second, third };
  }

  it('evens out horizontal centres while keeping the outer layers fixed', () => {
    const { base, second, third } = seedThreeLayers();

    useEditorStore.getState().distributeLayers('horizontal');

    const layers = useEditorStore.getState().layers;
    const centers = layers.map((l) => l.x + l.width / 2);
    expect(centers).toEqual([10, 200, 390]);
    expect(layers[0].x).toBe(base.x);
    expect(layers[2].x).toBe(third.x);
    expect(layers[1].x).toBe(190);
    expect(second.y).toBe(10); // untouched on the other axis
  });

  it('evens out vertical centres and is undoable', () => {
    const { base, second } = seedThreeLayers();
    const originalY = second.y;

    useEditorStore.getState().distributeLayers('vertical');
    const centers = useEditorStore.getState().layers.map((l) => l.y + l.height / 2);
    // y = 0, 10, 50 with height 20 → centres 10, 20, 60 → middle lands on 35.
    expect(centers).toEqual([10, 35, 60]);

    useEditorStore.getState().undo();
    expect(useEditorStore.getState().layers[1].y).toBe(originalY);
    expect(useEditorStore.getState().layers[0].x).toBe(base.x);
    expect(useEditorStore.getState().layers.length).toBe(3);
  });

  it('does nothing with fewer than three layers', () => {
    const store = useEditorStore.getState();
    store.initDocument({ width: 100, height: 100, name: 'Two' });
    const before = useEditorStore.getState().layers.map((l) => l.x);
    const historyBefore = useEditorStore.getState().historyEntries.length;

    useEditorStore.getState().distributeLayers('horizontal');

    expect(useEditorStore.getState().layers.map((l) => l.x)).toEqual(before);
    expect(useEditorStore.getState().historyEntries.length).toBe(historyBefore);
  });
});

describe('Brush and eraser pressure dynamics', () => {
  it('scales the stamped diameter with stylus pressure', () => {
    const brush = new BrushTool({ size: 100, hardness: 1 });
    const layer = new Layer({ name: 'paint', width: 200, height: 200 });

    brush.onPointerDown(50, 50, layer, 1);
    expect(brush.getEffectiveSize()).toBe(100);

    brush.onPointerMove(60, 50, layer, 0.5);
    expect(brush.getEffectiveSize()).toBeCloseTo(100 * (0.15 + 0.85 * 0.5), 5);
    expect(brush.getEffectiveSize()).toBeLessThan(100);
    expect(brush.getEffectiveSize()).toBeGreaterThan(0);
  });

  it('keeps full size when pressure scaling is disabled', () => {
    const brush = new BrushTool({ size: 40, pressureSize: false });
    const layer = new Layer({ name: 'paint', width: 100, height: 100 });

    brush.onPointerDown(10, 10, layer, 0.2);
    expect(brush.getEffectiveSize()).toBe(40);
  });

  it('resets pressure between strokes so a mouse stroke is not tapered', () => {
    const brush = new BrushTool({ size: 20 });
    const layer = new Layer({ name: 'paint', width: 100, height: 100 });

    brush.onPointerDown(10, 10, layer, 0.1);
    expect(brush.getPressure()).toBe(0.1);
    brush.onPointerUp(layer);
    brush.reset();

    expect(brush.getPressure()).toBe(1);
    expect(brush.getEffectiveSize()).toBe(20);
  });

  it('clamps out-of-range and non-finite pressure', () => {
    const brush = new BrushTool({ size: 10 });
    const layer = new Layer({ name: 'paint', width: 50, height: 50 });

    brush.onPointerDown(5, 5, layer, 5);
    expect(brush.getPressure()).toBe(1);
    brush.onPointerMove(6, 6, layer, Number.NaN);
    expect(brush.getPressure()).toBe(1);
    brush.onPointerMove(7, 7, layer, -3);
    expect(brush.getPressure()).toBe(0);
  });

  it('tapers the eraser with pressure as well', () => {
    const eraser = new EraserTool({ size: 50 });
    const layer = new Layer({ name: 'erase', width: 100, height: 100 });

    eraser.onPointerDown(20, 20, layer, 1);
    expect(eraser.getEffectiveSize()).toBe(50);

    eraser.onPointerMove(30, 20, layer, 0.4);
    expect(eraser.getEffectiveSize()).toBeCloseTo(50 * (0.15 + 0.85 * 0.4), 5);
  });
});
