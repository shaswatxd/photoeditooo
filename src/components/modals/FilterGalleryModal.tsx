import React, { useState, useRef, useEffect } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Convolution } from '../../core/filters/Convolution';
import { Adjustments } from '../../core/filters/Adjustments';
import { X, ZoomIn, ZoomOut, Maximize2, Sliders } from 'lucide-react';

type FilterType =
  | 'gaussian-blur'
  | 'box-blur'
  | 'sharpen'
  | 'high-pass'
  | 'noise'
  | 'mosaic'
  | 'edge-detect'
  | 'emboss'
  | 'solarize'
  | 'vignette';

interface FilterCategory {
  name: string;
  filters: { id: FilterType; label: string }[];
}

const CATEGORIES: FilterCategory[] = [
  {
    name: 'Blur',
    filters: [
      { id: 'gaussian-blur', label: 'Gaussian Blur' },
      { id: 'box-blur', label: 'Box Blur' },
    ],
  },
  {
    name: 'Sharpen',
    filters: [
      { id: 'sharpen', label: 'Sharpen' },
      { id: 'high-pass', label: 'High Pass' },
    ],
  },
  {
    name: 'Noise & Pixelate',
    filters: [
      { id: 'noise', label: 'Add Noise' },
      { id: 'mosaic', label: 'Pixelate / Mosaic' },
    ],
  },
  {
    name: 'Stylize & Effects',
    filters: [
      { id: 'edge-detect', label: 'Find Edges' },
      { id: 'emboss', label: 'Emboss' },
      { id: 'solarize', label: 'Solarize' },
      { id: 'vignette', label: 'Vignette' },
    ],
  },
];

export const FilterGalleryModal: React.FC = () => {
  const { modalOpen, openModal, layers, activeLayerId, pushHistory } = useEditorStore();
  const activeLayer = layers.find((l) => l.id === activeLayerId);

  const [selectedFilter, setSelectedFilter] = useState<FilterType>('gaussian-blur');
  const [params, setParams] = useState({
    blurRadius: 4,
    noiseAmount: 30,
    mosaicSize: 10,
    solarizeThreshold: 128,
    vignetteStrength: 0.6,
  });

  const [zoom, setZoom] = useState(1);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (modalOpen !== 'filter-gallery' || !activeLayer || !previewCanvasRef.current) return;

    const canvas = previewCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Use a reasonable preview size (max 480x360) preserving aspect ratio
    const aspect = activeLayer.width / activeLayer.height;
    let pw = 480;
    let ph = Math.round(pw / aspect);
    if (ph > 360) {
      ph = 360;
      pw = Math.round(ph * aspect);
    }

    canvas.width = pw;
    canvas.height = ph;

    // Draw active layer thumbnail into preview
    ctx.drawImage(activeLayer.canvas, 0, 0, pw, ph);

    try {
      const imgData = ctx.getImageData(0, 0, pw, ph);

      switch (selectedFilter) {
        case 'gaussian-blur':
          Convolution.applyGaussianBlur(imgData);
          break;
        case 'box-blur':
          Convolution.applyBoxBlur(imgData, params.blurRadius);
          break;
        case 'sharpen':
          Convolution.applySharpen(imgData);
          break;
        case 'high-pass':
          Convolution.applyHighPass(imgData);
          break;
        case 'noise':
          Convolution.applyNoise(imgData, params.noiseAmount);
          break;
        case 'mosaic':
          Convolution.applyMosaic(imgData, Math.max(2, Math.round(params.mosaicSize * (pw / activeLayer.width))));
          break;
        case 'edge-detect':
          Convolution.applyEdgeDetect(imgData);
          break;
        case 'emboss':
          Convolution.applyEmboss(imgData);
          break;
        case 'solarize':
          Adjustments.applySolarize(imgData, params.solarizeThreshold);
          break;
        case 'vignette':
          Convolution.applyVignette(imgData, params.vignetteStrength);
          break;
      }

      ctx.putImageData(imgData, 0, 0);
    } catch {
      // Fallback
    }
  }, [modalOpen, activeLayer, selectedFilter, params]);

  if (modalOpen !== 'filter-gallery') return null;

  const handleApply = () => {
    if (!activeLayer || activeLayer.locked) {
      openModal(null);
      return;
    }

    const ctx = activeLayer.ctx;
    try {
      const imgData = ctx.getImageData(0, 0, activeLayer.width, activeLayer.height);

      switch (selectedFilter) {
        case 'gaussian-blur':
          Convolution.applyGaussianBlur(imgData);
          break;
        case 'box-blur':
          Convolution.applyBoxBlur(imgData, params.blurRadius);
          break;
        case 'sharpen':
          Convolution.applySharpen(imgData);
          break;
        case 'high-pass':
          Convolution.applyHighPass(imgData);
          break;
        case 'noise':
          Convolution.applyNoise(imgData, params.noiseAmount);
          break;
        case 'mosaic':
          Convolution.applyMosaic(imgData, params.mosaicSize);
          break;
        case 'edge-detect':
          Convolution.applyEdgeDetect(imgData);
          break;
        case 'emboss':
          Convolution.applyEmboss(imgData);
          break;
        case 'solarize':
          Adjustments.applySolarize(imgData, params.solarizeThreshold);
          break;
        case 'vignette':
          Convolution.applyVignette(imgData, params.vignetteStrength);
          break;
      }

      ctx.putImageData(imgData, 0, 0);
      useEditorStore.setState({ layers: [...layers] });
      pushHistory(`Filter Gallery (${selectedFilter})`);
    } catch (e) {
      console.error('Filter execution failed:', e);
    }

    openModal(null);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs select-none">
      <div className="bg-pea-panel border border-pea-border shadow-2xl rounded-sm w-[760px] max-w-[95vw] flex flex-col text-pea-text overflow-hidden">
        {/* Header */}
        <div className="h-9 px-3 bg-pea-darker border-b border-pea-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Sliders size={14} className="text-pea-accent" />
            <span className="text-xs font-semibold text-pea-bright tracking-wide">
              Filter Gallery
            </span>
          </div>
          <button
            onClick={() => openModal(null)}
            className="text-pea-text/60 hover:text-pea-bright p-1"
          >
            <X size={15} />
          </button>
        </div>

        {/* Modal Body: Left Preview, Right Filters & Parameters */}
        <div className="flex flex-1 h-[440px] overflow-hidden">
          {/* Left: Interactive Preview Canvas */}
          <div className="flex-1 bg-pea-darkest flex flex-col items-center justify-center relative p-3 border-r border-pea-border">
            <div className="overflow-auto max-w-full max-h-full flex items-center justify-center">
              <canvas
                ref={previewCanvasRef}
                style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                className="shadow-lg border border-pea-border bg-pea-darker transition-transform duration-100"
              />
            </div>

            {/* Preview Toolbar */}
            <div className="absolute bottom-2 left-2 flex items-center space-x-1 bg-pea-darker/90 border border-pea-border px-2 py-0.5 rounded text-[11px]">
              <button
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                className="hover:text-pea-bright p-0.5"
                title="Zoom Out"
              >
                <ZoomOut size={12} />
              </button>
              <span className="font-mono text-pea-bright px-1">{Math.round(zoom * 100)}%</span>
              <button
                onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                className="hover:text-pea-bright p-0.5"
                title="Zoom In"
              >
                <ZoomIn size={12} />
              </button>
              <button
                onClick={() => setZoom(1)}
                className="hover:text-pea-bright p-0.5 ml-1 border-l border-pea-border/50 pl-1.5"
                title="Actual Pixels (100%)"
              >
                <Maximize2 size={11} />
              </button>
            </div>
          </div>

          {/* Right: Category List & Parameter Sliders */}
          <div className="w-72 flex flex-col bg-pea-panel">
            {/* Filter Categories Accordion */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {CATEGORIES.map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="text-[11px] font-bold text-pea-bright/80 uppercase tracking-wider pb-0.5 border-b border-pea-border/40">
                    {cat.name}
                  </div>
                  <div className="grid grid-cols-2 gap-1 pt-1">
                    {cat.filters.map((f) => {
                      const isSel = selectedFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          onClick={() => setSelectedFilter(f.id)}
                          className={`px-2 py-1.5 text-xs text-left rounded-xs transition-colors truncate border ${
                            isSel
                              ? 'bg-pea-accent/20 border-pea-accent text-pea-bright font-medium'
                              : 'bg-pea-darker border-pea-border/50 hover:bg-pea-hover text-pea-text'
                          }`}
                        >
                          {f.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}

              {/* Dynamic Parameter Sliders */}
              <div className="pt-2 border-t border-pea-border/60 space-y-2.5">
                <div className="text-[11px] font-bold text-pea-bright/80 uppercase tracking-wider">
                  Parameters
                </div>

                {selectedFilter === 'box-blur' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Radius:</span>
                      <span className="font-mono text-pea-bright">{params.blurRadius} px</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={20}
                      value={params.blurRadius}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, blurRadius: Number(e.target.value) }))
                      }
                      className="accent-pea-accent cursor-pointer"
                    />
                  </label>
                )}

                {selectedFilter === 'noise' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Amount:</span>
                      <span className="font-mono text-pea-bright">{params.noiseAmount}</span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={100}
                      value={params.noiseAmount}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, noiseAmount: Number(e.target.value) }))
                      }
                      className="accent-pea-accent cursor-pointer"
                    />
                  </label>
                )}

                {selectedFilter === 'mosaic' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Cell Size:</span>
                      <span className="font-mono text-pea-bright">{params.mosaicSize} px</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={50}
                      value={params.mosaicSize}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, mosaicSize: Number(e.target.value) }))
                      }
                      className="accent-pea-accent cursor-pointer"
                    />
                  </label>
                )}

                {selectedFilter === 'solarize' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Threshold:</span>
                      <span className="font-mono text-pea-bright">{params.solarizeThreshold}</span>
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={240}
                      value={params.solarizeThreshold}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, solarizeThreshold: Number(e.target.value) }))
                      }
                      className="accent-pea-accent cursor-pointer"
                    />
                  </label>
                )}

                {selectedFilter === 'vignette' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Strength:</span>
                      <span className="font-mono text-pea-bright">
                        {Math.round(params.vignetteStrength * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1.0}
                      step={0.05}
                      value={params.vignetteStrength}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, vignetteStrength: Number(e.target.value) }))
                      }
                      className="accent-pea-accent cursor-pointer"
                    />
                  </label>
                )}

                {(selectedFilter === 'gaussian-blur' ||
                  selectedFilter === 'sharpen' ||
                  selectedFilter === 'high-pass' ||
                  selectedFilter === 'edge-detect' ||
                  selectedFilter === 'emboss') && (
                  <p className="text-[11px] text-pea-text/50 italic">
                    Preset convolution matrix optimized for crisp studio output.
                  </p>
                )}
              </div>
            </div>

            {/* Modal Footer Controls */}
            <div className="p-3 bg-pea-darker border-t border-pea-border flex items-center justify-end space-x-2">
              <button
                onClick={() => openModal(null)}
                className="px-3 py-1 bg-pea-hover hover:bg-pea-hover/80 text-pea-text text-xs rounded-xs"
              >
                Cancel
              </button>
              <button
                onClick={handleApply}
                className="px-3 py-1 bg-pea-accent hover:bg-pea-accent/90 text-white font-medium text-xs rounded-xs shadow-xs"
              >
                Apply Filter
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
