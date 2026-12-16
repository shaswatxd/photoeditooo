/**
 * PDF page maths and detection, kept apart from PDF.js so they load and test
 * without the library.
 */
import { getCanvasLimits } from '../../utils/canvasHelper';

/** Resolutions offered when opening a PDF page, in dots per inch. */
export const PDF_DPI_CHOICES = [
  { dpi: 72, label: 'Screen (72 DPI)' },
  { dpi: 150, label: 'Standard (150 DPI)' },
  { dpi: 300, label: 'Print (300 DPI)' },
] as const;

export const DEFAULT_PDF_DPI = 150;

/** PDF sizes are in points: 72 per inch. */
const POINTS_PER_INCH = 72;

/** True when a file starts with the PDF signature, or is named or typed as a PDF. */
export function looksLikePdf(head: Uint8Array, name = '', mime = ''): boolean {
  // The signature may follow a little junk, so the first kilobyte is searched.
  const limit = Math.min(head.length, 1024);
  for (let i = 0; i + 4 < limit; i++) {
    if (head[i] === 0x25 && head[i + 1] === 0x50 && head[i + 2] === 0x44 && head[i + 3] === 0x46 && head[i + 4] === 0x2d) {
      return true;
    }
  }
  if (head.length > 0) return false;
  return /\.pdf$/i.test(name) || mime.toLowerCase() === 'application/pdf';
}

export async function isPdfFile(file: Blob): Promise<boolean> {
  const name = typeof File !== 'undefined' && file instanceof File ? file.name : '';
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  return looksLikePdf(head, name, file.type);
}

export interface PdfRenderSize {
  /** PDF.js viewport scale: pixels per point. */
  scale: number;
  width: number;
  height: number;
  /** True when the page was made smaller than asked to fit the browser's canvas limit. */
  reduced: boolean;
}

/**
 * Pixel size of a page at the given DPI, kept inside the canvas limits without
 * changing its shape.
 */
export function pdfRenderSize(
  widthPt: number,
  heightPt: number,
  dpi: number,
  limits: { maxDimension: number; maxArea: number } = getCanvasLimits()
): PdfRenderSize {
  const w = Math.max(1, widthPt);
  const h = Math.max(1, heightPt);
  let scale = Math.max(0.01, dpi / POINTS_PER_INCH);
  const fit = Math.min(1, limits.maxDimension / (w * scale), limits.maxDimension / (h * scale), Math.sqrt(limits.maxArea / (w * h * scale * scale)));
  const reduced = fit < 1;
  scale *= fit;
  return {
    scale,
    width: Math.max(1, Math.floor(w * scale)),
    height: Math.max(1, Math.floor(h * scale)),
    reduced,
  };
}

/** Layer and document name for a page: "report" or "report, page 3". */
export function pdfPageName(fileName: string, pageNumber: number, pageCount: number): string {
  const base = fileName.replace(/\.pdf$/i, '') || 'PDF';
  return pageCount > 1 ? `${base}, page ${pageNumber}` : base;
}
