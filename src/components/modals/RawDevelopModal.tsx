import React, { useEffect, useRef, useState } from 'react';
import { Aperture } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { getRawSource } from '../../core/io/rawSources';
import { decodeRaw, DecodedRaw } from '../../core/io/rawDecode';
import { DEFAULT_DEVELOP, developRaw, DevelopSettings, downsampleLinear, LinearImage } from '../../core/filters/rawDevelop';
import { scaleGuides } from '../../core/canvasReframe';
import { clampDimensions } from '../../utils/canvasHelper';
import { runWithProgress } from '../../store/useProgressStore';
import { Button, Modal, Slider } from '../ui';
import { notify } from '../common/ToastContainer';

const PREVIEW_EDGE = 480;

const CONTROLS: { key: keyof DevelopSettings; label: string; min: number; max: number; step?: number; unit?: string }[] = [
  { key: 'exposure', label: 'Exposure', min: -3, max: 3, step: 0.05, unit: 'EV' },
  { key: 'temperature', label: 'Temperature', min: -100, max: 100 },
  { key: 'tint', label: 'Tint', min: -100, max: 100 },
  { key: 'highlights', label: 'Highlights', min: -100, max: 100 },
  { key: 'shadows', label: 'Shadows', min: -100, max: 100 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
  { key: 'vibrance', label: 'Vibrance', min: -100, max: 100 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
];

/**
 * Camera RAW develop: decodes the sensor data once (16-bit, with headroom),
 * then exposure, white balance and tone are set on that data, not on the
 * camera's JPEG preview.
 */
export const RawDevelopModal: React.FC = () => {
  const { modalOpen, openModal, activeLayerId } = useEditorStore();
  const [settings, setSettings] = useState<DevelopSettings>(DEFAULT_DEVELOP);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [error, setError] = useState('');
  const decoded = useRef<DecodedRaw | null>(null);
  const preview = useRef<LinearImage | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const bytes = getRawSource(activeLayerId);
    if (!bytes || !activeLayerId) {
      setStatus('error');
      setError('This layer was not opened from a camera RAW file.');
      return;
    }
    let alive = true;
    decodeRaw(activeLayerId, bytes)
      .then((raw) => {
        if (!alive) return;
        decoded.current = raw;
        preview.current = downsampleLinear(raw, PREVIEW_EDGE);
        setStatus('ready');
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setStatus('error');
        setError(e instanceof Error && e.message ? e.message : 'This RAW file could not be decoded.');
      });
    return () => {
      alive = false;
    };
    // The file is decoded for the layer the window opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const p = preview.current;
    const raw = decoded.current;
    const canvas = canvasRef.current;
    if (status !== 'ready' || !p || !raw || !canvas) return;
    const timer = setTimeout(() => {
      const out = developRaw(p, raw.gain, settings);
      canvas.width = p.width;
      canvas.height = p.height;
      canvas.getContext('2d')?.putImageData(new ImageData(out, p.width, p.height), 0, 0);
    }, 30);
    return () => clearTimeout(timer);
  }, [status, settings]);

  const apply = () => {
    const raw = decoded.current;
    if (!raw) return;
    openModal(null);
    void runWithProgress(
      { label: 'Developing RAW', detail: `Rendering ${raw.width} × ${raw.height} px…`, percent: 20, completeDetail: 'RAW developed' },
      async ({ reportAndYield }) => {
        const developed = developRaw(raw, raw.gain, settings);
        await reportAndYield(70, 'Placing the developed photo…');
        const source = document.createElement('canvas');
        source.width = raw.width;
        source.height = raw.height;
        source.getContext('2d')?.putImageData(new ImageData(developed, raw.width, raw.height), 0, 0);

        const state = useEditorStore.getState();
        const layer = state.layers.find((l) => l.id === activeLayerId);
        if (!layer) return;
        const guidesBefore = state.guides;
        // A single photo layer that fills the document takes the RAW's full size.
        const fillsDocument =
          state.layers.length === 1 && layer.x === 0 && layer.y === 0 &&
          layer.width === state.document.width && layer.height === state.document.height;
        const size = fillsDocument ? clampDimensions(raw.width, raw.height) : { width: layer.width, height: layer.height };
        const resized = size.width !== layer.width || size.height !== layer.height;
        const sx = size.width / layer.width;
        const sy = size.height / layer.height;
        if (resized) {
          layer.canvas.width = size.width;
          layer.canvas.height = size.height;
          layer.width = size.width;
          layer.height = size.height;
        }
        layer.ctx.clearRect(0, 0, layer.width, layer.height);
        layer.ctx.imageSmoothingQuality = 'high';
        layer.ctx.drawImage(source, 0, 0, layer.width, layer.height);
        layer.invalidateRenderCache();
        if (resized) {
          state.selectionMask.clear();
          useEditorStore.setState({
            document: { ...state.document, width: size.width, height: size.height },
            layers: [...state.layers],
            guides: scaleGuides(guidesBefore, sx, sy),
            selectionMask: state.selectionMask,
            isDirty: true,
          });
          state.pushHistory('Develop RAW', { guidesBefore });
          useEditorStore.getState().fitToScreen();
        } else {
          useEditorStore.setState({ layers: [...state.layers], isDirty: true });
          state.pushHistory('Develop RAW');
        }
        notify(
          resized ? `RAW developed at full size, ${size.width} × ${size.height} px` : 'RAW developed',
          'success'
        );
      }
    );
  };

  return (
    <Modal
      open={modalOpen === 'raw-develop'}
      onClose={() => openModal(null)}
      titleId="raw-develop-title"
      maxWidthClass="max-w-2xl"
      title={
        <span className="inline-flex items-center gap-2">
          <Aperture size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Develop RAW{decoded.current?.camera ? ` · ${decoded.current.camera}` : ''}</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => setSettings(DEFAULT_DEVELOP)} disabled={status !== 'ready'}>
            Reset
          </Button>
          <Button variant="secondary" onClick={() => openModal(null)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={apply} disabled={status !== 'ready'}>
            Apply
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs text-pea-text">
        <p className="text-ui-xs text-pea-muted">
          Works on the camera's sensor data, so you can pull back bright skies and open up shadows far more than on a
          JPEG.
        </p>
        <div className="rounded-md bg-pea-darkest border border-pea-border min-h-[180px] flex items-center justify-center overflow-hidden">
          {status === 'loading' && <span className="text-pea-muted py-12">Decoding the RAW file…</span>}
          {status === 'error' && <span className="text-red-400 py-12 px-4 text-center">{error}</span>}
          <canvas ref={canvasRef} aria-label="Preview" className={`max-w-full h-auto ${status === 'ready' ? '' : 'hidden'}`} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-5 gap-y-2">
          {CONTROLS.map(({ key, label, min, max, step, unit }) => (
            <Slider
              key={key}
              id={`raw-${key}`}
              label={label}
              valueLabel={unit ? `${settings[key] > 0 ? '+' : ''}${settings[key].toFixed(2)} ${unit}` : `${settings[key]}`}
              min={min}
              max={max}
              step={step ?? 1}
              value={settings[key]}
              disabled={status !== 'ready'}
              onChange={(e) => setSettings({ ...settings, [key]: Number(e.target.value) })}
            />
          ))}
        </div>
        <p className="text-ui-xs text-pea-muted">The RAW decoder (LibRaw, about 1.4 MB) is downloaded the first time.</p>
      </div>
    </Modal>
  );
};
