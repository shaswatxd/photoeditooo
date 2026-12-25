import React, { useEffect, useRef, useState } from 'react';
import { Aperture } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { DepthUnsupported, estimateLayerDepth } from '../../core/ai/DepthEstimator';
import { blurAmountMap, depthBlur, normalizeDepth, resizeMap } from '../../core/ai/depthMaps';
import { Button, Modal, Slider } from '../ui';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import { notify } from '../common/ToastContainer';

/** Long edge of the live preview, in px. */
const PREVIEW_EDGE = 420;

interface Preview {
  rgba: Uint8ClampedArray;
  width: number;
  height: number;
  /** Normalized depth at preview size, 1 = near. */
  near: Float32Array;
  /** Preview px per layer px. */
  scale: number;
}

/**
 * Lens-style blur that grows with distance, from on-device depth. Click the
 * preview to choose what stays sharp.
 */
export const DepthBlurModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, applyDepthBlur } = useEditorStore();
  const layer = layers.find((l) => l.id === activeLayerId);
  const [focus, setFocus] = useState(0); // 0 near .. 1 far
  const [radius, setRadius] = useState(14);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [detail, setDetail] = useState('Starting on-device AI…');
  const [errorText, setErrorText] = useState('The depth model could not load on this device.');
  const preview = useRef<Preview | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Measure depth once when the window opens.
  useEffect(() => {
    if (!layer) return;
    let alive = true;
    estimateLayerDepth(layer, (_pct, d) => alive && setDetail(d))
      .then((depth) => {
        if (!alive) return;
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
        const near = resizeMap(normalizeDepth(depth.raw), depth.width, depth.height, width, height);
        preview.current = { rgba: ctx.getImageData(0, 0, width, height).data, width, height, near, scale };
        // Start focused on the middle of the photo, where the subject usually is.
        const mid = near[Math.floor(height / 2) * width + Math.floor(width / 2)];
        setFocus(Math.round((1 - mid) * 100) / 100);
        setStatus('ready');
      })
      .catch((e: unknown) => {
        if (!alive) return;
        if (e instanceof DepthUnsupported) setErrorText(e.message + '.');
        setStatus('error');
      });
    return () => {
      alive = false;
    };
    // Depth is measured for the layer the window opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw the preview when a setting changes.
  useEffect(() => {
    const p = preview.current;
    const canvas = canvasRef.current;
    if (status !== 'ready' || !p || !canvas) return;
    const timer = setTimeout(() => {
      const out = depthBlur(p.rgba, p.width, p.height, blurAmountMap(p.near, 1 - focus), Math.max(1, radius * p.scale));
      canvas.width = p.width;
      canvas.height = p.height;
      canvas.getContext('2d')?.putImageData(new ImageData(out, p.width, p.height), 0, 0);
    }, 40);
    return () => clearTimeout(timer);
  }, [status, focus, radius]);

  const pickFocus = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const p = preview.current;
    if (!p) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.min(p.width - 1, Math.max(0, Math.floor(((e.clientX - rect.left) / rect.width) * p.width)));
    const y = Math.min(p.height - 1, Math.max(0, Math.floor(((e.clientY - rect.top) / rect.height) * p.height)));
    setFocus(Math.round((1 - p.near[y * p.width + x]) * 100) / 100);
  };

  const apply = () => {
    openModal(null);
    void applyDepthBlur(focus, radius).then((result) => {
      if (result === 'unavailable') notify('The depth model could not run on this device', 'warn');
      if (result === 'changed') notify('The layer changed while it was being blurred. Apply the blur again.', 'warn');
    });
  };

  return (
    <Modal
      open={modalOpen === 'depth-blur'}
      onClose={() => openModal(null)}
      titleId="depth-blur-title"
      title={
        <span className="inline-flex items-center gap-2">
          <Aperture size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Depth blur</span>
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
          On-device AI measures how far away each part of the photo is, then blurs more with distance, like a wide-open
          lens. {isMobileOrTouchDevice() ? 'Tap' : 'Click'} the preview to choose what stays sharp.
        </p>

        <div className="rounded-md bg-pea-darkest border border-pea-border min-h-[160px] flex items-center justify-center overflow-hidden">
          {status === 'loading' && <span className="text-pea-muted py-12">{detail}</span>}
          {status === 'error' && (
            <span className="text-red-400 py-12 px-4 text-center">{errorText}</span>
          )}
          <canvas
            ref={canvasRef}
            onClick={pickFocus}
            aria-label="Preview. Click to set the focus."
            className={`max-w-full h-auto cursor-crosshair ${status === 'ready' ? '' : 'hidden'}`}
          />
        </div>

        <Slider
          id="depth-blur-focus"
          label="Focus distance"
          valueLabel={focus < 0.15 ? 'Near' : focus > 0.85 ? 'Far' : `${Math.round(focus * 100)}%`}
          min={0}
          max={100}
          value={Math.round(focus * 100)}
          onChange={(e) => setFocus(Number(e.target.value) / 100)}
        />
        <Slider
          id="depth-blur-radius"
          label="Blur amount"
          valueLabel={`${radius} px`}
          min={2}
          max={60}
          value={radius}
          onChange={(e) => setRadius(Number(e.target.value))}
        />
        <p className="text-ui-xs text-pea-muted">
          First use downloads the depth model: 27 MB, or 50 MB on computers that can run it on the graphics chip. It stays
          cached after that.
        </p>
      </div>
    </Modal>
  );
};
