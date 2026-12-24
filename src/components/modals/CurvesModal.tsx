import { putWithinSelection } from '../../core/filters/putWithinSelection';
import {
  CurvePoint,
  insertOrSelectCurvePoint,
  moveCurvePoint,
  nudgeCurvePoint,
} from '../../core/filters/levelsAndCurvesMath';
import { previewDocked } from '../ui';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { recordPixelEdit } from '../../store/pixelEdits';
import { Adjustments } from '../../core/filters/Adjustments';
import { ModalNumberInput } from '../common/ModalNumberInput';
import { X, Check, RotateCcw, Trash2 } from 'lucide-react';

type CurveChannel = 'rgb' | 'r' | 'g' | 'b';

/** Inner inset (in 512px backing coordinates) so endpoint handles at 0 and 255 never clip at the border. */
const CURVE_PAD = 16;

const DEFAULT_CHANNEL_POINTS = (): CurvePoint[] => [
  { x: 0, y: 0 },
  { x: 255, y: 255 },
];

function resolveAccentChannels(): [number, number, number] {
  if (typeof window === 'undefined' || typeof getComputedStyle !== 'function') {
    return [255, 255, 255];
  }
  const raw = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim();
  const parts = raw.split(/\s+/).map(Number);
  if (parts.length === 3 && parts.every((n) => Number.isFinite(n))) {
    return [parts[0], parts[1], parts[2]];
  }
  return [255, 255, 255];
}

export const CurvesModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();
  const [channel, setChannel] = useState<CurveChannel>('rgb');
  const [points, setPoints] = useState<Record<CurveChannel, CurvePoint[]>>({
    rgb: DEFAULT_CHANNEL_POINTS(),
    r: DEFAULT_CHANNEL_POINTS(),
    g: DEFAULT_CHANNEL_POINTS(),
    b: DEFAULT_CHANNEL_POINTS(),
  });

  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState(true);

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const origDataRef = useRef<ImageData | null>(null);
  const histogramRef = useRef<{
    r: Uint32Array;
    g: Uint32Array;
    b: Uint32Array;
    luminance: Uint32Array;
    maxCount: number;
  } | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Initialize original data snapshot & histogram
  useEffect(() => {
    const layer = useEditorStore.getState().layers.find((l) => l.id === activeLayerId);
    if (modalOpen === 'curves' && layer) {
      setChannel('rgb');
      setPoints({
        rgb: DEFAULT_CHANNEL_POINTS(),
        r: DEFAULT_CHANNEL_POINTS(),
        g: DEFAULT_CHANNEL_POINTS(),
        b: DEFAULT_CHANNEL_POINTS(),
      });
      setSelectedPointIdx(null);
      setIsDragging(false);
      setPreview(true);

      const orig = layer.ctx.getImageData(0, 0, layer.width, layer.height);
      const copy = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
      origDataRef.current = copy;
      histogramRef.current = Adjustments.computeHistogram(copy);
    } else {
      origDataRef.current = null;
      histogramRef.current = null;
    }
  }, [modalOpen, activeLayerId]);

  // Draw 256x256 Curves Grid, Background Histogram, & Spline on 2x retina canvas
  const drawCurvesPlane = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const innerW = w - CURVE_PAD * 2;
    const innerH = h - CURVE_PAD * 2;
    const toCanvasX = (val: number) => CURVE_PAD + (val / 255) * innerW;
    const toCanvasY = (val: number) => CURVE_PAD + (1 - val / 255) * innerH;

    ctx.clearRect(0, 0, w, h);

    // Background canvas tone
    ctx.fillStyle = '#080808';
    ctx.fillRect(0, 0, w, h);

    // Subtle background histogram for the selected channel
    const hist = histogramRef.current;
    if (hist) {
      const bins =
        channel === 'r'
          ? hist.r
          : channel === 'g'
          ? hist.g
          : channel === 'b'
          ? hist.b
          : hist.luminance;
      let max = 1;
      for (let i = 0; i < 256; i++) {
        if (bins[i] > max) max = bins[i];
      }

      ctx.fillStyle =
        channel === 'r'
          ? 'rgba(239, 68, 68, 0.16)'
          : channel === 'g'
          ? 'rgba(34, 197, 94, 0.16)'
          : channel === 'b'
          ? 'rgba(59, 130, 246, 0.16)'
          : 'rgba(226, 232, 240, 0.12)';
      ctx.beginPath();
      ctx.moveTo(toCanvasX(0), toCanvasY(0));
      for (let i = 0; i < 256; i++) {
        const hx = toCanvasX(i);
        const normalized = Math.log1p(bins[i]) / Math.log1p(max);
        const barH = Math.min(innerH, normalized * innerH * 0.85);
        ctx.lineTo(hx, CURVE_PAD + innerH - barH);
      }
      ctx.lineTo(toCanvasX(255), toCanvasY(0));
      ctx.closePath();
      ctx.fill();
    }

    // Outer frame & 4x4 quarter grid aligned to [0..255]
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = 1;
    ctx.strokeRect(CURVE_PAD, CURVE_PAD, innerW, innerH);
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      const gx = CURVE_PAD + (i / 4) * innerW;
      const gy = CURVE_PAD + (i / 4) * innerH;
      ctx.moveTo(gx, CURVE_PAD);
      ctx.lineTo(gx, CURVE_PAD + innerH);
      ctx.moveTo(CURVE_PAD, gy);
      ctx.lineTo(CURVE_PAD + innerW, gy);
    }
    ctx.stroke();

    // 45 degree reference baseline
    ctx.strokeStyle = '#3d3d3d';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([6, 6]);
    ctx.beginPath();
    ctx.moveTo(toCanvasX(0), toCanvasY(0));
    ctx.lineTo(toCanvasX(255), toCanvasY(255));
    ctx.stroke();
    ctx.setLineDash([]);

    const [ar, ag, ab] = resolveAccentChannels();
    const channelColor =
      channel === 'r'
        ? '#ef4444'
        : channel === 'g'
        ? '#22c55e'
        : channel === 'b'
        ? '#3b82f6'
        : `rgb(${ar}, ${ag}, ${ab})`;
    const channelGlow =
      channel === 'r'
        ? 'rgba(239, 68, 68, 0.28)'
        : channel === 'g'
        ? 'rgba(34, 197, 94, 0.28)'
        : channel === 'b'
        ? 'rgba(59, 130, 246, 0.28)'
        : `rgba(${ar}, ${ag}, ${ab}, 0.28)`;

    // Curve spline
    const activePoints = points[channel];
    const lut = Adjustments.createCurveLut(activePoints);

    ctx.strokeStyle = channelColor;
    ctx.lineWidth = 3.5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(toCanvasX(0), toCanvasY(lut[0]));

    for (let x = 1; x < 256; x++) {
      ctx.lineTo(toCanvasX(x), toCanvasY(lut[x]));
    }
    ctx.stroke();

    // Control point handles
    for (let i = 0; i < activePoints.length; i++) {
      const p = activePoints[i];
      const px = toCanvasX(p.x);
      const py = toCanvasY(p.y);
      const isSelected = i === selectedPointIdx;

      if (isSelected) {
        ctx.fillStyle = channelGlow;
        ctx.beginPath();
        ctx.arc(px, py, 16, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = isSelected ? '#ffffff' : channelColor;
      ctx.strokeStyle = isSelected ? channelColor : '#ffffff';
      ctx.lineWidth = 3;

      ctx.beginPath();
      ctx.arc(px, py, isSelected ? 10 : 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [points, channel, selectedPointIdx]);

  useEffect(() => {
    if (modalOpen === 'curves') {
      drawCurvesPlane();
    }
  }, [modalOpen, drawCurvesPlane]);

  const applyCurrentCurves = useCallback(() => {
    if (!activeLayer || !origDataRef.current) return;
    const orig = origDataRef.current;
    const working = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);

    const masterLut = Adjustments.createCurveLut(points.rgb);
    const rLut = Adjustments.createCurveLut(points.r);
    const gLut = Adjustments.createCurveLut(points.g);
    const bLut = Adjustments.createCurveLut(points.b);

    Adjustments.applyCurves(working, masterLut, rLut, gLut, bLut);
    putWithinSelection(activeLayer, orig, working);
    activeLayer.invalidateRenderCache?.();
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
  }, [activeLayer, points]);

  // Live real-time preview
  useEffect(() => {
    if (!activeLayer || !origDataRef.current || modalOpen !== 'curves') return;

    if (!preview) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      activeLayer.invalidateRenderCache?.();
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
      return;
    }

    applyCurrentCurves();
  }, [preview, activeLayer, modalOpen, applyCurrentCurves]);

  const clientToCurveCoords = (clientX: number, clientY: number): CurvePoint => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
    const padX = (CURVE_PAD / canvas.width) * rect.width;
    const padY = (CURVE_PAD / canvas.height) * rect.height;
    const innerW = Math.max(1, rect.width - padX * 2);
    const innerH = Math.max(1, rect.height - padY * 2);
    const cx = Math.max(0, Math.min(255, Math.round(((clientX - rect.left - padX) / innerW) * 255)));
    const cy = Math.max(0, Math.min(255, Math.round((1 - (clientY - rect.top - padY) / innerH) * 255)));
    return { x: cx, y: cy };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return;
    e.preventDefault();
    e.currentTarget.focus();
    const { x: cx, y: cy } = clientToCurveCoords(e.clientX, e.clientY);
    const res = insertOrSelectCurvePoint(points[channel], cx, cy, 14);
    if (res.points !== points[channel]) {
      setPoints((prev) => ({ ...prev, [channel]: res.points }));
    }
    setSelectedPointIdx(res.selectedIndex);
    setIsDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging || selectedPointIdx === null) return;
    const { x: cx, y: cy } = clientToCurveCoords(e.clientX, e.clientY);

    setPoints((prev) => {
      const moved = moveCurvePoint(prev[channel], selectedPointIdx, cx, cy);
      return { ...prev, [channel]: moved.points };
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const deleteInteriorPoint = useCallback(
    (index: number | null) => {
      if (index === null) return;
      const list = points[channel];
      if (index <= 0 || index >= list.length - 1) return;
      const next = list.filter((_, i) => i !== index);
      setPoints((prev) => ({ ...prev, [channel]: next }));
      setSelectedPointIdx(Math.min(index, next.length - 1));
    },
    [points, channel]
  );

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const { x: cx, y: cy } = clientToCurveCoords(e.clientX, e.clientY);
    const list = points[channel];
    for (let i = 1; i < list.length - 1; i++) {
      if (Math.hypot(list[i].x - cx, list[i].y - cy) <= 14) {
        deleteInteriorPoint(i);
        return;
      }
    }
  };

  const handleCanvasKeyDown = (e: React.KeyboardEvent<HTMLCanvasElement>) => {
    const list = points[channel];
    const step = e.shiftKey ? 10 : 1;

    if (e.key === 'Delete' || e.key === 'Backspace') {
      if (selectedPointIdx !== null && selectedPointIdx > 0 && selectedPointIdx < list.length - 1) {
        e.preventDefault();
        e.stopPropagation();
        deleteInteriorPoint(selectedPointIdx);
      }
      return;
    }

    let dx = 0;
    let dy = 0;
    if (e.key === 'ArrowLeft') dx = -step;
    else if (e.key === 'ArrowRight') dx = step;
    else if (e.key === 'ArrowUp') dy = step;
    else if (e.key === 'ArrowDown') dy = -step;
    else return;

    e.preventDefault();
    e.stopPropagation();

    const targetIdx = selectedPointIdx ?? (list.length > 2 ? 1 : 0);
    if (selectedPointIdx === null) {
      setSelectedPointIdx(targetIdx);
    }
    setPoints((prev) => {
      const nudged = nudgeCurvePoint(prev[channel], targetIdx, dx, dy);
      return { ...prev, [channel]: nudged.points };
    });
  };

  const handleCancel = useCallback(() => {
    if (activeLayer && origDataRef.current) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      activeLayer.invalidateRenderCache?.();
      useEditorStore.setState({ layers: [...layers] });
    }
    openModal(null);
  }, [activeLayer, layers, openModal]);

  const handleApply = useCallback(() => {
    if (!activeLayer) return;
    if (!preview) applyCurrentCurves();
    pushHistory('Apply curves');
    recordPixelEdit({ kind: 'curves', points }, 'Curves');
    origDataRef.current = null;
    openModal(null);
  }, [points, activeLayer, preview, applyCurrentCurves, pushHistory, openModal]);

  const handleReset = () => {
    setPoints((prev) => ({
      ...prev,
      [channel]: DEFAULT_CHANNEL_POINTS(),
    }));
    setSelectedPointIdx(null);
  };

  // Keyboard navigation: Escape to cancel, Enter to commit
  useEffect(() => {
    if (modalOpen !== 'curves') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleCancel();
      } else if (e.key === 'Enter') {
        const target = e.target as HTMLElement | null;
        if (target && (target.closest('button') || target.tagName === 'SELECT')) return;
        e.preventDefault();
        handleApply();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, handleCancel, handleApply]);

  if (modalOpen !== 'curves') return null;

  const currentPoints = points[channel];
  const curPoint = selectedPointIdx !== null ? currentPoints[selectedPointIdx] : null;
  const isInteriorSelected =
    selectedPointIdx !== null && selectedPointIdx > 0 && selectedPointIdx < currentPoints.length - 1;
  const minPointX = isInteriorSelected ? Math.max(1, currentPoints[selectedPointIdx - 1].x + 1) : 0;
  const maxPointX = isInteriorSelected ? Math.min(254, currentPoints[selectedPointIdx + 1].x - 1) : 255;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget && !previewDocked()) handleCancel();
      }}
      className="preview-dock fixed inset-0 z-modal flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 select-none animate-backdrop-enter"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Curves"
        className="bg-pea-panel border border-pea-border w-[92vw] max-w-[420px] max-h-[92dvh] overflow-y-auto shadow-2xl text-pea-text text-xs rounded-xs animate-fade-in"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <span className="font-semibold text-pea-bright text-xs">Curves</span>
          <button
            type="button"
            aria-label="Close"
            onClick={handleCancel}
            className="text-pea-text hover:text-pea-bright p-0.5 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-4 space-y-3">
          {/* Channel selector & Reset */}
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-1.5">
              <span className="text-ui-xs text-pea-text/80">Channel:</span>
              <select
                aria-label="Channel"
                value={channel}
                onChange={(e) => {
                  setChannel(e.target.value as CurveChannel);
                  setSelectedPointIdx(null);
                }}
                className="bg-pea-darkest border border-pea-border text-pea-bright px-2 py-0.5 text-xs focus:outline-hidden"
              >
                <option value="rgb">RGB (Composite)</option>
                <option value="r">Red</option>
                <option value="g">Green</option>
                <option value="b">Blue</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleReset}
              className="px-2 py-0.5 bg-pea-darker border border-pea-border hover:bg-pea-hover text-pea-bright rounded-2xs text-ui-xs inline-flex items-center space-x-1 cursor-pointer"
            >
              <RotateCcw size={10} />
              <span>Reset</span>
            </button>
          </div>

          {/* Interactive 256x256 Coordinate Plane (2x HiDPI canvas) */}
          <div className="flex justify-center">
            <div className="border border-pea-border rounded-xs overflow-hidden shadow-inner">
              <canvas
                ref={canvasRef}
                width={512}
                height={512}
                tabIndex={0}
                role="application"
                aria-label="Tone curve editor. Click to add a point, drag or use arrow keys to adjust, Delete to remove selected point."
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onContextMenu={handleContextMenu}
                onKeyDown={handleCanvasKeyDown}
                className="w-64 h-64 sm:w-[272px] sm:h-[272px] cursor-crosshair block touch-none focus:outline-hidden"
              />
            </div>
          </div>

          {/* Point Input/Output Coordinates */}
          <div className="flex items-center justify-between gap-2 bg-pea-darkest px-3 py-1.5 border border-pea-border rounded-xs text-ui-xs">
            {curPoint && selectedPointIdx !== null ? (
              <>
                <div className="flex items-center gap-1.5">
                  <span className="text-pea-text/80">Input:</span>
                  {isInteriorSelected ? (
                    <ModalNumberInput
                      value={curPoint.x}
                      min={minPointX}
                      max={maxPointX}
                      ariaLabel="Selected point input value"
                      onCommit={(nx) =>
                        setPoints((prev) => ({
                          ...prev,
                          [channel]: moveCurvePoint(prev[channel], selectedPointIdx, nx, curPoint.y).points,
                        }))
                      }
                      className="w-14 sm:w-12"
                    />
                  ) : (
                    <span className="font-mono text-pea-bright w-12 text-center">{curPoint.x}</span>
                  )}
                </div>

                <div className="flex items-center gap-1.5">
                  <span className="text-pea-text/80">Output:</span>
                  <ModalNumberInput
                    value={curPoint.y}
                    min={0}
                    max={255}
                    ariaLabel="Selected point output value"
                    onCommit={(ny) =>
                      setPoints((prev) => ({
                        ...prev,
                        [channel]: moveCurvePoint(prev[channel], selectedPointIdx, curPoint.x, ny).points,
                      }))
                    }
                    className="w-14 sm:w-12"
                  />
                </div>

                <button
                  type="button"
                  disabled={!isInteriorSelected}
                  onClick={() => deleteInteriorPoint(selectedPointIdx)}
                  title={isInteriorSelected ? 'Delete selected point (Del)' : 'Endpoints cannot be deleted'}
                  aria-label="Delete selected control point"
                  className="p-1 rounded-2xs text-pea-text hover:text-pea-bright hover:bg-pea-hover disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                >
                  <Trash2 size={12} />
                </button>
              </>
            ) : (
              <span className="text-pea-muted w-full text-center py-0.5">
                Click curve to add a point, or select a handle to edit
              </span>
            )}
          </div>

          {/* Live Preview Toggle */}
          <label className="flex items-center gap-2 text-ui-xs cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={preview}
              onChange={(e) => setPreview(e.target.checked)}
              className="accent-pea-accent rounded-xs"
            />
            <span>Preview changes on canvas</span>
          </label>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-2 px-3.5 py-2.5 bg-pea-darker border-t border-pea-border">
          <button type="button" onClick={handleCancel} className="dlg-btn">
            Cancel
          </button>
          <button type="button" onClick={handleApply} className="dlg-btn dlg-btn-primary">
            <Check size={13} />
            <span>Apply</span>
          </button>
        </div>
      </div>
    </div>
  );
};
