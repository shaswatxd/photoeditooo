import { putWithinSelection } from '../../core/filters/putWithinSelection';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Adjustments } from '../../core/filters/Adjustments';
import { X, Check, RotateCcw } from 'lucide-react';

interface CurvePoint {
  x: number;
  y: number;
}

export const CurvesModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();
  const [channel, setChannel] = useState<'rgb' | 'r' | 'g' | 'b'>('rgb');
  const [points, setPoints] = useState<Record<string, CurvePoint[]>>({
    rgb: [
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ],
    r: [
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ],
    g: [
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ],
    b: [
      { x: 0, y: 0 },
      { x: 255, y: 255 },
    ],
  });

  const [selectedPointIdx, setSelectedPointIdx] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [preview, setPreview] = useState(true);

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const origDataRef = useRef<ImageData | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  // Initialize original data snapshot
  useEffect(() => {
    const layer = useEditorStore.getState().layers.find((l) => l.id === activeLayerId);
    if (modalOpen === 'curves' && layer) {
      setChannel('rgb');
      setPoints({
        rgb: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
        r: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
        g: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
        b: [{ x: 0, y: 0 }, { x: 255, y: 255 }],
      });
      setSelectedPointIdx(null);
      setPreview(true);

      const orig = layer.ctx.getImageData(0, 0, layer.width, layer.height);
      const copy = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
      origDataRef.current = copy;
    } else {
      origDataRef.current = null;
    }
  }, [modalOpen, activeLayerId]);

  // Draw 256x256 Curves Grid & Spline
  const drawCurvesPlane = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#14161b';
    ctx.fillRect(0, 0, w, h);

    // Grid (4x4 quarters)
    ctx.strokeStyle = '#272a34';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      const step = (i / 4) * w;
      ctx.moveTo(step, 0);
      ctx.lineTo(step, h);
      ctx.moveTo(0, step);
      ctx.lineTo(w, step);
    }
    ctx.stroke();

    // 45 degree reference baseline
    ctx.strokeStyle = '#3a3e4d';
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(w, 0);
    ctx.stroke();
    ctx.setLineDash([]);

    // Curve spline
    const activePoints = points[channel];
    const lut = Adjustments.createCurveLut(activePoints);

    ctx.strokeStyle =
      channel === 'r'
        ? '#ef4444'
        : channel === 'g'
        ? '#22c55e'
        : channel === 'b'
        ? '#3b82f6'
        : '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, h - (lut[0] / 255) * h);

    for (let x = 1; x < 256; x++) {
      const px = (x / 255) * w;
      const py = h - (lut[x] / 255) * h;
      ctx.lineTo(px, py);
    }
    ctx.stroke();

    // Control point handles
    for (let i = 0; i < activePoints.length; i++) {
      const p = activePoints[i];
      const px = (p.x / 255) * w;
      const py = h - (p.y / 255) * h;
      const isSelected = i === selectedPointIdx;

      ctx.fillStyle = isSelected ? '#ffffff' : '#0284c7';
      ctx.strokeStyle = isSelected ? '#0284c7' : '#ffffff';
      ctx.lineWidth = 2;

      ctx.beginPath();
      ctx.arc(px, py, isSelected ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }, [points, channel, selectedPointIdx]);

  useEffect(() => {
    if (modalOpen === 'curves') {
      drawCurvesPlane();
    }
  }, [modalOpen, drawCurvesPlane]);

  // Live real-time preview
  useEffect(() => {
    if (!activeLayer || !origDataRef.current || modalOpen !== 'curves') return;

    if (!preview) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
      return;
    }

    const orig = origDataRef.current;
    const working = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);

    const masterLut = Adjustments.createCurveLut(points.rgb);
    const rLut = Adjustments.createCurveLut(points.r);
    const gLut = Adjustments.createCurveLut(points.g);
    const bLut = Adjustments.createCurveLut(points.b);

    Adjustments.applyCurves(working, masterLut, rLut, gLut, bLut);

    putWithinSelection(activeLayer, origDataRef.current!, working);
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
  }, [points, preview, activeLayer, modalOpen]);

  // Pointer interactions on the Curves coordinate plane
  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = Math.max(0, Math.min(255, Math.round(((e.clientX - rect.left) / rect.width) * 255)));
    const cy = Math.max(0, Math.min(255, Math.round((1 - (e.clientY - rect.top) / rect.height) * 255)));

    const activeList = points[channel];
    // Check if clicked an existing point
    let foundIdx = -1;
    for (let i = 0; i < activeList.length; i++) {
      if (Math.hypot(activeList[i].x - cx, activeList[i].y - cy) <= 12) {
        foundIdx = i;
        break;
      }
    }

    if (foundIdx !== -1) {
      setSelectedPointIdx(foundIdx);
      setIsDragging(true);
    } else {
      // Add new control point
      const nextList = [...activeList, { x: cx, y: cy }].sort((a, b) => a.x - b.x);
      const newIdx = nextList.findIndex((p) => p.x === cx && p.y === cy);
      setPoints((prev) => ({ ...prev, [channel]: nextList }));
      setSelectedPointIdx(newIdx);
      setIsDragging(true);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDragging || selectedPointIdx === null) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cx = Math.max(0, Math.min(255, Math.round(((e.clientX - rect.left) / rect.width) * 255)));
    const cy = Math.max(0, Math.min(255, Math.round((1 - (e.clientY - rect.top) / rect.height) * 255)));

    setPoints((prev) => {
      const list = [...prev[channel]];
      // Endpoints x is locked at 0 and 255
      const isStart = selectedPointIdx === 0;
      const isEnd = selectedPointIdx === list.length - 1;

      list[selectedPointIdx] = {
        x: isStart ? 0 : isEnd ? 255 : cx,
        y: cy,
      };

      return {
        ...prev,
        [channel]: list.sort((a, b) => a.x - b.x),
      };
    });
  };

  const handlePointerUp = () => {
    setIsDragging(false);
  };

  const handleCancel = useCallback(() => {
    if (activeLayer && origDataRef.current) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      useEditorStore.setState({ layers: [...layers] });
    }
    openModal(null);
  }, [activeLayer, layers, openModal]);

  const handleApply = useCallback(() => {
    if (!activeLayer) return;
    pushHistory('Apply curves');
    origDataRef.current = null;
    openModal(null);
  }, [activeLayer, pushHistory, openModal]);

  const handleReset = () => {
    setPoints((prev) => ({
      ...prev,
      [channel]: [
        { x: 0, y: 0 },
        { x: 255, y: 255 },
      ],
    }));
    setSelectedPointIdx(null);
  };

  // Keyboard navigation: Escape to cancel, Enter to commit
  useEffect(() => {
    if (modalOpen !== 'curves') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') handleCancel();
      else if (e.key === 'Enter') handleApply();
      else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedPointIdx !== null) {
        const list = points[channel];
        if (selectedPointIdx > 0 && selectedPointIdx < list.length - 1) {
          const next = list.filter((_, i) => i !== selectedPointIdx);
          setPoints((prev) => ({ ...prev, [channel]: next }));
          setSelectedPointIdx(null);
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, handleCancel, handleApply, selectedPointIdx, points, channel]);

  if (modalOpen !== 'curves') return null;

  const currentPoints = points[channel];
  const curPoint = selectedPointIdx !== null ? currentPoints[selectedPointIdx] : null;

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/70 backdrop-blur-xs p-3 select-none"
    >
      <div className="bg-pea-panel border border-pea-border w-[92vw] max-w-[420px] max-h-[92dvh] overflow-y-auto shadow-2xl text-pea-text text-xs rounded-xs animate-fade-in">
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <span className="font-semibold text-pea-bright text-xs">Curves (Ctrl+M)</span>
          <button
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
                value={channel}
                onChange={(e) => {
                  setChannel(e.target.value as 'rgb' | 'r' | 'g' | 'b');
                  setSelectedPointIdx(null);
                }}
                className="bg-pea-darkest border border-pea-border text-pea-bright px-2 py-0.5 text-xs focus:outline-none"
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

          {/* Interactive 256x256 Coordinate Plane */}
          <div className="flex justify-center">
            <div className="border border-pea-border rounded-xs overflow-hidden shadow-inner">
              <canvas
                ref={canvasRef}
                width={256}
                height={256}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                className="cursor-crosshair block"
              />
            </div>
          </div>

          {/* Point Input Coordinates */}
          <div className="flex items-center justify-between bg-pea-darkest px-3 py-1.5 border border-pea-border font-mono text-ui-xs">
            <span>Input: {curPoint ? curPoint.x : '—'}</span>
            <span>Output: {curPoint ? curPoint.y : '—'}</span>
          </div>

          {/* Live Preview Toggle */}
          <label className="flex items-center space-x-2 text-ui-xs cursor-pointer pt-1">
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
          <button
            onClick={handleCancel}
            className="px-3.5 py-1.5 text-xs text-pea-text hover:bg-pea-hover cursor-pointer rounded-xs"
          >
            Cancel
          </button>
          <button
            onClick={handleApply}
            className="px-4 py-1.5 text-xs bg-pea-accent text-white font-medium hover:bg-pea-accentHover cursor-pointer rounded-xs flex items-center space-x-1"
          >
            <Check size={13} />
            <span>OK</span>
          </button>
        </div>
      </div>
    </div>
  );
};
