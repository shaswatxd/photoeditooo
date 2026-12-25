import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { useSettingsStore } from '../../store/useSettingsStore';
import { Compositor } from '../../core/Compositor';
import { createCanvas, sanitizeFilename } from '../../utils/canvasHelper';
import { TiffEncoder } from '../../core/io/TiffEncoder';
import { BmpEncoder } from '../../core/io/BmpEncoder';
import { PdfExporter } from '../../core/io/PdfExporter';
import { SvgExporter } from '../../core/io/SvgExporter';
import { downloadBytes } from '../../core/io/download';
import {
  fitCanvasLimits,
  renderLayerAlone,
  renderSelectionArea,
  selectionExportRect,
  withPngDpi,
} from '../../core/io/exportRender';
import { linkedSide, requestedImageSize } from './imageSizeMath';
import { notify } from '../common/ToastContainer';
import { runWithProgress } from '../../store/useProgressStore';
import { useAuthStore } from '../../store/useAuthStore';
import { requireAccount, savingNeedsAccount } from '../../store/accountGate';
import { saveToCloud } from '../common/saveToCloud';
import { Cloud, X, Lock, Unlock, Download, RefreshCw, Image as ImageIcon } from 'lucide-react';

export type ExportFormatType = 'png' | 'jpeg' | 'webp' | 'avif' | 'bmp' | 'tiff' | 'pdf' | 'svg';
export type ExportScope = 'entire-document' | 'active-layer' | 'selection-area';

const MIME: Record<'png' | 'jpeg' | 'webp' | 'avif', string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
};

/** `source` drawn on a solid matte, for formats or settings without transparency. */
function onMatte(source: HTMLCanvasElement, matte: string): HTMLCanvasElement {
  const out = createCanvas(source.width, source.height);
  const ctx = out.getContext('2d');
  if (!ctx) return source;
  ctx.fillStyle = matte;
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.drawImage(source, 0, 0);
  return out;
}

/** Encodes a canvas with the browser's encoder; fails rather than saving the wrong format. */
function encodeCanvas(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    if (typeof canvas.toBlob !== 'function') {
      reject(new Error('This browser cannot save images'));
      return;
    }
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('The image could not be encoded'));
        // Browsers that can't write a format quietly hand back a PNG instead.
        else if (blob.type && blob.type !== mime) {
          reject(new Error(`This browser can't save ${mime.split('/')[1].toUpperCase()}. Try PNG or JPEG.`));
        } else resolve(blob);
      },
      mime,
      quality
    );
  });
}

export const ExportModal: React.FC = () => {
  const cloud = useAuthStore((state) => state.configured);
  const cloudBusy = useAuthStore((state) => state.syncStatus === 'syncing');
  const {
    modalOpen,
    openModal,
    document: doc,
    layers,
    activeLayerId,
    selectionMask,
  } = useEditorStore();

  const [format, setFormat] = useState<ExportFormatType>('png');
  const [quality, setQuality] = useState<number>(92);
  const [widthText, setWidthText] = useState<string>(String(doc.width));
  const [heightText, setHeightText] = useState<string>(String(doc.height));
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [scalePreset, setScalePreset] = useState<number>(1);
  const [scope, setScope] = useState<ExportScope>('entire-document');
  const [matte, setMatte] = useState<string>('#ffffff');
  const [useMatte, setUseMatte] = useState<boolean>(false);
  const [dpi, setDpi] = useState<number>(300);
  const [filename, setFilename] = useState<string>('');
  const [estimatedSize, setEstimatedSize] = useState<number | null>(null);
  const [avifUnsupported, setAvifUnsupported] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  // SVG is written from the layers themselves, so it always covers the whole document.
  const effectiveScope: ExportScope = format === 'svg' ? 'entire-document' : scope;
  const hasSelection = !!selectionMask?.hasSelection();
  const selectionRect =
    effectiveScope === 'selection-area' && hasSelection && selectionMask
      ? selectionExportRect(selectionMask.getBounds(), doc.width, doc.height)
      : null;
  // The size the scope covers before any scaling: the selection's box, or the document.
  const baseWidth = selectionRect ? selectionRect.width : doc.width;
  const baseHeight = selectionRect ? selectionRect.height : doc.height;
  const base = useMemo(() => ({ width: baseWidth, height: baseHeight }), [baseWidth, baseHeight]);

  const requested = requestedImageSize('px', widthText, heightText, base);
  const { width, height } = fitCanvasLimits(requested.width, requested.height);
  const limited = width !== requested.width || height !== requested.height;
  const flatten = useMatte || format === 'jpeg';

  // Initialize values when modal opens using persisted Export defaults from Settings
  useEffect(() => {
    if (modalOpen !== 'export-as') return;
    const prefs = useSettingsStore.getState();
    setFormat(prefs.defaultExportFormat);
    setQuality(prefs.defaultExportQuality);
    setScope('entire-document');
    setUseMatte(prefs.defaultExportFormat === 'jpeg');
    setMatte('#ffffff');
    setDpi(prefs.defaultExportDpi);
    setFilename(doc.name.replace(/\.[^/.]+$/, '') || 'export');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, doc.name, openModal]);

  // A new scope (or a resized document) starts again at its own 1x size.
  useEffect(() => {
    if (modalOpen !== 'export-as') return;
    setWidthText(String(base.width));
    setHeightText(String(base.height));
    setScalePreset(1);
  }, [modalOpen, base]);

  const handleWidthChange = (value: string) => {
    setWidthText(value);
    setScalePreset(0);
    if (lockAspect) {
      const other = linkedSide('px', value, base, 'width');
      if (other !== null) setHeightText(other);
    }
  };

  const handleHeightChange = (value: string) => {
    setHeightText(value);
    setScalePreset(0);
    if (lockAspect) {
      const other = linkedSide('px', value, base, 'height');
      if (other !== null) setWidthText(other);
    }
  };

  const applyScalePreset = (preset: number) => {
    setScalePreset(preset);
    setWidthText(String(Math.max(1, Math.round(base.width * preset))));
    setHeightText(String(Math.max(1, Math.round(base.height * preset))));
  };

  // The pixels the scope covers, at 1x, still transparent where the image is.
  const renderSourceCanvas = useCallback((): HTMLCanvasElement | null => {
    if (effectiveScope === 'active-layer') {
      const activeLayer = layers.find((l) => l.id === activeLayerId);
      if (activeLayer) return renderLayerAlone(activeLayer, layers, doc.width, doc.height);
    }

    if (effectiveScope === 'selection-area' && selectionMask?.hasSelection()) {
      const area = renderSelectionArea(layers, selectionMask, doc.width, doc.height);
      if (area) return area;
    }

    const canvas = createCanvas(doc.width, doc.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    Compositor.compositeLayers(layers, ctx, doc.width, doc.height);
    return canvas;
  }, [doc.width, doc.height, layers, activeLayerId, effectiveScope, selectionMask]);

  /** The file's pixels: the source scaled to `w`×`h`, on the matte when flattening. */
  const renderOutput = useCallback(
    (source: HTMLCanvasElement, w: number, h: number): HTMLCanvasElement => {
      const target = createCanvas(w, h);
      const ctx = target.getContext('2d');
      if (!ctx) throw new Error('Unable to initialize export context');
      if (flatten) {
        ctx.fillStyle = matte;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(source, 0, 0, source.width, source.height, 0, 0, w, h);
      return target;
    },
    [flatten, matte]
  );

  const saveRaster = async (canvas: HTMLCanvasElement, fmt: 'png' | 'jpeg' | 'webp' | 'avif', q: number, name: string) => {
    const blob = await encodeCanvas(canvas, MIME[fmt], q);
    let bytes: Uint8Array = new Uint8Array(await blob.arrayBuffer());
    if (fmt === 'png') bytes = withPngDpi(bytes, dpi);
    downloadBytes(bytes, name, MIME[fmt]);
  };

  // Update preview canvas and calculate size estimate
  useEffect(() => {
    if (modalOpen !== 'export-as') return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const rendered = renderSourceCanvas();
    if (!rendered) return;
    const source = flatten ? onMatte(rendered, matte) : rendered;

    // Draw preview scaled into canvas preview viewport
    const maxPreviewW = canvas.parentElement?.clientWidth || 400;
    const maxPreviewH = canvas.parentElement?.clientHeight || 400;
    const previewScale = Math.min(1, Math.min(maxPreviewW / source.width, maxPreviewH / source.height));
    const targetDisplayW = Math.max(1, Math.round(source.width * previewScale));
    const targetDisplayH = Math.max(1, Math.round(source.height * previewScale));

    canvas.width = targetDisplayW;
    canvas.height = targetDisplayH;
    ctx.clearRect(0, 0, targetDisplayW, targetDisplayH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, source.width, source.height, 0, 0, targetDisplayW, targetDisplayH);

    // Calculate approximate file size
    const timer = setTimeout(async () => {
      try {
        setAvifUnsupported(false);
        if (format === 'svg') {
          const { svg } = SvgExporter.exportToSvg(layers, doc.width, doc.height, { width, height });
          setEstimatedSize(new TextEncoder().encode(svg).length);
        } else if (format === 'bmp') {
          const bytesPerPix = useMatte ? 3 : 4;
          const rowStride = (width * bytesPerPix + 3) & ~3;
          setEstimatedSize(54 + rowStride * height);
        } else if (format === 'tiff') {
          // Uncompressed RGBA / RGB estimate
          const bytesPerPix = useMatte ? 3 : 4;
          setEstimatedSize(width * height * bytesPerPix + 512);
        } else if (format === 'pdf') {
          const approx = Math.round((width * height * 3 * (quality / 100) * 0.15) + 2048);
          setEstimatedSize(approx);
        } else if (typeof source.toBlob === 'function') {
          source.toBlob(
            (b) => {
              if (!b) return;
              if (format === 'avif' && b.type && b.type !== MIME.avif) {
                setAvifUnsupported(true);
                setEstimatedSize(null);
                return;
              }
              // Scale estimated size based on width/height scale factor vs the 1x source
              const scaleArea = (width * height) / Math.max(1, source.width * source.height);
              setEstimatedSize(Math.round(b.size * Math.sqrt(scaleArea)));
            },
            MIME[format],
            quality / 100
          );
        } else {
          // Rough heuristic fallback
          const bpp = format === 'png' ? 1.5 : (quality / 100) * 0.4;
          setEstimatedSize(Math.round(width * height * bpp));
        }
      } catch {
        setEstimatedSize(null);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [modalOpen, renderSourceCanvas, format, quality, width, height, layers, useMatte, flatten, matte, doc.width, doc.height]);

  const handleExport = async () => {
    if (isExporting) return;
    if (savingNeedsAccount(format, Math.max(Number(widthText) / base.width, Number(heightText) / base.height)) && !(await requireAccount('save', { kind: 'dialog', name: 'export-as' }))) return;
    setIsExporting(true);

    try {
      const safeBase = sanitizeFilename(filename, 'export');
      await runWithProgress(
        {
          label: `Exporting ${format.toUpperCase()}`,
          detail: 'Compositing layers…',
          percent: 20,
          completeDetail: `Saved ${safeBase}.${format === 'jpeg' ? 'jpg' : format}`,
        },
        async ({ report, reportAndYield }) => {
          if (format === 'svg') {
            await reportAndYield(60, 'Writing SVG…');
            SvgExporter.download(layers, doc.width, doc.height, safeBase, { width, height });
            report(96, 'Starting download…');
            return;
          }

          const source = renderSourceCanvas();
          if (!source) throw new Error('Unable to render export canvas');

          await reportAndYield(48, `Scaling to ${width}×${height} px…`);
          const targetCanvas = renderOutput(source, width, height);

          const q = Math.max(0.01, Math.min(1.0, quality / 100));
          await reportAndYield(74, `Encoding ${format.toUpperCase()}…`);

          if (format === 'bmp') {
            const bytes = BmpEncoder.encodeCanvas(targetCanvas, {
              dpi,
              alpha: !useMatte,
            });
            downloadBytes(bytes, `${safeBase}.bmp`, 'image/bmp');
          } else if (format === 'tiff') {
            const bytes = TiffEncoder.encodeCanvas(targetCanvas, {
              dpi,
              alpha: !useMatte,
              software: 'PhotoEditooo',
            });
            downloadBytes(bytes, `${safeBase}.tiff`, 'image/tiff');
          } else if (format === 'pdf') {
            const bytes = await PdfExporter.encodeCanvas(targetCanvas, {
              dpi,
              title: safeBase,
              software: 'PhotoEditooo',
              jpegQuality: q,
            });
            downloadBytes(bytes, `${safeBase}.pdf`, 'application/pdf');
          } else {
            const ext = format === 'jpeg' ? 'jpg' : format;
            await saveRaster(targetCanvas, format, q, `${safeBase}.${ext}`);
          }
          report(96, 'Starting download…');
        }
      );

      notify(`Successfully exported ${safeBase}.${format === 'jpeg' ? 'jpg' : format}`, 'success');
      openModal(null);
    } catch (err: unknown) {
      notify(`Export failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  const handleBatchRetinaExport = async () => {
    if (isExporting || (format !== 'png' && format !== 'jpeg' && format !== 'webp' && format !== 'avif')) return;
    const rasterFormat = format;
    if (!(await requireAccount('save', { kind: 'dialog', name: 'export-as' }))) return;
    setIsExporting(true);
    try {
      const safeBase = sanitizeFilename(filename, 'export');
      await runWithProgress(
        {
          label: 'Exporting 1x and 2x',
          detail: 'Compositing source canvas…',
          percent: 15,
          completeDetail: 'Retina pack exported',
        },
        async ({ report, reportAndYield }) => {
          const source = renderSourceCanvas();
          if (!source) throw new Error('Unable to render export canvas');
          const q = Math.max(0.01, Math.min(1.0, quality / 100));
          const ext = rasterFormat === 'jpeg' ? 'jpg' : rasterFormat;

          for (const scale of [1, 2]) {
            const { width: w, height: h } = fitCanvasLimits(base.width * scale, base.height * scale);
            await reportAndYield(
              scale === 1 ? 38 : 75,
              `Encoding @${scale}x (${w}×${h} px)…`
            );
            const targetCanvas = renderOutput(source, w, h);
            await saveRaster(targetCanvas, rasterFormat, q, `${safeBase}@${scale}x.${ext}`);
          }
          report(98, 'Downloads triggered…');
        }
      );
      notify(`Exported ${safeBase}@1x and @2x pack`, 'success');
      openModal(null);
    } catch (err: unknown) {
      notify(`Batch export failed: ${err instanceof Error ? err.message : 'Unknown error'}`, 'error');
    } finally {
      setIsExporting(false);
    }
  };

  if (modalOpen !== 'export-as') return null;

  const formatFileSize = (bytes: number | null): string => {
    if (!bytes || bytes <= 0) return 'Calculating...';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) openModal(null);
      }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 select-none animate-backdrop-enter"
    >
      <div role="dialog" aria-modal="true" aria-label="Export" className="bg-pea-panel border border-pea-border w-[96vw] max-w-[900px] h-[85vh] max-h-[720px] shadow-2xl flex flex-col rounded-sm overflow-hidden text-xs text-pea-text">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2">
            <ImageIcon size={15} className="text-pea-accent" />
            <span className="font-semibold text-pea-bright text-xs">Export as</span>
          </div>
          <button
            type="button"
            aria-label="Close export dialog"
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-1 rounded hover:bg-pea-panel cursor-pointer transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        {/* Modal Body: Stacked on mobile, side-by-side on md+ */}
        <div className="flex-1 flex flex-col md:flex-row overflow-y-auto md:overflow-hidden">
          {/* Left Preview Viewport */}
          <div className="min-h-[200px] md:min-h-0 flex-1 bg-pea-darkest relative flex flex-col items-center justify-center p-4 border-b md:border-b-0 md:border-r border-pea-border overflow-hidden">
            <div className="w-full h-full flex items-center justify-center overflow-hidden checkerboard-bg rounded border border-pea-border/50">
              <canvas
                ref={previewCanvasRef}
                className="max-w-full max-h-full object-contain shadow-lg"
              />
            </div>
            {/* Preview metadata footer */}
            <div className="w-full mt-2.5 flex items-center justify-between text-ui-xs text-pea-text/80 px-1 font-mono">
              <span className="uppercase text-pea-accent font-semibold">{format}</span>
              <span>{width} × {height} px</span>
              <span className="text-pea-bright font-medium">{formatFileSize(estimatedSize)}</span>
            </div>
          </div>

          {/* Right Configuration Inspector */}
          <div className="w-full md:w-[340px] flex flex-col bg-pea-panel md:overflow-y-auto p-4 space-y-4">
            {/* Format Selection */}
            <div>
              <label className="text-ui-xs font-semibold text-pea-bright block mb-1.5">
                Format
              </label>
              <div className="grid grid-cols-4 gap-1 bg-pea-darker p-1 rounded-lg border border-pea-border">
                {(['png', 'jpeg', 'webp', 'avif', 'bmp', 'tiff', 'pdf', 'svg'] as ExportFormatType[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      setFormat(fmt);
                      if (fmt === 'jpeg') setUseMatte(true);
                    }}
                    className={`uppercase py-1.5 rounded-md text-ui-xs font-semibold cursor-pointer transition-colors ${
                      format === fmt
                        ? 'bg-pea-accent text-pea-onAccent'
                        : 'text-pea-text hover:text-pea-bright'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
              {format === 'avif' && avifUnsupported && (
                <p className="mt-1.5 text-ui-xs text-amber-400" role="status">
                  This browser cannot encode AVIF files. Try WebP, PNG, or JPEG.
                </p>
              )}
            </div>

            {/* Quality Slider (for lossy formats) */}
            {['jpeg', 'webp', 'avif', 'pdf'].includes(format) && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-ui-xs font-medium text-pea-bright">Quality</label>
                  <span className="font-mono text-pea-accent font-semibold">{quality}%</span>
                </div>
                <input aria-label="Quality"
                  type="range"
                  min="5"
                  max="100"
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full accent-pea-accent cursor-pointer"
                />
              </div>
            )}

            {/* Dimensions & Scale */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-ui-xs font-semibold text-pea-bright">
                  Image size
                </label>
                <div className="flex space-x-1">
                  {[0.5, 1, 2, 3].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyScalePreset(preset)}
                      className={`px-1.5 py-0.5 rounded text-ui-xs font-mono cursor-pointer transition-colors ${
                        scalePreset === preset
                          ? 'bg-pea-accent text-pea-onAccent font-semibold'
                          : 'bg-pea-darker border border-pea-border text-pea-text hover:text-pea-bright'
                      }`}
                    >
                      {preset}x
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 items-center">
                <div>
                  <span className="text-ui-xs text-pea-text/75 block mb-0.5">Width</span>
                  <div className="flex items-center bg-pea-darker border border-pea-border rounded px-2 py-1">
                    <input
                      type="number"
                      min="1"
                      max="16384"
                      value={widthText}
                      aria-label="Export width"
                      onChange={(e) => handleWidthChange(e.target.value)}
                      className="w-full bg-transparent text-pea-bright text-xs font-mono outline-hidden"
                    />
                    <span className="text-ui-xs text-pea-text/50 font-mono ml-1">px</span>
                  </div>
                </div>

                <div>
                  <span className="text-ui-xs text-pea-text/75 block mb-0.5">Height</span>
                  <div className="flex items-center bg-pea-darker border border-pea-border rounded px-2 py-1">
                    <input
                      type="number"
                      min="1"
                      max="16384"
                      value={heightText}
                      aria-label="Export height"
                      onChange={(e) => handleHeightChange(e.target.value)}
                      className="w-full bg-transparent text-pea-bright text-xs font-mono outline-hidden"
                    />
                    <span className="text-ui-xs text-pea-text/50 font-mono ml-1">px</span>
                  </div>
                </div>
              </div>

              {limited && (
                <p className="text-ui-xs text-amber-400" role="status">
                  Saving at {width} × {height} px, the largest this browser can make in one image.
                </p>
              )}

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  aria-pressed={lockAspect}
                  onClick={() => setLockAspect(!lockAspect)}
                  className="flex items-center space-x-1.5 text-ui-xs text-pea-text hover:text-pea-bright cursor-pointer"
                >
                  {lockAspect ? (
                    <Lock size={12} className="text-pea-accent" />
                  ) : (
                    <Unlock size={12} className="text-pea-text/50" />
                  )}
                  <span>Constrain proportions</span>
                </button>
                <button
                  type="button"
                  onClick={() => applyScalePreset(1)}
                  className="flex items-center space-x-1 text-ui-xs text-pea-text/70 hover:text-pea-bright cursor-pointer"
                >
                  <RefreshCw size={10} />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Scope Selection */}
            <div>
              <label className="text-ui-xs font-semibold text-pea-bright block mb-1.5">
                Export scope
              </label>
              <select
                value={effectiveScope}
                disabled={format === 'svg'}
                aria-label="Export scope"
                onChange={(e) => setScope(e.target.value as ExportScope)}
                className="w-full bg-pea-darker border border-pea-border rounded px-2.5 py-1.5 text-pea-bright text-xs outline-hidden cursor-pointer disabled:opacity-60 disabled:cursor-default"
              >
                <option value="entire-document">Entire document</option>
                <option value="active-layer">Active layer only</option>
                <option value="selection-area" disabled={!hasSelection}>
                  {hasSelection ? 'Selection area' : 'Selection area (nothing selected)'}
                </option>
              </select>
              {format === 'svg' && (
                <p className="mt-1 text-ui-xs text-pea-text/70">SVG always saves the whole document.</p>
              )}
            </div>

            {/* Matte / Background Color */}
            {format !== 'svg' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-ui-xs font-medium text-pea-bright">Matte background</label>
                {format !== 'jpeg' && (
                  <input aria-label="Use a matte background"
                    type="checkbox"
                    checked={useMatte}
                    onChange={(e) => setUseMatte(e.target.checked)}
                    className="accent-pea-accent cursor-pointer"
                  />
                )}
              </div>
              {(useMatte || format === 'jpeg') && (
                <div className="flex items-center space-x-2 bg-pea-darker p-1.5 rounded border border-pea-border">
                  <input aria-label="Matte color"
                    type="color"
                    value={matte}
                    onChange={(e) => setMatte(e.target.value)}
                    className="w-6 h-6 border-0 p-0 rounded cursor-pointer bg-transparent"
                  />
                  <input aria-label="Matte color code"
                    type="text"
                    value={matte}
                    onChange={(e) => setMatte(e.target.value)}
                    className="flex-1 bg-transparent text-pea-bright font-mono text-xs outline-hidden"
                  />
                  <div className="flex space-x-1">
                    <button
                      type="button"
                      onClick={() => setMatte('#ffffff')}
                      className="px-1.5 py-0.5 rounded text-ui-xs bg-white text-black font-semibold cursor-pointer"
                    >
                      White
                    </button>
                    <button
                      type="button"
                      onClick={() => setMatte('#000000')}
                      className="px-1.5 py-0.5 rounded text-ui-xs bg-black text-white border border-pea-border cursor-pointer"
                    >
                      Black
                    </button>
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Resolution DPI (Print) */}
            {['tiff', 'pdf', 'png', 'bmp'].includes(format) && (
              <div>
                <label className="text-ui-xs font-medium text-pea-bright block mb-1">
                  Resolution (DPI)
                </label>
                <div className="grid grid-cols-3 gap-1 bg-pea-darker p-1 rounded border border-pea-border">
                  {[72, 150, 300].map((d) => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setDpi(d)}
                      className={`py-1 rounded text-ui-xs font-mono cursor-pointer transition-colors ${
                        dpi === d
                          ? 'bg-pea-accent text-pea-onAccent font-semibold'
                          : 'text-pea-text hover:text-pea-bright'
                      }`}
                    >
                      {d} DPI
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Filename Input */}
            <div>
              <span className="text-ui-xs text-pea-text/75 block mb-0.5">Filename</span>
              <div className="flex items-center bg-pea-darker border border-pea-border rounded px-2 py-1">
                <input aria-label="Filename"
                  type="text"
                  value={filename}
                  onChange={(e) => setFilename(e.target.value)}
                  className="w-full bg-transparent text-pea-bright text-xs outline-hidden"
                />
                <span className="text-ui-xs text-pea-accent font-mono ml-1 font-semibold">
                  .{format === 'jpeg' ? 'jpg' : format}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 py-3 bg-pea-darker border-t border-pea-border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center space-x-2 text-ui-xs whitespace-nowrap">
            <span className="text-pea-text/60">Estimated:</span>
            <span className="font-mono text-pea-bright font-semibold">
              {formatFileSize(estimatedSize)}
            </span>
          </div>

          <div className="flex items-center justify-end gap-2 flex-wrap sm:flex-nowrap">
            {cloud && (
              <button
                type="button"
                onClick={() => void saveToCloud()}
                disabled={isExporting || cloudBusy}
                title="Save the project with its layers to your account"
                className="dlg-btn whitespace-nowrap"
              >
                <Cloud size={14} className="shrink-0" aria-hidden="true" />
                {cloudBusy ? 'Saving…' : 'Save to cloud'}
              </button>
            )}
            <button
              type="button"
              onClick={() => openModal(null)}
              className="dlg-btn whitespace-nowrap"
            >
              Cancel
            </button>
            {['png', 'jpeg', 'webp', 'avif'].includes(format) && (
              <button
                type="button"
                onClick={handleBatchRetinaExport}
                disabled={isExporting || (format === 'avif' && avifUnsupported)}
                title="Batch export both @1x and @2x Retina versions"
                className="flex items-center space-x-1 px-2.5 sm:px-3 py-1.5 rounded bg-pea-panel hover:bg-pea-hover border border-pea-accent/50 text-pea-bright text-xs cursor-pointer transition-colors disabled:opacity-50 whitespace-nowrap"
              >
                <Download size={12} className="text-pea-accent shrink-0" />
                <span>Export 1x &amp; 2x</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting || (format === 'avif' && avifUnsupported)}
              className="dlg-btn dlg-btn-primary whitespace-nowrap max-sm:w-full"
            >
              <Download size={13} className="shrink-0" />
              <span>{isExporting ? 'Exporting…' : 'Export'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
