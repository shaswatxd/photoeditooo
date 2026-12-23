import React, { useState } from 'react';
import { Archive, FolderDown, Trash2, Upload } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { autoEnhance } from '../../core/filters/autoEnhance';
import { loadSavedWatermarkOptions, renderWatermark } from '../../core/watermark';
import { buildZipArchive, ZipEntry } from '../../core/io/zipBuilder';
import { downloadBytes } from '../../core/io/download';
import { Button, Modal } from '../ui';
import { notify } from '../common/ToastContainer';

type BatchFormat = 'webp' | 'jpeg' | 'png';

function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not decode ${file.name}`));
    };
    img.src = url;
  });
}

function canvasToBytes(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      async (blob) => {
        if (!blob) {
          reject(new Error('Failed to encode image'));
          return;
        }
        const buf = await blob.arrayBuffer();
        resolve(new Uint8Array(buf));
      },
      mime,
      quality
    );
  });
}

export const BatchProcessModal: React.FC = () => {
  const { modalOpen, openModal } = useEditorStore();
  const [files, setFiles] = useState<File[]>([]);
  const [format, setFormat] = useState<BatchFormat>('webp');
  const [quality, setQuality] = useState(88);
  const [resizeEnabled, setResizeEnabled] = useState(false);
  const [maxDimension, setMaxDimension] = useState(1920);
  const [applyEnhance, setApplyEnhance] = useState(false);
  const [applyWatermark, setApplyWatermark] = useState(false);
  const [watermarkText, setWatermarkText] = useState(() => loadSavedWatermarkOptions().text);
  const [isRunning, setIsRunning] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const handleAddFiles = (incoming: FileList | null) => {
    if (!incoming || incoming.length === 0) return;
    const valid = Array.from(incoming).filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) {
      notify('Select image files (PNG, JPEG, WebP)', 'warn');
      return;
    }
    setFiles((prev) => [...prev, ...valid]);
  };

  const handleRunBatch = async () => {
    if (files.length === 0 || isRunning) return;
    setIsRunning(true);
    setProgress({ done: 0, total: files.length });

    const mime =
      format === 'png' ? 'image/png' : format === 'jpeg' ? 'image/jpeg' : 'image/webp';
    const ext = format === 'jpeg' ? 'jpg' : format;
    const wmPreset = { ...loadSavedWatermarkOptions(), kind: 'text' as const, text: watermarkText };

    const entries: ZipEntry[] = [];
    let failed = 0;

    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          const img = await loadImageFromFile(file);
          let targetW = img.naturalWidth || img.width;
          let targetH = img.naturalHeight || img.height;

          if (resizeEnabled && maxDimension > 0 && Math.max(targetW, targetH) > maxDimension) {
            const scale = maxDimension / Math.max(targetW, targetH);
            targetW = Math.max(1, Math.round(targetW * scale));
            targetH = Math.max(1, Math.round(targetH * scale));
          }

          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) continue;

          if (format === 'jpeg') {
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, targetW, targetH);
          }
          ctx.drawImage(img, 0, 0, targetW, targetH);

          if (applyEnhance) {
            const imgData = ctx.getImageData(0, 0, targetW, targetH);
            autoEnhance(imgData);
            ctx.putImageData(imgData, 0, 0);
          }

          if (applyWatermark && watermarkText.trim()) {
            renderWatermark(ctx, targetW, targetH, wmPreset);
          }

          const bytes = await canvasToBytes(canvas, mime, quality / 100);
          const baseName = file.name.replace(/\.[^/.]+$/, '');
          entries.push({ name: `${baseName}.${ext}`, data: bytes });
        } catch {
          failed++;
        }
        setProgress({ done: i + 1, total: files.length });
      }

      if (entries.length === 0) {
        notify('No photos could be processed', 'error');
        return;
      }

      const zipBytes = buildZipArchive(entries);
      downloadBytes(zipBytes, `photoeditooo-batch-${entries.length}.zip`, 'application/zip');
      notify(
        failed > 0
          ? `Exported ${entries.length} photos to ZIP (${failed} skipped)`
          : `Exported ${entries.length} photos to ZIP`,
        'success'
      );
      openModal(null);
    } finally {
      setIsRunning(false);
      setProgress(null);
    }
  };

  return (
    <Modal
      open={modalOpen === 'batch-process'}
      onClose={() => !isRunning && openModal(null)}
      titleId="batch-process-title"
      maxWidthClass="max-w-lg"
      title={
        <span className="inline-flex items-center gap-2">
          <Archive size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Batch Process & ZIP Export</span>
        </span>
      }
      footer={
        <>
          <Button
            variant="ghost"
            onClick={() => setFiles([])}
            disabled={files.length === 0 || isRunning}
            className="mr-auto"
          >
            Clear list
          </Button>
          <Button variant="secondary" onClick={() => openModal(null)} disabled={isRunning}>
            Cancel
          </Button>
          <Button
            variant="primary"
            onClick={() => void handleRunBatch()}
            disabled={files.length === 0 || isRunning}
          >
            <FolderDown size={14} aria-hidden="true" />
            <span>
              {isRunning && progress
                ? `Processing ${progress.done}/${progress.total}…`
                : `Export ${files.length || ''} ZIP`}
            </span>
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs text-pea-text">
        {/* Drop / file picker */}
        <label
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleAddFiles(e.dataTransfer.files);
          }}
          className="flex flex-col items-center justify-center gap-1.5 px-4 py-5 rounded-md border border-dashed border-pea-border bg-pea-darkest cursor-pointer hover:border-pea-accent text-center"
        >
          <Upload size={18} className="text-sky-400" aria-hidden="true" />
          <div className="text-pea-bright font-medium">
            Drop multiple photos here or click to select
          </div>
          <div className="text-ui-xs text-pea-muted">
            Processed 100% locally in your browser — downloaded as a single .zip
          </div>
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={(e) => {
              handleAddFiles(e.target.files);
              e.target.value = '';
            }}
            className="sr-only"
          />
        </label>

        {/* Queued files list */}
        {files.length > 0 && (
          <div className="max-h-28 overflow-y-auto rounded-md border border-pea-border bg-pea-darkest divide-y divide-pea-border/60">
            {files.map((f, idx) => (
              <div key={`${f.name}-${idx}`} className="flex items-center justify-between px-2.5 py-1.5">
                <span className="truncate text-pea-bright">{f.name}</span>
                <button
                  type="button"
                  aria-label={`Remove ${f.name}`}
                  onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                  className="text-pea-muted hover:text-red-400 p-0.5 cursor-pointer shrink-0"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Format & quality */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1">
            <label htmlFor="batch-format" className="text-pea-bright block">
              Output format
            </label>
            <select
              id="batch-format"
              value={format}
              onChange={(e) => setFormat(e.target.value as BatchFormat)}
              className="w-full px-2.5 py-1.5 text-xs text-pea-bright border border-pea-border"
            >
              <option value="webp">WebP (smallest)</option>
              <option value="jpeg">JPEG (universal)</option>
              <option value="png">PNG (lossless)</option>
            </select>
          </div>

          <div className="space-y-1">
            <div className="flex justify-between">
              <span className="text-pea-bright">Quality</span>
              <span className="font-mono text-pea-accent">{format === 'png' ? 'Lossless' : `${quality}%`}</span>
            </div>
            <input aria-label="Quality"
              type="range"
              min={20}
              max={100}
              disabled={format === 'png'}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-full"
            />
          </div>
        </div>

        {/* Batch actions */}
        <div className="space-y-2.5 pt-2 border-t border-pea-border/70">
          <div className="flex items-center justify-between gap-3">
            <label className="flex items-center gap-2 cursor-pointer text-pea-bright">
              <input
                type="checkbox"
                checked={resizeEnabled}
                onChange={(e) => setResizeEnabled(e.target.checked)}
              />
              <span>Resize longest edge to max</span>
            </label>
            <div className="flex items-center gap-1">
              <input aria-label="Resize longest edge to max"
                type="number"
                min={64}
                max={8192}
                disabled={!resizeEnabled}
                value={maxDimension}
                onChange={(e) => setMaxDimension(Math.max(64, Number(e.target.value) || 1920))}
                className="w-20 px-2 py-1 text-xs text-pea-bright font-mono border border-pea-border disabled:opacity-40"
              />
              <span className="text-pea-muted">px</span>
            </div>
          </div>

          <label className="flex items-center gap-2 cursor-pointer text-pea-bright">
            <input
              type="checkbox"
              checked={applyEnhance}
              onChange={(e) => setApplyEnhance(e.target.checked)}
            />
            <span>Apply Auto Enhance to every photo</span>
          </label>

          <div className="space-y-1.5">
            <label className="flex items-center gap-2 cursor-pointer text-pea-bright">
              <input
                type="checkbox"
                checked={applyWatermark}
                onChange={(e) => setApplyWatermark(e.target.checked)}
              />
              <span>Stamp text watermark (uses saved watermark style)</span>
            </label>
            {applyWatermark && (
              <input aria-label="Watermark text"
                type="text"
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                placeholder="© Your Brand"
                className="w-full px-2.5 py-1.5 text-xs text-pea-bright border border-pea-border"
              />
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};
