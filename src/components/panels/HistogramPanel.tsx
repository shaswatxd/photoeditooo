import React, { useRef, useEffect, useState, useMemo } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Adjustments } from '../../core/filters/Adjustments';
import { Compositor } from '../../core/Compositor';
import { createCanvas } from '../../utils/canvasHelper';
import { Layers } from 'lucide-react';

type ChannelMode = 'rgb' | 'r' | 'g' | 'b' | 'lum';
type ScopeMode = 'document' | 'layer';

export const HistogramPanel: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layers = useEditorStore((state) => state.layers);
  const activeLayerId = useEditorStore((state) => state.activeLayerId);
  const documentState = useEditorStore((state) => state.document);
  const hasDocument = useEditorStore((state) => state.hasDocument);

  const [channel, setChannel] = useState<ChannelMode>('rgb');
  const [scope, setScope] = useState<ScopeMode>('document');

  // Find active layer
  const activeLayer = layers.find((l) => l.id === activeLayerId);

  // Compute histogram data from canvas
  const stats = useMemo(() => {
    if (!hasDocument) return null;

    let targetCanvas: HTMLCanvasElement | null = null;
    let tempComp: HTMLCanvasElement | null = null;
    let downsampleCanvas: HTMLCanvasElement | null = null;
    let width = 0;
    let height = 0;

    if (scope === 'layer' && activeLayer) {
      targetCanvas = activeLayer.canvas;
      width = activeLayer.width;
      height = activeLayer.height;
    } else if (layers.length > 0) {
      // Document composite
      tempComp = createCanvas(documentState.width, documentState.height);
      const tempCtx = tempComp.getContext('2d');
      if (tempCtx) {
        Compositor.compositeLayers(layers, tempCtx, documentState.width, documentState.height);
        targetCanvas = tempComp;
        width = documentState.width;
        height = documentState.height;
      }
    }

    if (!targetCanvas || width <= 0 || height <= 0) {
      if (tempComp) {
        tempComp.width = 0;
        tempComp.height = 0;
      }
      return null;
    }

    try {
      const ctx = targetCanvas.getContext('2d');
      if (!ctx) return null;

      // Downsample slightly for ultra-fast live statistics if canvas is huge (> 1000px)
      const maxDim = 800;
      let sampleCanvas = targetCanvas;
      let sw = width;
      let sh = height;

      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        sw = Math.max(1, Math.round(width * scale));
        sh = Math.max(1, Math.round(height * scale));
        downsampleCanvas = document.createElement('canvas');
        downsampleCanvas.width = sw;
        downsampleCanvas.height = sh;
        const tempCtx = downsampleCanvas.getContext('2d');
        if (tempCtx) {
          tempCtx.drawImage(targetCanvas, 0, 0, sw, sh);
          sampleCanvas = downsampleCanvas;
        }
      }

      const sctx = sampleCanvas.getContext('2d');
      if (!sctx) return null;
      const imgData = sctx.getImageData(0, 0, sw, sh);
      const hist = Adjustments.computeHistogram(imgData);

      // Compute statistics based on luminance channel
      const totalPixels = sw * sh;
      let sum = 0;
      let shadowClipped = 0;
      let highlightClipped = 0;

      for (let i = 0; i < 256; i++) {
        sum += i * hist.luminance[i];
        if (i < 5) shadowClipped += hist.luminance[i];
        if (i > 250) highlightClipped += hist.luminance[i];
      }

      const mean = totalPixels > 0 ? sum / totalPixels : 0;

      // Variance & StdDev
      let varianceSum = 0;
      for (let i = 0; i < 256; i++) {
        varianceSum += Math.pow(i - mean, 2) * hist.luminance[i];
      }
      const stdDev = totalPixels > 0 ? Math.sqrt(varianceSum / totalPixels) : 0;

      // Median
      let countSoFar = 0;
      let median = 128;
      const halfCount = totalPixels / 2;
      for (let i = 0; i < 256; i++) {
        countSoFar += hist.luminance[i];
        if (countSoFar >= halfCount) {
          median = i;
          break;
        }
      }

      return {
        r: hist.r,
        g: hist.g,
        b: hist.b,
        lum: hist.luminance,
        mean: Math.round(mean * 10) / 10,
        stdDev: Math.round(stdDev * 10) / 10,
        median,
        totalPixels: width * height,
        shadowPercent: totalPixels > 0 ? (shadowClipped / totalPixels) * 100 : 0,
        highlightPercent: totalPixels > 0 ? (highlightClipped / totalPixels) * 100 : 0,
      };
    } catch {
      return null;
    } finally {
      if (downsampleCanvas) {
        downsampleCanvas.width = 0;
        downsampleCanvas.height = 0;
      }
      if (tempComp) {
        tempComp.width = 0;
        tempComp.height = 0;
      }
    }
  }, [layers, documentState.width, documentState.height, hasDocument, scope, activeLayer]);

  // Render histogram curve to canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // Clear background
    ctx.fillStyle = '#080808';
    ctx.fillRect(0, 0, w, h);

    // Draw horizontal grid lines
    ctx.strokeStyle = '#333333';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.25);
    ctx.lineTo(w, h * 0.25);
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.moveTo(0, h * 0.75);
    ctx.lineTo(w, h * 0.75);
    ctx.stroke();

    if (!stats) {
      ctx.fillStyle = '#666';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No image data', w / 2, h / 2);
      return;
    }

    // Helper to draw a single channel
    const drawChannelCurve = (
      data: Uint32Array,
      strokeColor: string,
      fillColor: string,
      maxVal: number
    ) => {
      ctx.beginPath();
      ctx.moveTo(0, h);

      for (let i = 0; i < 256; i++) {
        const x = (i / 255) * w;
        const normalized = maxVal > 0 ? Math.min(1, data[i] / maxVal) : 0;
        // Use logarithmic / square root compression for high dynamic range peaks
        const curveVal = Math.pow(normalized, 0.75);
        const y = h - curveVal * (h - 4);
        ctx.lineTo(x, y);
      }

      ctx.lineTo(w, h);
      ctx.closePath();

      ctx.fillStyle = fillColor;
      ctx.fill();

      ctx.strokeStyle = strokeColor;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    };

    // Calculate max frequency
    const getMax = (arr: Uint32Array) => {
      let m = 1;
      // Skip extreme clipping peaks for normalization if they are outliers
      for (let i = 2; i < 254; i++) {
        if (arr[i] > m) m = arr[i];
      }
      return m;
    };

    if (channel === 'rgb') {
      const maxL = Math.max(getMax(stats.r), getMax(stats.g), getMax(stats.b));
      ctx.globalCompositeOperation = 'screen';
      drawChannelCurve(stats.r, '#ef4444', 'rgba(239, 68, 68, 0.35)', maxL);
      drawChannelCurve(stats.g, '#22c55e', 'rgba(34, 197, 94, 0.35)', maxL);
      drawChannelCurve(stats.b, '#3b82f6', 'rgba(59, 130, 246, 0.35)', maxL);
      ctx.globalCompositeOperation = 'source-over';
    } else if (channel === 'r') {
      drawChannelCurve(stats.r, '#ef4444', 'rgba(239, 68, 68, 0.4)', getMax(stats.r));
    } else if (channel === 'g') {
      drawChannelCurve(stats.g, '#22c55e', 'rgba(34, 197, 94, 0.4)', getMax(stats.g));
    } else if (channel === 'b') {
      drawChannelCurve(stats.b, '#3b82f6', 'rgba(59, 130, 246, 0.4)', getMax(stats.b));
    } else {
      drawChannelCurve(stats.lum, '#cbd5e1', 'rgba(203, 213, 225, 0.35)', getMax(stats.lum));
    }
  }, [stats, channel]);

  return (
    <div className="flex flex-col h-full bg-pea-panel text-pea-text p-2 select-none overflow-y-auto space-y-2">
      {/* Controls: Channel toggle & Scope toggle */}
      <div className="flex items-center justify-between text-ui-xs">
        {/* Channel selection */}
        <div className="flex items-center space-x-1 bg-pea-darkest p-0.5 rounded border border-pea-border">
          <button
            onClick={() => setChannel('rgb')}
            className={`px-1.5 py-0.5 rounded font-mono ${
              channel === 'rgb' ? 'bg-pea-accent text-pea-onAccent font-bold' : 'text-pea-text/70 hover:text-pea-bright'
            }`}
          >
            RGB
          </button>
          <button
            onClick={() => setChannel('r')}
            className={`px-1.5 py-0.5 rounded font-mono ${
              channel === 'r' ? 'bg-red-600 text-white font-bold' : 'text-red-400 hover:text-red-300'
            }`}
          >
            R
          </button>
          <button
            onClick={() => setChannel('g')}
            className={`px-1.5 py-0.5 rounded font-mono ${
              channel === 'g' ? 'bg-emerald-600 text-pea-onAccent font-bold' : 'text-emerald-400 hover:text-emerald-300'
            }`}
          >
            G
          </button>
          <button
            onClick={() => setChannel('b')}
            className={`px-1.5 py-0.5 rounded font-mono ${
              channel === 'b' ? 'bg-pea-accent text-pea-onAccent font-bold' : 'text-blue-400 hover:text-blue-300'
            }`}
          >
            B
          </button>
          <button
            onClick={() => setChannel('lum')}
            className={`px-1.5 py-0.5 rounded font-mono ${
              channel === 'lum' ? 'bg-neutral-600 text-white font-bold' : 'text-pea-text/70 hover:text-pea-bright'
            }`}
          >
            Lum
          </button>
        </div>

        {/* Scope selection */}
        <button
          onClick={() => setScope(scope === 'document' ? 'layer' : 'document')}
          className="flex items-center space-x-1 text-ui-xs px-1.5 py-0.5 rounded bg-pea-darker border border-pea-border hover:bg-pea-hover text-pea-bright"
          title="Toggle between full composite and active layer"
        >
          <Layers size={10} />
          <span>{scope === 'document' ? 'Composite' : 'Layer'}</span>
        </button>
      </div>

      {/* Histogram Graph Canvas */}
      <div className="relative border border-pea-border rounded-xs overflow-hidden bg-pea-darkest shadow-inner">
        <canvas
          ref={canvasRef}
          width={240}
          height={88}
          className="w-full h-22 block"
        />

        {/* Clipping Alerts overlay */}
        {stats && (
          <div className="absolute top-1 right-1.5 flex items-center space-x-1 text-ui-xs">
            {stats.shadowPercent > 1.0 && (
              <span
                className="bg-blue-950/80 text-blue-300 border border-blue-800 px-1 rounded text-ui-xs flex items-center space-x-0.5"
                title={`Shadow clipping: ${stats.shadowPercent.toFixed(1)}%`}
              >
                <span>Clip &#9664;</span>
              </span>
            )}
            {stats.highlightPercent > 1.0 && (
              <span
                className="bg-red-950/80 text-red-300 border border-red-800 px-1 rounded text-ui-xs flex items-center space-x-0.5"
                title={`Highlight clipping: ${stats.highlightPercent.toFixed(1)}%`}
              >
                <span>Clip &#9654;</span>
              </span>
            )}
          </div>
        )}
      </div>

      {/* Statistics readout */}
      {stats ? (
        <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-ui-xs bg-pea-darker p-1.5 rounded border border-pea-border/50 font-mono">
          <div className="flex justify-between">
            <span className="text-pea-text/60">Mean:</span>
            <span className="text-pea-bright font-semibold">{stats.mean}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-pea-text/60">StdDev:</span>
            <span className="text-pea-bright">{stats.stdDev}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-pea-text/60">Median:</span>
            <span className="text-pea-bright">{stats.median}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-pea-text/60">Pixels:</span>
            <span className="text-pea-bright">{(stats.totalPixels / 1000).toFixed(0)}k</span>
          </div>
          <div className="flex justify-between col-span-2 pt-0.5 border-t border-pea-border/40 text-ui-xs">
            <span className="text-pea-text/50">Shadows: {stats.shadowPercent.toFixed(1)}%</span>
            <span className="text-pea-text/50">Highlights: {stats.highlightPercent.toFixed(1)}%</span>
          </div>
        </div>
      ) : (
        <div className="text-ui-xs text-pea-text/40 text-center py-2 italic">
          Open an image to inspect tonal distribution
        </div>
      )}
    </div>
  );
};
