import React, { useEffect, useRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { computeSkinMask } from '../../core/ai/SubjectMatte';
import { resizeMap } from '../../core/ai/depthMaps';
import { DEFAULT_RETOUCH, retouchPortrait, RetouchSettings } from '../../core/filters/portraitRetouch';
import { Button, Modal, Slider } from '../ui';
import { notify } from '../common/ToastContainer';

/** Long edge of the live preview, in px. */
const PREVIEW_EDGE = 420;

interface Preview {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  skin: Float32Array;
}

/** One-click skin retouch: open, check the preview, apply. */
export const PortraitRetouchModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, applyPortraitRetouch } = useEditorStore();
  const layer = layers.find((l) => l.id === activeLayerId);
  const [settings, setSettings] = useState<RetouchSettings>(DEFAULT_RETOUCH);
  const [status, setStatus] = useState<'loading' | 'ready' | 'no-skin' | 'error'>('loading');
  const [detail, setDetail] = useState('Starting on-device AI…');
  const [showOriginal, setShowOriginal] = useState(false);
  const preview = useRef<Preview | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!layer) return;
    let alive = true;
    computeSkinMask(layer, (_pct, d) => alive && setDetail(d))
      .then((skin) => {
        if (!alive) return;
        if (!skin) {
          setStatus('no-skin');
          return;
        }
        // The preview is a scaled-down photo, so its smoothing radius is smaller too;
        // it shows the effect at roughly the strength you will get.
        const scale = Math.min(1, PREVIEW_EDGE / Math.max(layer.width, layer.height));
        const width = Math.max(1, Math.round(layer.width * scale));
        const height = Math.max(1, Math.round(layer.height * scale));
        const c = document.createElement('canvas');
        c.width = width;
        c.height = height;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('Canvas is not available');
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(layer.canvas, 0, 0, width, height);
        preview.current = {
          rgba: ctx.getImageData(0, 0, width, height).data,
          width,
          height,
          skin: resizeMap(skin, layer.width, layer.height, width, height),
        };
        setStatus('ready');
      })
      .catch(() => alive && setStatus('error'));
    return () => {
      alive = false;
    };
    // The skin is found for the layer the window opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const p = preview.current;
    const canvas = canvasRef.current;
    if (status !== 'ready' || !p || !canvas) return;
    const timer = setTimeout(() => {
      const out = showOriginal
        ? new Uint8ClampedArray(p.rgba)
        : retouchPortrait(p.rgba, p.width, p.height, p.skin, settings);
      canvas.width = p.width;
      canvas.height = p.height;
      canvas.getContext('2d')?.putImageData(new ImageData(out, p.width, p.height), 0, 0);
    }, 30);
    return () => clearTimeout(timer);
  }, [status, settings, showOriginal]);

  const apply = () => {
    openModal(null);
    void applyPortraitRetouch(settings).then((result) => {
      if (result === 'no-skin') notify('No face or skin found on this layer', 'warn');
      else if (result === 'unavailable') notify('The AI model could not load on this device', 'warn');
    });
  };

  const slider = (key: keyof RetouchSettings, label: string) => (
    <Slider
      id={`retouch-${key}`}
      label={label}
      valueLabel={`${settings[key]}%`}
      min={0}
      max={100}
      value={settings[key]}
      onChange={(e) => setSettings({ ...settings, [key]: Number(e.target.value) })}
    />
  );

  return (
    <Modal
      open={modalOpen === 'portrait-retouch'}
      onClose={() => openModal(null)}
      titleId="portrait-retouch-title"
      title={
        <span className="inline-flex items-center gap-2">
          <Sparkles size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Portrait retouch</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => openModal(null)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={apply} disabled={status !== 'ready'}>
            Apply
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs text-pea-text">
        <p className="text-ui-xs text-pea-muted">
          On-device AI finds face and body skin, then smooths blemishes, evens out redness and adds a little light. Eyes,
          lips, hair and edges stay sharp.
        </p>

        <div className="relative rounded-md bg-pea-darkest border border-pea-border min-h-[160px] flex items-center justify-center overflow-hidden">
          {status === 'loading' && <span className="text-pea-muted py-12">{detail}</span>}
          {status === 'no-skin' && <span className="text-pea-muted py-12">No face or skin found on this layer.</span>}
          {status === 'error' && (
            <span className="text-red-400 py-12 px-4 text-center">The AI model could not load on this device.</span>
          )}
          <canvas ref={canvasRef} aria-label="Preview" className={`max-w-full h-auto ${status === 'ready' ? '' : 'hidden'}`} />
          {status === 'ready' && (
            <button
              type="button"
              onPointerDown={() => setShowOriginal(true)}
              onPointerUp={() => setShowOriginal(false)}
              onPointerLeave={() => setShowOriginal(false)}
              onPointerCancel={() => setShowOriginal(false)}
              onContextMenu={(e) => e.preventDefault()}
              className="absolute bottom-2 right-2 rounded bg-black/60 px-2 py-1 text-ui-xs text-white cursor-pointer select-none touch-none [-webkit-touch-callout:none]"
            >
              Hold to see before
            </button>
          )}
        </div>

        {slider('smooth', 'Smooth skin')}
        {slider('tone', 'Even out redness')}
        {slider('brighten', 'Brighten skin')}
        <p className="text-ui-xs text-pea-muted">Uses the 16 MB people model, downloaded once.</p>
      </div>
    </Modal>
  );
};
