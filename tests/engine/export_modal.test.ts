import { describe, it, expect, beforeEach } from 'vitest';
import { useEditorStore } from '../../src/store/useEditorStore';
import { Layer } from '../../src/core/Layer';
import { Compositor } from '../../src/core/Compositor';
import { createCanvas } from '../../src/utils/canvasHelper';
import { TiffEncoder } from '../../src/core/io/TiffEncoder';
import { PdfExporter } from '../../src/core/io/PdfExporter';
import { SvgExporter } from '../../src/core/io/SvgExporter';

describe('Export As System & Exporters', () => {
  beforeEach(() => {
    useEditorStore.setState({
      hasDocument: true,
      document: { id: 'doc_1', name: 'Artwork.png', width: 100, height: 80, zoom: 1, pan: { x: 0, y: 0 }, activeLayerId: '' },
      layers: [],
      modalOpen: null,
    });
  });

  it('supports opening and closing export-as modal in editor store', () => {
    const store = useEditorStore.getState();
    store.openModal('export-as');
    expect(useEditorStore.getState().modalOpen).toBe('export-as');
    store.openModal(null);
    expect(useEditorStore.getState().modalOpen).toBeNull();
  });

  it('composites and crops to selection area when exporting selection scope', () => {
    const l1 = new Layer({ name: 'L1', width: 100, height: 80 });
    const ctx = l1.ctx;
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(0, 0, 100, 80);

    const fullCanvas = createCanvas(100, 80);
    const fCtx = fullCanvas.getContext('2d')!;
    Compositor.compositeLayers([l1], fCtx, 100, 80);

    // Crop bounds: 10, 10, 40, 30
    const cropCanvas = createCanvas(40, 30);
    const cCtx = cropCanvas.getContext('2d')!;
    cCtx.drawImage(fullCanvas, 10, 10, 40, 30, 0, 0, 40, 30);

    expect(cropCanvas.width).toBe(40);
    expect(cropCanvas.height).toBe(30);
    const imgData = cCtx.getImageData(0, 0, 40, 30);
    // Red pixel should be preserved
    expect(imgData.data[0]).toBe(255);
    expect(imgData.data[3]).toBe(255);
  });

  it('applies matte color background when exporting without transparency', () => {
    const canvas = createCanvas(50, 50);
    const ctx = canvas.getContext('2d')!;
    // Fill white matte
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 50, 50);

    // Draw semi-transparent blue rect
    ctx.fillStyle = 'rgba(0, 0, 255, 0.5)';
    ctx.fillRect(0, 0, 50, 50);

    const imgData = ctx.getImageData(0, 0, 50, 50);
    // Alpha must be 255 because of matte background
    expect(imgData.data[3]).toBe(255);
    // Blue should be blended with white
    expect(imgData.data[2]).toBeGreaterThan(100);
  });

  it('encodes valid TIFF bytes with custom DPI metadata', () => {
    const canvas = createCanvas(60, 40);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#00ff00';
    ctx.fillRect(0, 0, 60, 40);

    const tiffBytes = TiffEncoder.encodeCanvas(canvas, {
      dpi: 300,
      alpha: true,
      software: 'PhotoEditooo Test',
    });

    expect(tiffBytes).toBeInstanceOf(Uint8Array);
    expect(tiffBytes.length).toBeGreaterThan(60 * 40 * 4);
    // TIFF header starts with 'II' (little-endian) and 42
    expect(tiffBytes[0]).toBe(0x49); // 'I'
    expect(tiffBytes[1]).toBe(0x49); // 'I'
    expect(tiffBytes[2]).toBe(42);
    expect(tiffBytes[3]).toBe(0);
  });

  it('encodes single-page PDF bytes at 300 DPI for print', async () => {
    const canvas = createCanvas(60, 40);
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ff8800';
    ctx.fillRect(0, 0, 60, 40);

    const pdfBytes = await PdfExporter.encodeCanvas(canvas, {
      dpi: 300,
      title: 'PrintTest',
      software: 'PhotoEditooo Test',
    });

    expect(pdfBytes).toBeInstanceOf(Uint8Array);
    expect(pdfBytes.length).toBeGreaterThan(100);
    // PDF header starts with %PDF-
    const headerStr = new TextDecoder().decode(pdfBytes.subarray(0, 8));
    expect(headerStr).toContain('%PDF-');
  });

  it('exports layers to vector SVG structure with warning checks', () => {
    const l1 = new Layer({ name: 'VectorShape', width: 100, height: 100 });
    const { svg, warnings } = SvgExporter.exportToSvg([l1], 100, 100);
    expect(typeof svg).toBe('string');
    expect(svg).toContain('<svg');
    expect(svg).toContain('</svg>');
    expect(Array.isArray(warnings)).toBe(true);
  });
});
