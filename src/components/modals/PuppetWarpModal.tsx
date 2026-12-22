import React, { useEffect, useRef, useState } from 'react';
import { Pin as PinIcon } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { edgePins, Pin, warpImage } from '../../core/filters/puppetWarp';
import { runWithProgress } from '../../store/useProgressStore';
import { Button, Modal } from '../ui';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import { notify } from '../common/ToastContainer';

const PREVIEW_EDGE = 620;
/** Screen px within which a click grabs a pin (fingers get more room). */
const GRAB = 12;
const GRAB_TOUCH = 22;
/** Holding a finger on a pin this long removes it, as Alt-click does with a mouse. */
const LONG_PRESS_MS = 550;

interface PinPair {
  from: Pin;
  to: Pin;
}

/**
 * Puppet warp: place pins on the parts that should stay, then drag a pin and
 * the layer bends around the others. Pins are kept in layer pixels.
 */
export const PuppetWarpModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId } = useEditorStore();
  const layer = layers.find((l) => l.id === activeLayerId);
  const [pins, setPins] = useState<PinPair[]>([]);
  const [dragging, setDragging] = useState<number | null>(null);
  const [keepEdges, setKeepEdges] = useState(true);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const source = useRef<{ img: ImageData; scale: number } | null>(null);
  const press = useRef<{ timer: ReturnType<typeof setTimeout>; x: number; y: number } | null>(null);
  const touch = isMobileOrTouchDevice();

  useEffect(() => {
    if (!layer) return;
    const scale = Math.min(1, PREVIEW_EDGE / Math.max(layer.width, layer.height));
    const w = Math.max(1, Math.round(layer.width * scale));
    const h = Math.max(1, Math.round(layer.height * scale));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(layer.canvas, 0, 0, w, h);
    source.current = { img: ctx.getImageData(0, 0, w, h), scale };
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.width = w;
      canvas.height = h;
      canvas.getContext('2d')?.putImageData(source.current.img, 0, 0);
    }
    // The preview belongs to the layer the window opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Redraw the bent preview, at most once a frame.
  useEffect(() => {
    const src = source.current;
    const canvas = canvasRef.current;
    if (!src || !canvas) return;
    const frame = requestAnimationFrame(() => {
      const k = src.scale;
      const fixed = keepEdges ? edgePins(src.img.width, src.img.height) : [];
      const out = warpImage(
        src.img,
        [...pins.map((p) => ({ x: p.from.x * k, y: p.from.y * k })), ...fixed],
        [...pins.map((p) => ({ x: p.to.x * k, y: p.to.y * k })), ...fixed],
        6
      );
      canvas.getContext('2d')?.putImageData(new ImageData(out, src.img.width, src.img.height), 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [pins, keepEdges]);

  /** Pointer position in layer pixels, and the screen px per layer px. */
  const toLayer = (e: React.PointerEvent<HTMLElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const perPx = rect.width / (layer?.width || 1);
    return { x: (e.clientX - rect.left) / perPx, y: (e.clientY - rect.top) / perPx, perPx };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!layer) return;
    const { x, y, perPx } = toLayer(e);
    const grab = e.pointerType === 'touch' ? GRAB_TOUCH : GRAB;
    const hit = pins.findIndex((p) => Math.hypot(p.to.x - x, p.to.y - y) * perPx <= grab);
    if (hit >= 0 && (e.altKey || e.button === 2)) {
      setPins(pins.filter((_, i) => i !== hit));
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    if (hit >= 0) {
      setDragging(hit);
      // A finger has no Alt key: holding still on a pin removes it.
      const pin = hit;
      press.current = {
        x: e.clientX,
        y: e.clientY,
        timer: setTimeout(() => {
          press.current = null;
          setDragging(null);
          setPins((list) => list.filter((_, i) => i !== pin));
          navigator.vibrate?.(20);
        }, LONG_PRESS_MS),
      };
      return;
    }
    setPins([...pins, { from: { x, y }, to: { x, y } }]);
    setDragging(pins.length);
  };

  const cancelPress = () => {
    if (press.current) clearTimeout(press.current.timer);
    press.current = null;
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (press.current && Math.hypot(e.clientX - press.current.x, e.clientY - press.current.y) > 6) cancelPress();
    if (dragging === null) return;
    const { x, y } = toLayer(e);
    setPins((list) => list.map((p, i) => (i === dragging ? { ...p, to: { x, y } } : p)));
  };

  const onPointerUp = () => {
    cancelPress();
    setDragging(null);
  };

  const moved = pins.some((p) => Math.hypot(p.to.x - p.from.x, p.to.y - p.from.y) > 0.5);

  const apply = () => {
    if (!layer || !moved) return;
    openModal(null);
    void runWithProgress(
      { label: 'Puppet warp', detail: 'Bending the layer…', percent: 30, completeDetail: 'Puppet warp applied' },
      async () => {
        const img = layer.ctx.getImageData(0, 0, layer.width, layer.height);
        const fixed = keepEdges ? edgePins(layer.width, layer.height) : [];
        const out = warpImage(img, [...pins.map((p) => p.from), ...fixed], [...pins.map((p) => p.to), ...fixed], 8);
        img.data.set(out);
        layer.ctx.putImageData(img, 0, 0);
        layer.invalidateRenderCache();
        useEditorStore.setState({ layers: [...useEditorStore.getState().layers], isDirty: true });
        useEditorStore.getState().pushHistory('Puppet warp');
      }
    ).catch(() => notify('Puppet warp could not be applied', 'warn'));
  };

  const perPx = canvasRef.current && layer ? canvasRef.current.getBoundingClientRect().width / layer.width : 0;

  return (
    <Modal
      open={modalOpen === 'puppet-warp'}
      onClose={() => openModal(null)}
      titleId="puppet-warp-title"
      maxWidthClass="max-w-3xl"
      title={
        <span className="inline-flex items-center gap-2">
          <PinIcon size={15} className="text-pea-accent" aria-hidden="true" />
          <span>Puppet warp</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={() => setPins([])} disabled={pins.length === 0}>
            Remove all pins
          </Button>
          <Button variant="secondary" onClick={() => openModal(null)}>
            Cancel
          </Button>
          <Button variant="primary" onClick={apply} disabled={!moved}>
            Apply
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-xs text-pea-text">
        <p className="text-ui-xs text-pea-muted">
          {touch
            ? 'Tap to pin the parts that should stay put (a shoulder, a foot, the ground), then drag a pin to bend the layer around the others. Hold a finger on a pin to remove it.'
            : 'Click to pin the parts that should stay put (a shoulder, a foot, the ground), then drag a pin to bend the layer around the others. Alt-click a pin to remove it.'}
        </p>
        <div className="flex justify-center rounded-md bg-pea-darkest border border-pea-border p-2">
          <div
            className="relative touch-none cursor-crosshair select-none"
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={onPointerUp}
            onPointerCancel={onPointerUp}
            onContextMenu={(e) => e.preventDefault()}
          >
            <canvas ref={canvasRef} aria-label="Puppet warp preview" className="block max-w-full h-auto" />
            {perPx > 0 &&
              pins.map((p, i) => (
                <span
                  key={i}
                  aria-hidden="true"
                  className={`absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full border-2 border-white shadow ${
                    i === dragging ? 'bg-pea-accent scale-125' : 'bg-black/60'
                  }`}
                  style={{ left: p.to.x * perPx, top: p.to.y * perPx }}
                />
              ))}
          </div>
        </div>
        <div className="flex items-center justify-between">
          <label className="inline-flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={keepEdges} onChange={(e) => setKeepEdges(e.target.checked)} />
            <span>Keep the edges of the layer in place</span>
          </label>
          <span className="text-ui-xs text-pea-muted">
            {pins.length === 0 ? 'No pins yet.' : `${pins.length} pin${pins.length === 1 ? '' : 's'}.`}
          </span>
        </div>
      </div>
    </Modal>
  );
};
