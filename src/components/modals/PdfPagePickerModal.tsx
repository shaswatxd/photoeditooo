import React, { useEffect, useState } from 'react';
import { FileText, X } from 'lucide-react';
import type { OpenedPdf, PdfPageInfo } from '../../core/io/pdfImport';
import { DEFAULT_PDF_DPI, PDF_DPI_CHOICES, pdfRenderSize } from '../../core/io/pdfPages';
import { EscapeToCancel } from '../common/EscapeToCancel';

/** Previews are drawn for the first pages only; any page can still be opened by number. */
const MAX_PREVIEWS = 60;
const PREVIEW_SIDE = 180;

interface PdfPagePickerModalProps {
  pdf: OpenedPdf;
  onOpen: (pageNumber: number, dpi: number) => void;
  onCancel: () => void;
}

export const PdfPagePickerModal: React.FC<PdfPagePickerModalProps> = ({ pdf, onOpen, onCancel }) => {
  const [selected, setSelected] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [dpi, setDpi] = useState<number>(DEFAULT_PDF_DPI);
  const [thumbs, setThumbs] = useState<Record<number, string>>({});
  const [info, setInfo] = useState<PdfPageInfo | null>(null);

  // One preview at a time, in page order, so a long PDF does not stall the tab.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const last = Math.min(pdf.pageCount, MAX_PREVIEWS);
      for (let n = 1; n <= last && !cancelled; n++) {
        try {
          const url = await pdf.thumbnail(n, PREVIEW_SIDE);
          if (!cancelled) setThumbs((prev) => ({ ...prev, [n]: url }));
        } catch {
          // A page that fails to preview can still be tried at full size.
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdf]);

  useEffect(() => {
    let cancelled = false;
    pdf
      .pageInfo(selected)
      .then((next) => !cancelled && setInfo(next))
      .catch(() => !cancelled && setInfo(null));
    return () => {
      cancelled = true;
    };
  }, [pdf, selected]);

  const choose = (n: number) => {
    setSelected(n);
    setPageInput(String(n));
  };

  const size = info ? pdfRenderSize(info.widthPt, info.heightPt, dpi) : null;
  const previewCount = Math.min(pdf.pageCount, MAX_PREVIEWS);

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/60 backdrop-blur-2xs p-3 animate-backdrop-enter"
    >
      <EscapeToCancel onEscape={onCancel} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Open a PDF page"
        className="bg-pea-panel border border-pea-border w-[94vw] max-w-3xl max-h-[90dvh] flex flex-col shadow-xl text-pea-text text-xs rounded-xs overflow-hidden"
      >
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center gap-2 min-w-0">
            <FileText size={14} className="text-pea-accent shrink-0" aria-hidden="true" />
            <span className="font-medium text-pea-bright truncate">{pdf.fileName}</span>
            <span className="text-pea-text/60 shrink-0">
              {pdf.pageCount} {pdf.pageCount === 1 ? 'page' : 'pages'}
            </span>
          </div>
          <button onClick={onCancel} aria-label="Close" className="text-pea-text hover:text-pea-bright p-0.5 cursor-pointer">
            <X size={14} />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scrollbar p-3">
          <p className="mb-2.5 text-pea-text/75">Pick the page to open. It opens as an image you can edit.</p>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(110px,1fr))] gap-2.5">
            {Array.from({ length: previewCount }, (_, i) => i + 1).map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => choose(n)}
                onDoubleClick={() => onOpen(n, dpi)}
                aria-pressed={selected === n}
                aria-label={`Page ${n}`}
                className={`flex flex-col items-center gap-1.5 p-1.5 rounded-xs border cursor-pointer transition-colors ${
                  selected === n
                    ? 'border-pea-accent bg-pea-accent/15'
                    : 'border-pea-border/70 bg-pea-darkest/60 hover:border-pea-border hover:bg-pea-hover/60'
                }`}
              >
                <span className="flex items-center justify-center w-full h-[140px] bg-pea-darkest">
                  {thumbs[n] ? (
                    <img src={thumbs[n]} alt="" draggable={false} className="max-w-full max-h-full shadow-sm" />
                  ) : (
                    <span className="w-16 h-20 bg-pea-hover/60 animate-pulse" aria-hidden="true" />
                  )}
                </span>
                <span className={selected === n ? 'text-pea-bright font-medium' : ''}>Page {n}</span>
              </button>
            ))}
          </div>
          {pdf.pageCount > MAX_PREVIEWS && (
            <p className="mt-2.5 text-pea-text/60">
              Previews show the first {MAX_PREVIEWS} pages. Type a page number below to open any other page.
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3.5 py-2.5 bg-pea-darker border-t border-pea-border">
          <label className="flex items-center gap-1.5">
            <span>Page</span>
            <input
              type="number"
              min={1}
              max={pdf.pageCount}
              value={pageInput}
              onChange={(e) => {
                setPageInput(e.target.value);
                const n = Math.round(Number(e.target.value));
                if (n >= 1 && n <= pdf.pageCount) setSelected(n);
              }}
              className="w-16 bg-pea-darkest border border-pea-border px-2 py-1 text-pea-bright font-mono focus:outline-hidden focus:border-pea-accent"
            />
          </label>
          <label className="flex items-center gap-1.5">
            <span>Quality</span>
            <select
              value={dpi}
              onChange={(e) => setDpi(Number(e.target.value))}
              className="bg-pea-darkest border border-pea-border px-2 py-1 text-pea-bright focus:outline-hidden focus:border-pea-accent cursor-pointer"
            >
              {PDF_DPI_CHOICES.map((choice) => (
                <option key={choice.dpi} value={choice.dpi}>
                  {choice.label}
                </option>
              ))}
            </select>
          </label>
          {size && (
            <span className="font-mono text-pea-text/70">
              {size.width} × {size.height} px{size.reduced ? ' (reduced to fit this device)' : ''}
            </span>
          )}
          <div className="flex items-center gap-2 ml-auto">
            <button type="button" onClick={onCancel} className="dlg-btn">
              Cancel
            </button>
            <button type="button" onClick={() => onOpen(selected, dpi)} className="dlg-btn dlg-btn-primary">
              Open page {selected}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
