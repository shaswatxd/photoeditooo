import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Compositor } from '../../core/Compositor';
import { createCanvas, sanitizeFilename } from '../../utils/canvasHelper';
import { TiffEncoder } from '../../core/io/TiffEncoder';
import { PdfExporter } from '../../core/io/PdfExporter';
import { SvgExporter } from '../../core/io/SvgExporter';
import { downloadBytes } from '../../core/io/download';
import { notify } from '../common/ToastContainer';
import { runWithProgress } from '../../store/useProgressStore';
import { X, Lock, Unlock, Download, RefreshCw, Image as ImageIcon } from 'lucide-react';

export type ExportFormatType = 'png' | 'jpeg' | 'webp' | 'tiff' | 'pdf' | 'svg';
export type ExportScope = 'entire-document' | 'active-layer' | 'selection-area';

export const ExportModal: React.FC = () => {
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
  const [width, setWidth] = useState<number>(doc.width);
  const [height, setHeight] = useState<number>(doc.height);
  const [lockAspect, setLockAspect] = useState<boolean>(true);
  const [scalePreset, setScalePreset] = useState<number>(1);
  const [scope, setScope] = useState<ExportScope>('entire-document');
  const [matte, setMatte] = useState<string>('#ffffff');
  const [useMatte, setUseMatte] = useState<boolean>(false);
  const [dpi, setDpi] = useState<number>(300);
  const [filename, setFilename] = useState<string>('');
  const [estimatedSize, setEstimatedSize] = useState<number | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const baseAspect = doc.width / Math.max(1, doc.height);

  // Initialize values when modal opens
  useEffect(() => {
    if (modalOpen !== 'export-as') return;
    setWidth(doc.width);
    setHeight(doc.height);
    setScalePreset(1);
    setFormat('png');
    setQuality(92);
    setScope('entire-document');
    setUseMatte(false);
    setMatte('#ffffff');
    setDpi(300);
    setFilename(doc.name.replace(/\.[^/.]+$/, '') || 'export');

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') openModal(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, doc.width, doc.height, doc.name, openModal]);

  const handleWidthChange = (val: number) => {
    const w = Math.max(1, Math.min(16384, Math.round(val)));
    setWidth(w);
    setScalePreset(0);
    if (lockAspect) {
      setHeight(Math.max(1, Math.round(w / baseAspect)));
    }
  };

  const handleHeightChange = (val: number) => {
    const h = Math.max(1, Math.min(16384, Math.round(val)));
    setHeight(h);
    setScalePreset(0);
    if (lockAspect) {
      setWidth(Math.max(1, Math.round(h * baseAspect)));
    }
  };

  const applyScalePreset = (preset: number) => {
    setScalePreset(preset);
    setWidth(Math.max(1, Math.round(doc.width * preset)));
    setHeight(Math.max(1, Math.round(doc.height * preset)));
  };

  // Render the source canvas according to scope and matte
  const renderSourceCanvas = useCallback((): HTMLCanvasElement | null => {
    const activeLayer = layers.find((l) => l.id === activeLayerId);

    if (scope === 'active-layer' && activeLayer) {
      const srcCanvas = createCanvas(doc.width, doc.height);
      const sCtx = srcCanvas.getContext('2d');
      if (!sCtx) return null;
      if (useMatte || format === 'jpeg') {
        sCtx.fillStyle = matte;
        sCtx.fillRect(0, 0, doc.width, doc.height);
      }
      sCtx.globalAlpha = activeLayer.opacity;
      sCtx.globalCompositeOperation = activeLayer.blendMode;
      sCtx.drawImage(activeLayer.canvas, activeLayer.x, activeLayer.y);
      return srcCanvas;
    }

    if (scope === 'selection-area' && selectionMask && selectionMask.hasSelection()) {
      const bounds = selectionMask.getBounds();
      if (bounds && bounds.width > 0 && bounds.height > 0) {
        const fullCanvas = createCanvas(doc.width, doc.height);
        const fCtx = fullCanvas.getContext('2d');
        if (!fCtx) return null;
        Compositor.compositeLayers(layers, fCtx, doc.width, doc.height);

        const cropCanvas = createCanvas(bounds.width, bounds.height);
        const cCtx = cropCanvas.getContext('2d');
        if (!cCtx) return null;
        if (useMatte || format === 'jpeg') {
          cCtx.fillStyle = matte;
          cCtx.fillRect(0, 0, bounds.width, bounds.height);
        }
        cCtx.drawImage(
          fullCanvas,
          bounds.x,
          bounds.y,
          bounds.width,
          bounds.height,
          0,
          0,
          bounds.width,
          bounds.height
        );
        return cropCanvas;
      }
    }

    // Default: entire document
    const canvas = createCanvas(doc.width, doc.height);
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    if (useMatte || format === 'jpeg') {
      ctx.fillStyle = matte;
      ctx.fillRect(0, 0, doc.width, doc.height);
    }
    Compositor.compositeLayers(layers, ctx, doc.width, doc.height);
    return canvas;
  }, [doc.width, doc.height, layers, activeLayerId, scope, selectionMask, useMatte, matte, format]);

  // Update preview canvas and calculate size estimate
  useEffect(() => {
    if (modalOpen !== 'export-as') return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const source = renderSourceCanvas();
    if (!source) return;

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
        if (format === 'svg') {
          const { svg } = SvgExporter.exportToSvg(layers, width, height);
          setEstimatedSize(new TextEncoder().encode(svg).length);
        } else if (format === 'tiff') {
          // Uncompressed RGBA / RGB estimate
          const bytesPerPix = useMatte ? 3 : 4;
          setEstimatedSize(width * height * bytesPerPix + 512);
        } else if (format === 'pdf') {
          const approx = Math.round((width * height * 3 * (quality / 100) * 0.15) + 2048);
          setEstimatedSize(approx);
        } else {
          // PNG, JPEG, WEBP via toBlob or dataURL
          const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
          if (typeof source.toBlob === 'function') {
            source.toBlob(
              (b) => {
                if (b) {
                  // Scale estimated size based on width/height scale factor vs doc size
                  const scaleArea = (width * height) / Math.max(1, source.width * source.height);
                  setEstimatedSize(Math.round(b.size * Math.sqrt(scaleArea)));
                }
              },
              mime,
              quality / 100
            );
          } else {
            // Rough heuristic fallback
            const bpp = format === 'png' ? 1.5 : (quality / 100) * 0.4;
            setEstimatedSize(Math.round(width * height * bpp));
          }
        }
      } catch {
        setEstimatedSize(null);
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [modalOpen, renderSourceCanvas, format, quality, width, height, layers, useMatte]);

  const handleExport = async () => {
    if (isExporting) return;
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
          const source = renderSourceCanvas();
          if (!source) throw new Error('Unable to render export canvas');

          await reportAndYield(48, `Scaling to ${width}×${height} px…`);
          // Create target output canvas scaled to requested width and height
          const targetCanvas = createCanvas(width, height);
          const tCtx = targetCanvas.getContext('2d');
          if (!tCtx) throw new Error('Unable to initialize export context');

          if (useMatte || format === 'jpeg') {
            tCtx.fillStyle = matte;
            tCtx.fillRect(0, 0, width, height);
          }
          tCtx.imageSmoothingEnabled = true;
          tCtx.imageSmoothingQuality = 'high';
          tCtx.drawImage(source, 0, 0, source.width, source.height, 0, 0, width, height);

          const q = Math.max(0.01, Math.min(1.0, quality / 100));
          await reportAndYield(74, `Encoding ${format.toUpperCase()}…`);

          if (format === 'tiff') {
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
          } else if (format === 'svg') {
            SvgExporter.download(layers, width, height, safeBase);
          } else {
            const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
            const ext = format === 'jpeg' ? 'jpg' : format;

            if (typeof targetCanvas.toBlob === 'function') {
              await new Promise<void>((resolve) => {
                targetCanvas.toBlob((blob) => {
                  if (blob) {
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.download = `${safeBase}.${ext}`;
                    a.href = url;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }
                  resolve();
                }, mime, q);
              });
            } else if (typeof targetCanvas.toDataURL === 'function') {
              const dataUrl = targetCanvas.toDataURL(mime, q);
              const a = document.createElement('a');
              a.download = `${safeBase}.${ext}`;
              a.href = dataUrl;
              document.body.appendChild(a);
              a.click();
              document.body.removeChild(a);
            }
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
    if (isExporting) return;
    setIsExporting(true);
    try {
      const safeBase = sanitizeFilename(filename, 'export');
      await runWithProgress(
        {
          label: 'Exporting 1x + 2x Retina Pack',
          detail: 'Compositing source canvas…',
          percent: 15,
          completeDetail: 'Retina pack exported',
        },
        async ({ report, reportAndYield }) => {
          const source = renderSourceCanvas();
          if (!source) throw new Error('Unable to render export canvas');
          const q = Math.max(0.01, Math.min(1.0, quality / 100));
          const mime = format === 'jpeg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
          const ext = format === 'jpeg' ? 'jpg' : format === 'webp' ? 'webp' : 'png';

          for (const scale of [1, 2]) {
            const w = Math.max(1, Math.round(doc.width * scale));
            const h = Math.max(1, Math.round(doc.height * scale));
            await reportAndYield(
              scale === 1 ? 38 : 75,
              `Encoding @${scale}x (${w}×${h} px)…`
            );
            const targetCanvas = createCanvas(w, h);
            const tCtx = targetCanvas.getContext('2d');
            if (!tCtx) continue;
            if (useMatte || format === 'jpeg') {
              tCtx.fillStyle = matte;
              tCtx.fillRect(0, 0, w, h);
            }
            tCtx.imageSmoothingEnabled = true;
            tCtx.imageSmoothingQuality = 'high';
            tCtx.drawImage(source, 0, 0, source.width, source.height, 0, 0, w, h);

            const suffix = scale === 1 ? '@1x' : '@2x';
            if (typeof targetCanvas.toBlob === 'function') {
              await new Promise<void>((resolve) => {
                targetCanvas.toBlob((blob) => {
                  if (blob) {
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.download = `${safeBase}${suffix}.${ext}`;
                    a.href = url;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  }
                  resolve();
                }, mime, q);
              });
            }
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
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 backdrop-blur-xs p-3 select-none"
    >
      <div className="bg-pea-panel border border-pea-border w-[96vw] max-w-[900px] h-[85vh] max-h-[720px] shadow-2xl flex flex-col rounded-sm overflow-hidden text-xs text-pea-text">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-2.5 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2">
            <ImageIcon size={15} className="text-pea-accent" />
            <span className="font-semibold text-pea-bright text-xs">Export As</span>
          </div>
          <button
            onClick={() => openModal(null)}
            className="text-pea-text hover:text-pea-bright p-1 rounded hover:bg-pea-panel cursor-pointer transition-colors"
          >
            <X size={15} />
          </button>
        </div>

        {/* Modal Body: Left Preview, Right Settings */}
        <div className="flex-1 flex overflow-hidden">
          {/* Left Preview Viewport */}
          <div className="flex-1 bg-pea-darkest relative flex flex-col items-center justify-center p-4 border-r border-pea-border overflow-hidden">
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
          <div className="w-[340px] flex flex-col bg-pea-panel overflow-y-auto p-4 space-y-4">
            {/* Format Selection */}
            <div>
              <label className="text-ui-xs font-semibold text-pea-bright uppercase tracking-wider block mb-1.5">
                Format
              </label>
              <div className="grid grid-cols-3 gap-1 bg-pea-darker p-1 rounded-lg border border-pea-border">
                {(['png', 'jpeg', 'webp', 'tiff', 'pdf', 'svg'] as ExportFormatType[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    onClick={() => {
                      setFormat(fmt);
                      if (fmt === 'jpeg') setUseMatte(true);
                    }}
                    className={`py-1.5 rounded-md text-ui-xs font-semibold uppercase tracking-wide cursor-pointer transition-colors ${
                      format === fmt
                        ? 'bg-pea-active text-pea-bright shadow-sm'
                        : 'text-pea-text hover:text-pea-bright hover:bg-pea-panel'
                    }`}
                  >
                    {fmt}
                  </button>
                ))}
              </div>
            </div>

            {/* Quality Slider (for lossy formats) */}
            {['jpeg', 'webp', 'pdf'].includes(format) && (
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-ui-xs font-medium text-pea-bright">Quality</label>
                  <span className="font-mono text-pea-accent font-semibold">{quality}%</span>
                </div>
                <input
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
                <label className="text-ui-xs font-semibold text-pea-bright uppercase tracking-wider">
                  Image Size
                </label>
                <div className="flex space-x-1">
                  {[0.5, 1, 2, 3].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyScalePreset(preset)}
                      className={`px-1.5 py-0.5 rounded text-ui-xs font-mono cursor-pointer transition-colors ${
                        scalePreset === preset
                          ? 'bg-pea-accent text-white font-semibold'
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
                      value={width}
                      onChange={(e) => handleWidthChange(Number(e.target.value))}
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
                      value={height}
                      onChange={(e) => handleHeightChange(Number(e.target.value))}
                      className="w-full bg-transparent text-pea-bright text-xs font-mono outline-hidden"
                    />
                    <span className="text-ui-xs text-pea-text/50 font-mono ml-1">px</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => setLockAspect(!lockAspect)}
                  className="flex items-center space-x-1.5 text-ui-xs text-pea-text hover:text-pea-bright cursor-pointer"
                >
                  {lockAspect ? (
                    <Lock size={12} className="text-pea-accent" />
                  ) : (
                    <Unlock size={12} className="text-pea-text/50" />
                  )}
                  <span>Constrain Proportions</span>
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
              <label className="text-ui-xs font-semibold text-pea-bright uppercase tracking-wider block mb-1.5">
                Export Scope
              </label>
              <select
                value={scope}
                onChange={(e) => setScope(e.target.value as ExportScope)}
                className="w-full bg-pea-darker border border-pea-border rounded px-2.5 py-1.5 text-pea-bright text-xs outline-hidden cursor-pointer"
              >
                <option value="entire-document">Entire Document</option>
                <option value="active-layer">Active Layer Only</option>
                <option value="selection-area" disabled={!selectionMask?.hasSelection()}>
                  Selection Area {selectionMask?.hasSelection() ? '' : '(No Selection)'}
                </option>
              </select>
            </div>

            {/* Matte / Background Color */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-ui-xs font-medium text-pea-bright">Matte Background</label>
                {format !== 'jpeg' && (
                  <input
                    type="checkbox"
                    checked={useMatte}
                    onChange={(e) => setUseMatte(e.target.checked)}
                    className="accent-pea-accent cursor-pointer"
                  />
                )}
              </div>
              {(useMatte || format === 'jpeg') && (
                <div className="flex items-center space-x-2 bg-pea-darker p-1.5 rounded border border-pea-border">
                  <input
                    type="color"
                    value={matte}
                    onChange={(e) => setMatte(e.target.value)}
                    className="w-6 h-6 border-0 p-0 rounded cursor-pointer bg-transparent"
                  />
                  <input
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

            {/* Resolution DPI (Print) */}
            {['tiff', 'pdf', 'png'].includes(format) && (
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
                          ? 'bg-pea-accent text-white font-semibold'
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
                <input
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
        <div className="px-4 py-3 bg-pea-darker border-t border-pea-border flex items-center justify-between">
          <div className="flex items-center space-x-2 text-ui-xs">
            <span className="text-pea-text/60">Estimated:</span>
            <span className="font-mono text-pea-bright font-semibold">
              {formatFileSize(estimatedSize)}
            </span>
          </div>

          <div className="flex items-center space-x-2">
            <button
              type="button"
              onClick={() => openModal(null)}
              className="px-3.5 py-1.5 rounded bg-pea-panel hover:bg-pea-border border border-pea-border text-pea-text hover:text-pea-bright text-xs cursor-pointer transition-colors"
            >
              Cancel
            </button>
            {['png', 'jpeg', 'webp'].includes(format) && (
              <button
                type="button"
                onClick={handleBatchRetinaExport}
                disabled={isExporting}
                title="Batch export both @1x and @2x Retina versions"
                className="flex items-center space-x-1 px-3 py-1.5 rounded bg-pea-panel hover:bg-pea-hover border border-pea-accent/50 text-pea-bright text-xs cursor-pointer transition-colors disabled:opacity-50"
              >
                <Download size={12} className="text-pea-accent" />
                <span>Export 1x + 2x Pack</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExport}
              disabled={isExporting}
              className="flex items-center space-x-1.5 px-4 py-1.5 rounded bg-pea-accent hover:bg-pea-accentHover text-white font-medium text-xs shadow-md cursor-pointer transition-colors disabled:opacity-50"
            >
              <Download size={13} />
              <span>{isExporting ? 'Exporting...' : 'Export'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
