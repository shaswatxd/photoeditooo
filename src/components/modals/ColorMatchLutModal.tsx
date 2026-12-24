import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Film, Palette, Upload } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  applyColorMatch,
  applyCubeLut,
  computeLabStats,
  CubeLut3D,
  LabStats,
  parseCubeLut,
} from '../../core/filters/lutAndColorMatch';
import { useLivePreview } from '../../hooks/useLivePreview';
import type { PreviewEffect } from '../../store/livePreview';
import { Button, Modal } from '../ui';
import { notify } from '../common/ToastContainer';

export const ColorMatchLutModal: React.FC = () => {
  const { modalOpen, openModal, activeLayerId, pushHistory } = useEditorStore();
  const [tab, setTab] = useState<'match' | 'lut'>('match');
  const [strength, setStrength] = useState(85);
  const [luminanceMatch, setLuminanceMatch] = useState(65);
  const [preview, setPreview] = useState(true);

  const [refStats, setRefStats] = useState<LabStats | null>(null);
  const [refName, setRefName] = useState('');
  const [refThumb, setRefThumb] = useState<string | null>(null);

  const [lut, setLut] = useState<CubeLut3D | null>(null);
  const [lutFileName, setLutFileName] = useState('');

  const open = modalOpen === 'color-match-lut';
  const liveOriginal = useRef<ImageData | null>(null);
  const photoStats = useRef<LabStats | null>(null);
  const wholePhotoStats = useCallback((): LabStats | undefined => {
    if (!photoStats.current && liveOriginal.current) photoStats.current = computeLabStats(liveOriginal.current);
    return photoStats.current ?? undefined;
  }, []);

  const effect = useMemo<PreviewEffect | null>(() => {
    if (tab === 'lut') return lut ? { apply: (d) => applyCubeLut(d, lut, strength) } : null;
    if (!refStats) return null;
    return {
      // Measured on the whole photo: a part of it on screen has other averages.
      apply: (d) => applyColorMatch(d, refStats, strength, luminanceMatch, wholePhotoStats()),
    };
  }, [tab, refStats, lut, strength, luminanceMatch, wholePhotoStats]);
  const liveRef = useLivePreview(open, activeLayerId, preview ? effect : null);
  useEffect(() => {
    liveOriginal.current = open ? liveRef.current?.original ?? null : null;
    photoStats.current = null;
  }, [open, activeLayerId, liveRef]);

  const handleReferencePhoto = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const maxDim = 256;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h);
        setRefStats(computeLabStats(data));
        setRefName(file.name);
        setRefThumb(canvas.toDataURL('image/jpeg', 0.7));
      }
      URL.revokeObjectURL(url);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      notify('Could not read reference photo', 'error');
    };
    img.src = url;
  };

  const handleLutUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseCubeLut(text);
      setLut(parsed);
      setLutFileName(file.name);
      notify(`Loaded LUT: ${parsed.title} (${parsed.size}³)`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Invalid .cube LUT file', 'error');
    }
  };

  const handleClose = () => {
    if (liveRef.current && !liveRef.current.cancel()) return;
    openModal(null);
  };

  const canApply = (tab === 'match' && Boolean(refStats)) || (tab === 'lut' && Boolean(lut));

  const handleApply = async () => {
    const label = tab === 'match' ? 'Color Match' : `LUT: ${lut?.title || 'Custom'}`;
    if (!canApply || !(await liveRef.current?.commit(effect, label))) return;
    pushHistory(label);
    openModal(null);
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      titleId="color-match-lut-title"
      title={
        <span className="inline-flex items-center gap-2">
          <Film size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Color Match & .cube LUT</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={handleClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={handleApply} disabled={!canApply}>
            Apply
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs text-pea-text">
        {/* Mode tabs */}
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab('match')}
            className={`flex-1 py-1.5 rounded-md border font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'match'
                ? 'bg-pea-accent/20 border-pea-accent text-pea-bright'
                : 'bg-pea-darkest border-pea-border text-pea-text hover:text-pea-bright'
            }`}
          >
            <Palette size={13} aria-hidden="true" />
            <span>Color Match</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('lut')}
            className={`flex-1 py-1.5 rounded-md border font-medium flex items-center justify-center gap-1.5 cursor-pointer ${
              tab === 'lut'
                ? 'bg-pea-accent/20 border-pea-accent text-pea-bright'
                : 'bg-pea-darkest border-pea-border text-pea-text hover:text-pea-bright'
            }`}
          >
            <Film size={13} aria-hidden="true" />
            <span>.cube 3D LUT</span>
          </button>
        </div>

        {tab === 'match' ? (
          <div className="space-y-3">
            <p className="text-ui-xs text-pea-muted">
              Upload any reference photo to copy its color palette and mood onto the active layer.
            </p>
            <label className="flex items-center gap-3 px-3 py-2.5 rounded-md border border-dashed border-pea-border bg-pea-darkest cursor-pointer hover:border-pea-accent">
              {refThumb ? (
                <img
                  src={refThumb}
                  alt="Reference preview"
                  className="w-12 h-12 rounded object-cover border border-pea-border shrink-0"
                />
              ) : (
                <Upload size={16} className="text-pea-accent shrink-0" />
              )}
              <div className="min-w-0">
                <div className="text-pea-bright font-medium truncate">
                  {refName || 'Choose reference photo…'}
                </div>
                <div className="text-ui-xs text-pea-muted">PNG, JPEG, or WebP</div>
              </div>
              <input
                type="file"
                accept="image/*"
                onChange={handleReferencePhoto}
                className="sr-only"
              />
            </label>

            <div className="space-y-1">
              <div className="flex justify-between">
                <span className="text-pea-bright">Luminance match</span>
                <span className="font-mono text-pea-accent">{luminanceMatch}%</span>
              </div>
              <input aria-label="Luminance match"
                type="range"
                min={0}
                max={100}
                value={luminanceMatch}
                onChange={(e) => setLuminanceMatch(Number(e.target.value))}
                className="w-full"
              />
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-ui-xs text-pea-muted">
              Load any standard Adobe or DaVinci Resolve 3D <code>.cube</code> LUT file.
            </p>
            <label className="flex items-center gap-3 px-3 py-2.5 rounded-md border border-dashed border-pea-border bg-pea-darkest cursor-pointer hover:border-pea-accent">
              <Upload size={16} className="text-pea-accent shrink-0" />
              <div className="min-w-0">
                <div className="text-pea-bright font-medium truncate">
                  {lut ? `${lut.title} (${lut.size}×${lut.size}×${lut.size})` : 'Choose .cube LUT file…'}
                </div>
                <div className="text-ui-xs text-pea-muted truncate">
                  {lutFileName || 'Supports 17³, 33³, 65³ 3D LUTs'}
                </div>
              </div>
              <input
                type="file"
                accept=".cube,text/plain"
                onChange={(e) => void handleLutUpload(e)}
                className="sr-only"
              />
            </label>
          </div>
        )}

        {/* Shared intensity slider */}
        <div className="space-y-1">
          <div className="flex justify-between">
            <span className="text-pea-bright">Strength</span>
            <span className="font-mono text-pea-accent">{strength}%</span>
          </div>
          <input aria-label="Strength"
            type="range"
            min={0}
            max={100}
            value={strength}
            onChange={(e) => setStrength(Number(e.target.value))}
            className="w-full"
          />
        </div>

        <label className="flex items-center gap-2 pt-2 border-t border-pea-border/70 cursor-pointer text-pea-bright">
          <input
            type="checkbox"
            checked={preview}
            onChange={(e) => setPreview(e.target.checked)}
          />
          <span>Live preview</span>
        </label>
      </div>
    </Modal>
  );
};
