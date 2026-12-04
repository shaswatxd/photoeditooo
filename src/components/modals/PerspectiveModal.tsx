import React, { useEffect, useMemo, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { runWithProgress } from '../../store/useProgressStore';
import { isConvexQuad, rectQuad, warpPixels, type Quad } from '../../core/transform/perspective';
import { applyPerspectiveToLayer, perspectiveBlocker } from '../../core/transform/perspectiveLayer';
import { createCanvas } from '../../utils/canvasHelper';
import { notify } from '../common/ToastContainer';

/** Longest side of the preview image, in preview pixels. */
const PREVIEW_SIZE = 240;
/** Room around the image so corners can be pulled outwards. */
const MARGIN = 50;
const CORNERS = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];

export const PerspectiveModal: React.FC = () => {
  const openModal = useEditorStore((state) => state.openModal);
  const layer = useEditorStore((state) => state.layers.find((l) => l.id === state.activeLayerId));
  const blocker = perspectiveBlocker(layer);

  // A small copy of the layer, so dragging stays responsive on large images.
  const preview = useMemo(() => {
    if (!layer || blocker) return null;
    const scale = PREVIEW_SIZE / Math.max(layer.width, layer.height);
    const width = Math.max(1, Math.round(layer.width * scale));
    const height = Math.max(1, Math.round(layer.height * scale));
    const canvas = createCanvas(width, height);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(layer.canvas, 0, 0, width, height);
    return { width, height, data: ctx.getImageData(0, 0, width, height).data };
  }, [layer, blocker]);

  // Corners are kept as fractions of the layer size.
  const [corners, setCorners] = useState<Quad>(() => rectQuad(1, 1));
  const [busy, setBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  const boxWidth = (preview?.width ?? PREVIEW_SIZE) + MARGIN * 2;
  const boxHeight = (preview?.height ?? PREVIEW_SIZE) + MARGIN * 2;

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') openModal(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [openModal]);

  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d');
    if (!ctx || !preview) return;
    ctx.clearRect(0, 0, boxWidth, boxHeight);
    const quad = corners.map((p) => ({ x: p.x * preview.width, y: p.y * preview.height })) as Quad;
    const warped = warpPixels(preview.data, preview.width, preview.height, quad);
    const image = ctx.createImageData(warped.width, warped.height);
    image.data.set(warped.data);
    ctx.putImageData(image, MARGIN + warped.x, MARGIN + warped.y);
    ctx.strokeStyle = '#3b82f6';
    ctx.beginPath();
    quad.forEach((p, i) => ctx[i ? 'lineTo' : 'moveTo'](MARGIN + p.x, MARGIN + p.y));
    ctx.closePath();
    ctx.stroke();
  }, [corners, preview, boxWidth, boxHeight]);

  const moveCorner = (index: number, x: number, y: number) => {
    if (!preview) return;
    // Corners may leave the image only as far as the margin shows.
    const clamp = (value: number, size: number) =>
      Math.max(-MARGIN / size, Math.min(1 + MARGIN / size, value));
    setCorners((current) => {
      const next = current.map((p) => ({ ...p })) as Quad;
      next[index] = { x: clamp(x, preview.width), y: clamp(y, preview.height) };
      return isConvexQuad(next) ? next : current;
    });
  };

  const onPointerMove = (index: number, event: React.PointerEvent) => {
    const box = boxRef.current?.getBoundingClientRect();
    if (!box || !preview || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    // The box can be shrunk by CSS on narrow screens.
    const ratio = boxWidth / box.width;
    moveCorner(
      index,
      ((event.clientX - box.left) * ratio - MARGIN) / preview.width,
      ((event.clientY - box.top) * ratio - MARGIN) / preview.height
    );
  };

  const onKeyDown = (index: number, event: React.KeyboardEvent) => {
    const step: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const delta = step[event.key];
    if (!delta || !preview) return;
    event.preventDefault();
    event.stopPropagation();
    const size = event.shiftKey ? 10 : 1;
    moveCorner(
      index,
      corners[index].x + (delta[0] * size) / preview.width,
      corners[index].y + (delta[1] * size) / preview.height
    );
  };

  const apply = async () => {
    if (!layer || busy) return;
    setBusy(true);
    try {
      await runWithProgress({ label: 'Perspective', detail: 'Distorting layer…', percent: null }, () => {
        const quad = corners.map((p) => ({ x: p.x * layer.width, y: p.y * layer.height })) as Quad;
        applyPerspectiveToLayer(layer, quad);
      });
      const state = useEditorStore.getState();
      useEditorStore.setState({ layers: [...state.layers] });
      state.pushHistory(`Perspective ${layer.name}`);
      openModal(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not distort the layer.', 'error');
      setBusy(false);
    }
  };

  const changed = JSON.stringify(corners) !== JSON.stringify(rectQuad(1, 1));

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) openModal(null);
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-3"
    >
      <div
        role="dialog"
        aria-label="Perspective / Distort"
        className="bg-pea-panel border border-pea-border w-[94vw] max-w-[380px] max-h-[92vh] overflow-y-auto shadow-xl text-pea-text text-xs rounded-xs"
      >
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <span className="font-medium text-pea-bright">Perspective / Distort</span>
          <button aria-label="Close" onClick={() => openModal(null)} className="p-0.5 cursor-pointer">
            <X size={14} />
          </button>
        </div>

        <div className="p-3 space-y-2">
          {!preview ? (
            <p>{blocker}</p>
          ) : (
            <>
              <p className="text-ui-xs">
                Drag the corners. Arrow keys move a selected corner.
                {(layer?.type === 'text' || layer?.type === 'shape') &&
                  ` This ${layer.type} layer will become pixels.`}
              </p>
              <div
                ref={boxRef}
                className="relative mx-auto bg-pea-darkest max-w-full"
                style={{ width: boxWidth, aspectRatio: `${boxWidth} / ${boxHeight}` }}
              >
                <canvas ref={canvasRef} width={boxWidth} height={boxHeight} className="w-full h-full" />
                {corners.map((p, index) => (
                  <button
                    key={CORNERS[index]}
                    aria-label={`${CORNERS[index]} corner`}
                    onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
                    onPointerMove={(e) => onPointerMove(index, e)}
                    onKeyDown={(e) => onKeyDown(index, e)}
                    className="absolute w-6 h-6 -ml-3 -mt-3 rounded-full border-2 border-white bg-pea-accent/80 touch-none cursor-move"
                    style={{
                      left: `${((MARGIN + p.x * preview.width) / boxWidth) * 100}%`,
                      top: `${((MARGIN + p.y * preview.height) / boxHeight) * 100}%`,
                    }}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 px-3.5 py-2.5 bg-pea-darker border-t border-pea-border">
          <button onClick={() => setCorners(rectQuad(1, 1))} className="mr-auto px-3 py-1 hover:bg-pea-hover cursor-pointer">
            Reset
          </button>
          <button onClick={() => openModal(null)} className="px-3 py-1 hover:bg-pea-hover cursor-pointer">
            Cancel
          </button>
          <button
            onClick={() => void apply()}
            disabled={!preview || !changed || busy}
            className="px-4 py-1 bg-pea-accent text-white font-medium disabled:opacity-50 cursor-pointer"
          >
            Apply
          </button>
        </div>
      </div>
    </div>
  );
};
