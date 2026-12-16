/**
 * Opens PDF pages with PDF.js. This module and the library load only when a
 * PDF is opened, so they add nothing to the editor's first load.
 */
import type { PDFDocumentProxy } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { Layer } from '../Layer';
import { MAX_FILE_SIZE_BYTES } from '../../utils/canvasHelper';
import { pdfPageName, pdfRenderSize } from './pdfPages';

export interface PdfPageInfo {
  /** 1-based, as PDF readers number pages. */
  number: number;
  widthPt: number;
  heightPt: number;
}

export interface OpenedPdf {
  fileName: string;
  pageCount: number;
  /** Size of a page in points, with its rotation applied. */
  pageInfo: (pageNumber: number) => Promise<PdfPageInfo>;
  /** A small preview of a page as a data URL. */
  thumbnail: (pageNumber: number, maxSide: number) => Promise<string>;
  /** Renders a page at the given DPI into a new layer. */
  renderPage: (pageNumber: number, dpi: number) => Promise<{ layer: Layer; reduced: boolean }>;
  close: () => Promise<void>;
}

/** Files PDF.js fetches only for some PDFs: CJK text, the 14 standard fonts, colour profiles, JPEG 2000. */
function assetUrl(folder: string): string {
  const base = typeof document !== 'undefined' ? document.baseURI : 'http://localhost/';
  return new URL(`pdfjs/${folder}/`, base).href;
}

export async function openPdf(file: File | Blob): Promise<OpenedPdf> {
  if (file.size > MAX_FILE_SIZE_BYTES) {
    throw new Error(`File size (${(file.size / (1024 * 1024)).toFixed(1)} MB) exceeds maximum supported limit of 50 MB`);
  }
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

  const fileName = typeof File !== 'undefined' && file instanceof File ? file.name : 'Document.pdf';
  let doc: PDFDocumentProxy;
  try {
    doc = await pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      cMapUrl: assetUrl('cmaps'),
      cMapPacked: true,
      standardFontDataUrl: assetUrl('standard_fonts'),
      iccUrl: assetUrl('iccs'),
      wasmUrl: assetUrl('wasm'),
      // Forms are shown as they look on paper; nothing in the PDF is run.
      enableXfa: false,
    }).promise;
  } catch (error) {
    const name = error instanceof Error ? error.name : '';
    if (name === 'PasswordException') throw new Error('This PDF is protected with a password.', { cause: error });
    throw new Error('This PDF could not be read. It may be damaged.', { cause: error });
  }

  const drawPage = async (pageNumber: number, scale: number, width: number, height: number) => {
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser could not draw the PDF page.');
    // Paper is white; PDFs leave it unpainted.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    await page.render({ canvas: null, canvasContext: ctx, viewport }).promise;
    page.cleanup();
    return canvas;
  };

  const pageInfo = async (pageNumber: number): Promise<PdfPageInfo> => {
    const page = await doc.getPage(pageNumber);
    const viewport = page.getViewport({ scale: 1 });
    return { number: pageNumber, widthPt: viewport.width, heightPt: viewport.height };
  };

  return {
    fileName,
    pageCount: doc.numPages,
    pageInfo,
    thumbnail: async (pageNumber, maxSide) => {
      const info = await pageInfo(pageNumber);
      const scale = maxSide / Math.max(info.widthPt, info.heightPt);
      const width = Math.max(1, Math.round(info.widthPt * scale));
      const height = Math.max(1, Math.round(info.heightPt * scale));
      const canvas = await drawPage(pageNumber, scale, width, height);
      const url = canvas.toDataURL('image/jpeg', 0.8);
      canvas.width = 0;
      canvas.height = 0;
      return url;
    },
    renderPage: async (pageNumber, dpi) => {
      const info = await pageInfo(pageNumber);
      const size = pdfRenderSize(info.widthPt, info.heightPt, dpi);
      const canvas = await drawPage(pageNumber, size.scale, size.width, size.height);
      try {
        const layer = new Layer({ name: pdfPageName(fileName, pageNumber, doc.numPages), width: size.width, height: size.height });
        layer.ctx.drawImage(canvas, 0, 0);
        return { layer, reduced: size.reduced };
      } finally {
        canvas.width = 0;
        canvas.height = 0;
      }
    },
    close: () => doc.loadingTask.destroy(),
  };
}
