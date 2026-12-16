import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { IMAGE_FILE_ACCEPT } from '../../src/core/io/imageFormats';
import { DEFAULT_PDF_DPI, PDF_DPI_CHOICES, isPdfFile, looksLikePdf, pdfPageName, pdfRenderSize } from '../../src/core/io/pdfPages';

const bytes = (text: string) => new TextEncoder().encode(text);

describe('PDF detection', () => {
  it('recognises the PDF signature, even after a few junk bytes', () => {
    expect(looksLikePdf(bytes('%PDF-1.7\n'))).toBe(true);
    expect(looksLikePdf(bytes('\r\n  %PDF-1.4'))).toBe(true);
  });

  it('trusts the bytes over a .pdf name', () => {
    expect(looksLikePdf(bytes('\x89PNG\r\n'), 'photo.pdf', 'application/pdf')).toBe(false);
  });

  it('falls back to the name or type only for an empty read', () => {
    expect(looksLikePdf(new Uint8Array(), 'scan.PDF')).toBe(true);
    expect(looksLikePdf(new Uint8Array(), 'x', 'application/pdf')).toBe(true);
    expect(looksLikePdf(new Uint8Array(), 'x.png', 'image/png')).toBe(false);
  });

  it('reads a file blob', async () => {
    expect(await isPdfFile(new Blob([bytes('%PDF-1.3\n%…')]))).toBe(true);
    expect(await isPdfFile(new Blob([bytes('GIF89a')]))).toBe(false);
  });

  it('is offered in the open dialog and the installed app', () => {
    expect(IMAGE_FILE_ACCEPT).toContain('.pdf');
    const manifest = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'public/manifest.webmanifest'), 'utf8'));
    expect(manifest.file_handlers[0].accept['application/pdf']).toEqual(['.pdf']);
  });
});

describe('PDF page size', () => {
  const roomy = { maxDimension: 16384, maxArea: 268_435_456 };

  it('turns points into pixels at the chosen DPI', () => {
    // A4 is 595 × 842 points.
    const a4 = pdfRenderSize(595, 842, 300, roomy);
    expect(a4.width).toBe(2479);
    expect(a4.height).toBe(3508);
    expect(a4.reduced).toBe(false);
    const screen = pdfRenderSize(595, 842, 72, roomy);
    expect(screen).toMatchObject({ width: 595, height: 842, scale: 1 });
  });

  it('shrinks a huge page to the canvas limit without changing its shape', () => {
    const poster = pdfRenderSize(2384, 3370, 300, { maxDimension: 4096, maxArea: 16_777_216 });
    expect(poster.reduced).toBe(true);
    expect(poster.height).toBeLessThanOrEqual(4096);
    expect(poster.width * poster.height).toBeLessThanOrEqual(16_777_216);
    expect(poster.width / poster.height).toBeCloseTo(2384 / 3370, 2);
  });

  it('keeps the area limit too', () => {
    const wide = pdfRenderSize(10000, 10000, 72, { maxDimension: 16384, maxArea: 16_777_216 });
    expect(wide.width * wide.height).toBeLessThanOrEqual(16_777_216);
    expect(wide.reduced).toBe(true);
  });

  it('offers 150 DPI by default', () => {
    expect(PDF_DPI_CHOICES.some((c) => c.dpi === DEFAULT_PDF_DPI)).toBe(true);
  });

  it('names a page after the file', () => {
    expect(pdfPageName('Report.pdf', 3, 12)).toBe('Report, page 3');
    expect(pdfPageName('Flyer.PDF', 1, 1)).toBe('Flyer');
  });
});
