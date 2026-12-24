import { putWithinSelection } from '../../core/filters/putWithinSelection';
import {
  LEVELS_MAX_GAMMA,
  LEVELS_MIN_GAMMA,
  InputLevelsHandle,
  OutputLevelsHandle,
  clampByteLevel,
  clampGamma,
  gammaToInputPos,
  inputPosToGamma,
  pickInputLevelsHandle,
  pickOutputLevelsHandle,
  stepGammaByDirection,
} from '../../core/filters/levelsAndCurvesMath';
import { previewDocked } from '../ui';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { recordPixelEdit } from '../../store/pixelEdits';
import { Adjustments } from '../../core/filters/Adjustments';
import { ModalNumberInput } from '../common/ModalNumberInput';
import { X, Check, RotateCcw } from 'lucide-react';

interface TriangleHandleProps {
  handleRef?: React.RefObject<HTMLDivElement | null>;
  percent: number;
  fill: string;
  stroke: string;
  active: boolean;
  ariaLabel: string;
  ariaValueMin: number;
  ariaValueMax: number;
  ariaValueNow: number;
  ariaValueText: string;
  zIndexClass?: string;
  onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  onDoubleClick: () => void;
}

const TriangleHandle: React.FC<TriangleHandleProps> = ({
  handleRef,
  percent,
  fill,
  stroke,
  active,
  ariaLabel,
  ariaValueMin,
  ariaValueMax,
  ariaValueNow,
  ariaValueText,
  zIndexClass = 'z-10',
  onKeyDown,
  onDoubleClick,
}) => (
  <div
    ref={handleRef}
    role="slider"
    tabIndex={0}
    aria-label={ariaLabel}
    aria-valuemin={ariaValueMin}
    aria-valuemax={ariaValueMax}
    aria-valuenow={ariaValueNow}
    aria-valuetext={ariaValueText}
    onKeyDown={onKeyDown}
    onDoubleClick={onDoubleClick}
    style={{ left: `${Math.max(0, Math.min(100, percent))}%` }}
    className={`absolute top-0 -translate-x-1/2 w-6 h-6 flex items-start justify-center cursor-ew-resize rounded-xs touch-none ${
      active ? 'z-30' : zIndexClass
    }`}
  >
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      aria-hidden="true"
      className={`transition-transform duration-75 ${active ? 'scale-115' : 'hover:scale-110'}`}
    >
      <polygon
        points="7,1 12.5,12.5 1.5,12.5"
        fill={fill}
        stroke={active ? '#ebe1cd' : stroke}
        strokeWidth={active ? 1.8 : 1.3}
        strokeLinejoin="round"
      />
    </svg>
  </div>
);

type DragTarget = InputLevelsHandle | OutputLevelsHandle;

export const LevelsModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();
  const [inBlack, setInBlack] = useState(0);
  const [inGamma, setInGamma] = useState(1.0);
  const [inWhite, setInWhite] = useState(255);
  const [outBlack, setOutBlack] = useState(0);
  const [outWhite, setOutWhite] = useState(255);
  const [preview, setPreview] = useState(true);
  const [activeDrag, setActiveDrag] = useState<DragTarget | null>(null);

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
  const inputTrackRef = useRef<HTMLDivElement>(null);
  const outputTrackRef = useRef<HTMLDivElement>(null);
  const blackHandleRef = useRef<HTMLDivElement>(null);
  const gammaHandleRef = useRef<HTMLDivElement>(null);
  const whiteHandleRef = useRef<HTMLDivElement>(null);
  const outBlackHandleRef = useRef<HTMLDivElement>(null);
  const outWhiteHandleRef = useRef<HTMLDivElement>(null);

  // Initialize and compute histogram when modal opens
  useEffect(() => {
    const layer = useEditorStore.getState().layers.find((l) => l.id === activeLayerId);
    if (modalOpen === 'levels' && layer) {
      setInBlack(0);
      setInGamma(1.0);
      setInWhite(255);
      setOutBlack(0);
      setOutWhite(255);
      setPreview(true);
      setActiveDrag(null);

      const orig = layer.ctx.getImageData(0, 0, layer.width, layer.height);
      const copy = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
      origDataRef.current = copy;

      histogramRef.current = Adjustments.computeHistogram(copy);
    } else {
      origDataRef.current = null;
      histogramRef.current = null;
    }
  }, [modalOpen, activeLayerId]);

  // Draw 256-bin histogram on 2x crisp canvas
  const drawHistogram = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas || !histogramRef.current) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#080808';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = '#4a4640';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 1; i < 4; i++) {
      const gx = (i / 4) * w;
      const gy = (i / 4) * h;
      ctx.moveTo(gx, 0);
      ctx.lineTo(gx, h);
      ctx.moveTo(0, gy);
      ctx.lineTo(w, gy);
    }
    ctx.stroke();

    const hist = histogramRef.current;
    const max = hist.maxCount || 1;

    ctx.fillStyle = 'rgba(226, 232, 240, 0.30)';
    ctx.strokeStyle = 'rgba(244, 245, 251, 0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(0, h);

    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * w;
      const count = hist.luminance[i];
      const normalized = Math.log1p(count) / Math.log1p(max);
      const barH = Math.min(h, normalized * h * 0.92);
      ctx.lineTo(x, h - barH);
    }

    ctx.lineTo(w, h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Subtle dimmed clip regions outside [inBlack, inWhite]
    const xBlack = (inBlack / 255) * w;
    const xWhite = (inWhite / 255) * w;
    const xMid = (gammaToInputPos(inBlack, inGamma, inWhite) / 255) * w;

    ctx.fillStyle = 'rgba(11, 12, 19, 0.55)';
    if (xBlack > 0) ctx.fillRect(0, 0, xBlack, h);
    if (xWhite < w) ctx.fillRect(xWhite, 0, w - xWhite, h);

    // Alignment guide lines synced to the 3 handles below
    ctx.strokeStyle = 'rgba(172, 178, 199, 0.45)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(xMid, 0);
    ctx.lineTo(xMid, h);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = 'rgba(244, 245, 251, 0.55)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(xBlack, 0);
    ctx.lineTo(xBlack, h);
    ctx.moveTo(xWhite, 0);
    ctx.lineTo(xWhite, h);
    ctx.stroke();
  }, [inBlack, inGamma, inWhite]);

  useEffect(() => {
    if (modalOpen === 'levels') {
      drawHistogram();
    }
  }, [modalOpen, drawHistogram]);

  const applyCurrentLevels = useCallback(() => {
    if (!activeLayer || !origDataRef.current) return;
    const orig = origDataRef.current;
    const working = new ImageData(new Uint8ClampedArray(orig.data), orig.width, orig.height);
    Adjustments.applyLevels(working, inBlack, inGamma, inWhite, outBlack, outWhite);
    putWithinSelection(activeLayer, orig, working);
    activeLayer.invalidateRenderCache?.();
    useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
  }, [activeLayer, inBlack, inGamma, inWhite, outBlack, outWhite]);

  // Live real-time preview
  useEffect(() => {
    if (!activeLayer || !origDataRef.current || modalOpen !== 'levels') return;

    if (!preview) {
      activeLayer.ctx.putImageData(origDataRef.current, 0, 0);
      activeLayer.invalidateRenderCache?.();
      useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
      return;
    }

    applyCurrentLevels();
  }, [preview, activeLayer, modalOpen, applyCurrentLevels]);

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
    if (!preview) applyCurrentLevels();
    pushHistory('Apply levels');
    recordPixelEdit(
      { kind: 'data', adjustment: { type: 'levels', params: { inBlack, inGamma, inWhite, outBlack, outWhite } } },
      'Levels'
    );
    origDataRef.current = null;
    openModal(null);
  }, [activeLayer, preview, applyCurrentLevels, pushHistory, openModal, inBlack, inGamma, inWhite, outBlack, outWhite]);

  const handleReset = () => {
    setInBlack(0);
    setInGamma(1.0);
    setInWhite(255);
    setOutBlack(0);
    setOutWhite(255);
  };

  const handleAutoLevels = () => {
    if (!histogramRef.current) return;
    const hist = histogramRef.current;
    let total = 0;
    for (let i = 0; i < 256; i++) total += hist.luminance[i];
    const lowThreshold = total * 0.01;
    const highThreshold = total * 0.99;

    let acc = 0;
    let autoBlack = 0;
    for (let i = 0; i < 256; i++) {
      acc += hist.luminance[i];
      if (acc >= lowThreshold) {
        autoBlack = i;
        break;
      }
    }

    acc = 0;
    let autoWhite = 255;
    for (let i = 0; i < 256; i++) {
      acc += hist.luminance[i];
      if (acc >= highThreshold) {
        autoWhite = i;
        break;
      }
    }

    setInBlack(autoBlack);
    setInWhite(Math.max(autoBlack + 10, autoWhite));
    setInGamma(1.0);
  };

  const clientXTo255 = (trackEl: HTMLElement | null, clientX: number): number => {
    if (!trackEl) return 0;
    const rect = trackEl.getBoundingClientRect();
    if (rect.width <= 0) return 0;
    return Math.max(0, Math.min(255, ((clientX - rect.left) / rect.width) * 255));
  };

  const applyDragPosition = (target: DragTarget, pos255: number) => {
    if (target === 'black') {
      setInBlack(clampByteLevel(pos255, 0, inWhite - 1));
    } else if (target === 'white') {
      setInWhite(clampByteLevel(pos255, inBlack + 1, 255));
    } else if (target === 'gamma') {
      setInGamma(inputPosToGamma(pos255, inBlack, inWhite));
    } else if (target === 'outBlack') {
      setOutBlack(clampByteLevel(pos255, 0, 255));
    } else {
      setOutWhite(clampByteLevel(pos255, 0, 255));
    }
  };

  const focusHandle = (target: DragTarget) => {
    const map: Record<DragTarget, React.RefObject<HTMLDivElement | null>> = {
      black: blackHandleRef,
      gamma: gammaHandleRef,
      white: whiteHandleRef,
      outBlack: outBlackHandleRef,
      outWhite: outWhiteHandleRef,
    };
    map[target].current?.focus();
  };

  const startDrag = (
    e: React.PointerEvent<HTMLDivElement>,
    trackEl: HTMLDivElement | null,
    target: DragTarget
  ) => {
    e.preventDefault();
    focusHandle(target);
    setActiveDrag(target);
    try {
      trackEl?.setPointerCapture(e.pointerId);
    } catch {}
    applyDragPosition(target, clientXTo255(trackEl, e.clientX));
  };

  const handleInputTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pos = clientXTo255(inputTrackRef.current, e.clientX);
    const chosen = pickInputLevelsHandle(pos, inBlack, inGamma, inWhite);
    startDrag(e, inputTrackRef.current, chosen);
  };

  const handleOutputTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const pos = clientXTo255(outputTrackRef.current, e.clientX);
    const chosen = pickOutputLevelsHandle(pos, outBlack, outWhite);
    startDrag(e, outputTrackRef.current, chosen);
  };

  const handleTrackPointerMove = (
    e: React.PointerEvent<HTMLDivElement>,
    trackEl: HTMLDivElement | null,
    allowed: DragTarget[]
  ) => {
    if (!activeDrag || !allowed.includes(activeDrag)) return;
    applyDragPosition(activeDrag, clientXTo255(trackEl, e.clientX));
  };

  const stopDrag = () => {
    setActiveDrag(null);
  };

  const handleSliderKeyDown = (e: React.KeyboardEvent<HTMLDivElement>, target: DragTarget) => {
    const step = e.shiftKey ? 10 : 1;
    let handled = true;

    if (target === 'gamma') {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
        setInGamma(stepGammaByDirection(inGamma, -1, e.shiftKey));
      } else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
        setInGamma(stepGammaByDirection(inGamma, 1, e.shiftKey));
      } else if (e.key === 'Home') {
        setInGamma(LEVELS_MAX_GAMMA);
      } else if (e.key === 'End') {
        setInGamma(LEVELS_MIN_GAMMA);
      } else if (e.key === '0') {
        setInGamma(1.0);
      } else {
        handled = false;
      }
    } else {
      const current =
        target === 'black'
          ? inBlack
          : target === 'white'
          ? inWhite
          : target === 'outBlack'
          ? outBlack
          : outWhite;
      const min = target === 'white' ? inBlack + 1 : 0;
      const max = target === 'black' ? inWhite - 1 : 255;

      let next = current;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') next = clampByteLevel(current - step, min, max);
      else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') next = clampByteLevel(current + step, min, max);
      else if (e.key === 'Home') next = min;
      else if (e.key === 'End') next = max;
      else handled = false;

      if (handled) {
        if (target === 'black') setInBlack(next);
        else if (target === 'white') setInWhite(next);
        else if (target === 'outBlack') setOutBlack(next);
        else setOutWhite(next);
      }
    }

    if (handled) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  // Keyboard navigation: Escape to cancel, Enter to commit
  useEffect(() => {
    if (modalOpen !== 'levels') return;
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

  if (modalOpen !== 'levels') return null;

  const midPos = gammaToInputPos(inBlack, inGamma, inWhite);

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
        aria-label="Levels"
        className="bg-pea-panel border border-pea-border w-[92vw] max-w-[440px] max-h-[92dvh] overflow-y-auto shadow-2xl text-pea-text text-xs rounded-xs animate-fade-in"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-3.5 py-2 bg-pea-darker border-b border-pea-border">
          <span className="font-semibold text-pea-bright text-xs">Levels</span>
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
        <div className="p-4 space-y-4">
          {/* Histogram + 3-handle Input Levels Track */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-ui-xs text-pea-text/80">
              <span>Channel: RGB</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleAutoLevels}
                  className="px-2 py-0.5 bg-pea-darker border border-pea-border hover:bg-pea-hover text-pea-bright rounded-2xs text-ui-xs cursor-pointer"
                >
                  Auto levels
                </button>
                <button
                  type="button"
                  onClick={handleReset}
                  className="px-2 py-0.5 bg-pea-darker border border-pea-border hover:bg-pea-hover text-pea-bright rounded-2xs text-ui-xs inline-flex items-center space-x-1 cursor-pointer"
                >
                  <RotateCcw size={10} />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            <div>
              <div className="border border-pea-border rounded-t-xs overflow-hidden shadow-inner">
                <canvas
                  ref={canvasRef}
                  width={512}
                  height={176}
                  className="w-full h-[88px] block"
                />
              </div>

              {/* Unified Photoshop-style 3-handle Input Track */}
              <div className="mx-[1px] pt-1">
                <div
                  ref={inputTrackRef}
                  onPointerDown={handleInputTrackPointerDown}
                  onPointerMove={(e) => handleTrackPointerMove(e, inputTrackRef.current, ['black', 'gamma', 'white'])}
                  onPointerUp={stopDrag}
                  onPointerCancel={stopDrag}
                  className="relative h-8 cursor-pointer touch-none"
                >
                  <div
                    aria-hidden="true"
                    className="h-2 w-full rounded-2xs border border-pea-border"
                    style={{ background: 'linear-gradient(to right, #000000 0%, #808080 50%, #ffffff 100%)' }}
                  />

                  <div className="relative h-6 mt-0.5">
                    <TriangleHandle
                      handleRef={blackHandleRef}
                      percent={(inBlack / 255) * 100}
                      fill="#1c1a18"
                      stroke="#f4f5fb"
                      active={activeDrag === 'black'}
                      ariaLabel="Input black point"
                      ariaValueMin={0}
                      ariaValueMax={inWhite - 1}
                      ariaValueNow={inBlack}
                      ariaValueText={`${inBlack}`}
                      zIndexClass="z-20"
                      onKeyDown={(e) => handleSliderKeyDown(e, 'black')}
                      onDoubleClick={() => setInBlack(0)}
                    />
                    <TriangleHandle
                      handleRef={gammaHandleRef}
                      percent={(midPos / 255) * 100}
                      fill="#8a93ab"
                      stroke="#f4f5fb"
                      active={activeDrag === 'gamma'}
                      ariaLabel="Input midtones (gamma)"
                      ariaValueMin={inBlack}
                      ariaValueMax={inWhite}
                      ariaValueNow={Number(midPos.toFixed(1))}
                      ariaValueText={`Gamma ${inGamma.toFixed(2)}`}
                      zIndexClass="z-10"
                      onKeyDown={(e) => handleSliderKeyDown(e, 'gamma')}
                      onDoubleClick={() => setInGamma(1.0)}
                    />
                    <TriangleHandle
                      handleRef={whiteHandleRef}
                      percent={(inWhite / 255) * 100}
                      fill="#f4f5fb"
                      stroke="#4a4640"
                      active={activeDrag === 'white'}
                      ariaLabel="Input white point"
                      ariaValueMin={inBlack + 1}
                      ariaValueMax={255}
                      ariaValueNow={inWhite}
                      ariaValueText={`${inWhite}`}
                      zIndexClass="z-20"
                      onKeyDown={(e) => handleSliderKeyDown(e, 'white')}
                      onDoubleClick={() => setInWhite(255)}
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Numeric Input Levels Row */}
            <div className="flex items-center justify-between pt-0.5">
              <span className="text-ui-xs font-medium text-pea-bright">Input levels</span>
              <div className="flex items-center gap-2">
                <ModalNumberInput
                  value={inBlack}
                  min={0}
                  max={inWhite - 1}
                  ariaLabel="Input black value"
                  onCommit={setInBlack}
                  className="w-14 sm:w-12"
                />
                <ModalNumberInput
                  value={inGamma}
                  min={LEVELS_MIN_GAMMA}
                  max={LEVELS_MAX_GAMMA}
                  step={0.05}
                  decimals={2}
                  ariaLabel="Input gamma value"
                  onCommit={(v) => setInGamma(clampGamma(v))}
                  className="w-16 sm:w-14"
                />
                <ModalNumberInput
                  value={inWhite}
                  min={inBlack + 1}
                  max={255}
                  ariaLabel="Input white value"
                  onCommit={setInWhite}
                  className="w-14 sm:w-12"
                />
              </div>
            </div>
          </div>

          {/* Output Levels (Black-to-White gradient track with 2 handles) */}
          <div className="space-y-2 pt-3 border-t border-pea-border/50">
            <div className="flex items-center justify-between">
              <span className="text-ui-xs font-medium text-pea-bright">Output levels</span>
              <div className="flex items-center gap-2">
                <ModalNumberInput
                  value={outBlack}
                  min={0}
                  max={255}
                  ariaLabel="Output black value"
                  onCommit={setOutBlack}
                  className="w-14 sm:w-12"
                />
                <ModalNumberInput
                  value={outWhite}
                  min={0}
                  max={255}
                  ariaLabel="Output white value"
                  onCommit={setOutWhite}
                  className="w-14 sm:w-12"
                />
              </div>
            </div>

            <div className="mx-[1px]">
              <div
                ref={outputTrackRef}
                onPointerDown={handleOutputTrackPointerDown}
                onPointerMove={(e) => handleTrackPointerMove(e, outputTrackRef.current, ['outBlack', 'outWhite'])}
                onPointerUp={stopDrag}
                onPointerCancel={stopDrag}
                className="relative h-9 cursor-pointer touch-none"
              >
                <div
                  aria-hidden="true"
                  className="h-3 w-full rounded-2xs border border-pea-border"
                  style={{ background: 'linear-gradient(to right, #000000 0%, #ffffff 100%)' }}
                />

                <div className="relative h-6 mt-0.5">
                  <TriangleHandle
                    handleRef={outBlackHandleRef}
                    percent={(outBlack / 255) * 100}
                    fill="#1c1a18"
                    stroke="#f4f5fb"
                    active={activeDrag === 'outBlack'}
                    ariaLabel="Output black level"
                    ariaValueMin={0}
                    ariaValueMax={255}
                    ariaValueNow={outBlack}
                    ariaValueText={`${outBlack}`}
                    zIndexClass="z-10"
                    onKeyDown={(e) => handleSliderKeyDown(e, 'outBlack')}
                    onDoubleClick={() => setOutBlack(0)}
                  />
                  <TriangleHandle
                    handleRef={outWhiteHandleRef}
                    percent={(outWhite / 255) * 100}
                    fill="#f4f5fb"
                    stroke="#4a4640"
                    active={activeDrag === 'outWhite'}
                    ariaLabel="Output white level"
                    ariaValueMin={0}
                    ariaValueMax={255}
                    ariaValueNow={outWhite}
                    ariaValueText={`${outWhite}`}
                    zIndexClass="z-20"
                    onKeyDown={(e) => handleSliderKeyDown(e, 'outWhite')}
                    onDoubleClick={() => setOutWhite(255)}
                  />
                </div>
              </div>
            </div>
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
