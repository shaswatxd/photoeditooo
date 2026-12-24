import React, { useState, useRef, useEffect, useEffectEvent } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { recordPixelEdit } from '../../store/pixelEdits';
import {
  applyFilterToPixels,
  FilterId,
  FilterParams,
} from '../../core/workers/filterJob';
import { limitToSelection } from '../../core/filters/limitToSelection';
import { filterRunner } from '../../core/workers/FilterRunner';
import { runWithProgress } from '../../store/useProgressStore';
import { notify } from '../common/ToastContainer';
import { X, ZoomIn, ZoomOut, Maximize2, Sliders, Loader2 } from 'lucide-react';

import { EscapeToCancel } from '../common/EscapeToCancel';
interface FilterCategory {
  name: string;
  filters: { id: FilterId; label: string }[];
}

const CATEGORIES: FilterCategory[] = [
  {
    name: 'Blur',
    filters: [
      { id: 'gaussian-blur', label: 'Gaussian blur' },
      { id: 'box-blur', label: 'Box blur' },
      { id: 'motion-blur', label: 'Motion blur' },
      { id: 'surface-blur', label: 'Surface blur' },
      { id: 'lens-blur', label: 'Lens blur' },
      { id: 'radial-blur', label: 'Radial blur' },
    ],
  },
  {
    name: 'Sharpen',
    filters: [
      { id: 'sharpen', label: 'Sharpen' },
      { id: 'unsharp-mask', label: 'Unsharp mask' },
      { id: 'high-pass', label: 'High pass' },
    ],
  },
  {
    name: 'Noise and restoration',
    filters: [
      { id: 'median', label: 'Median' },
      { id: 'reduce-noise', label: 'Reduce noise' },
      { id: 'dust-scratches', label: 'Dust & scratches' },
      { id: 'noise', label: 'Add noise' },
      { id: 'film-grain', label: 'Film grain' },
      { id: 'mosaic', label: 'Pixelate / mosaic' },
      { id: 'posterize', label: 'Posterize' },
    ],
  },
  {
    name: 'Stylize and lens',
    filters: [
      { id: 'glow', label: 'Glow / bloom' },
      { id: 'chromatic-aberration', label: 'Chromatic aberration' },
      { id: 'lens-distortion', label: 'Lens distortion' },
      { id: 'edge-detect', label: 'Find edges' },
      { id: 'emboss', label: 'Emboss' },
      { id: 'solarize', label: 'Solarize' },
      { id: 'vignette', label: 'Vignette' },
    ],
  },
];

export const FilterGalleryModal: React.FC = () => {
  const modalOpen = useEditorStore((state) => state.modalOpen);
  const openModal = useEditorStore((state) => state.openModal);
  const layers = useEditorStore((state) => state.layers);
  const activeLayerId = useEditorStore((state) => state.activeLayerId);
  const pushHistory = useEditorStore((state) => state.pushHistory);
  const addSmartFilter = useEditorStore((state) => state.addSmartFilter);
  const updateSmartFilter = useEditorStore((state) => state.updateSmartFilter);
  const smartFilterEdit = useEditorStore((state) => state.smartFilterEdit);

  const activeLayer = layers.find((l) => l.id === activeLayerId);

  const [selectedFilter, setSelectedFilter] = useState<FilterId>(
    () => useEditorStore.getState().filterGalleryPreset?.filter ?? 'gaussian-blur'
  );
  const [params, setParams] = useState<FilterParams>(() => ({
    gaussianRadius: 5,
    blurRadius: 4,
    motionAngle: 0,
    motionDistance: 12,
    noiseAmount: 30,
    mosaicSize: 10,
    posterizeLevels: 4,
    solarizeThreshold: 128,
    vignetteStrength: 0.6,
    surfaceThreshold: 25,
    lensBrightness: 0,
    radialMode: 'spin',
    radialAmount: 10,
    unsharpAmount: 100,
    unsharpThreshold: 0,
    dustThreshold: 15,
    filmGrainAmount: 20,
    glowIntensity: 0.5,
    glowThreshold: 160,
    aberrationShiftX: 4,
    aberrationShiftY: 0,
    distortionAmount: 20,
    ...useEditorStore.getState().filterGalleryPreset?.params,
  }));

  const [zoom, setZoom] = useState(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 0.5 : 1
  );
  const [isApplying, setIsApplying] = useState(false);
  const [applyError, setApplyError] = useState<string | null>(null);
  const [lastDuration, setLastDuration] = useState<number | null>(null);
  const [asSmartFilter, setAsSmartFilter] = useState(false);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  // Editing an existing smart filter: open on its filter and its parameters so
  // Apply changes the stack entry instead of stacking a second copy.
  const editingFilter =
    smartFilterEdit && activeLayer && smartFilterEdit.layerId === activeLayer.id
      ? activeLayer.filters.find((filter) => filter.id === smartFilterEdit.filterId) ?? null
      : null;

  // Seed the controls from the stack entry being edited. Kept out of the effect's
  // dependencies so later edits to that entry do not overwrite the user's changes.
  const seedFromEditingFilter = useEffectEvent(() => {
    if (!editingFilter) return;
    const known = CATEGORIES.some((group) =>
      group.filters.some((entry) => entry.id === editingFilter.filter)
    );
    if (known) setSelectedFilter(editingFilter.filter as FilterId);
    setParams((previous) => ({ ...previous, ...(editingFilter.params as FilterParams) }));
    setAsSmartFilter(true);
  });

  // Re-seed only when the gallery opens or a different stack entry is opened.
  const editingFilterId = editingFilter?.id ?? null;
  useEffect(() => {
    if (modalOpen !== 'filter-gallery' || !editingFilterId) return;
    seedFromEditingFilter();
  }, [modalOpen, editingFilterId]);

  useEffect(() => {
    if (modalOpen !== 'filter-gallery') {
      setApplyError(null);
      setLastDuration(null);
      return;
    }
    if (!activeLayer || !previewCanvasRef.current) return;

    const canvas = previewCanvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Preview is computed at a reduced size so slider drags stay responsive;
    // Apply always runs at full resolution.
    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      const aspect = activeLayer.width / activeLayer.height;
      let pw = 480;
      let ph = Math.round(pw / aspect);
      if (ph > 360) {
        ph = 360;
        pw = Math.round(ph * aspect);
      }

      canvas.width = Math.max(1, pw);
      canvas.height = Math.max(1, ph);

      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(activeLayer.canvas, 0, 0, canvas.width, canvas.height);

      try {
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const scale = canvas.width / Math.max(1, activeLayer.width);
        const scaledParams: FilterParams = {
          ...params,
          mosaicSize: Math.max(2, Math.round((params.mosaicSize ?? 10) * scale)),
          // Sizes are in photo pixels, so they shrink with the preview too.
          gaussianRadius: (params.gaussianRadius ?? 5) * scale,
          blurRadius: Math.max(1, (params.blurRadius ?? 4) * scale),
          motionDistance: Math.max(1, (params.motionDistance ?? 12) * scale),
          aberrationShiftX: (params.aberrationShiftX ?? 4) * scale,
          aberrationShiftY: (params.aberrationShiftY ?? 0) * scale,
        };
        applyFilterToPixels(
          imgData.data,
          canvas.width,
          canvas.height,
          selectedFilter,
          scaledParams
        );
        ctx.putImageData(imgData, 0, 0);
      } catch {
        // Fallback: keep the unfiltered thumbnail
      }
    }, 40);

    return () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
    };
  }, [modalOpen, activeLayer, selectedFilter, params]);

  if (modalOpen !== 'filter-gallery') return null;

  const handleApply = async () => {
    if (!activeLayer || activeLayer.locked || isApplying) return;

    // Non-destructive path: record the filter on the layer and let the
    // compositor run it, so it can be disabled or removed later.
    if (asSmartFilter) {
      if (editingFilter) {
        updateSmartFilter(
          activeLayer.id,
          editingFilter.id,
          params as Record<string, number | undefined>
        );
        notify(`${editingFilter.name ?? editingFilter.filter} updated`, 'success');
        openModal(null);
        return;
      }

      const added = addSmartFilter(
        activeLayer.id,
        selectedFilter,
        params as Record<string, number | undefined>
      );
      if (added) {
        notify(
          `${selectedFilter.replace(/-/g, ' ')} added as a smart filter`,
          'success'
        );
        openModal(null);
      } else {
        setApplyError('Could not add the smart filter to this layer.');
      }
      return;
    }

    setIsApplying(true);
    setApplyError(null);

    const filterLabel = selectedFilter
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

    try {
      const result = await runWithProgress(
        {
          label: `Applying ${filterLabel}`,
          detail: 'Reading full-resolution layer…',
          percent: 20,
          cancellable: true,
          onCancel: () => filterRunner.cancel(),
          completeDetail: `${filterLabel} applied`,
        },
        async ({ report, reportAndYield }) => {
          const width = activeLayer.width;
          const height = activeLayer.height;
          const imgData = activeLayer.ctx.getImageData(0, 0, width, height);

          await reportAndYield(
            48,
            filterRunner.isWorkerEnabled()
              ? 'Processing filter in background worker…'
              : 'Processing filter…'
          );

          const runResult = await filterRunner.run(imgData.data, width, height, {
            kind: 'filter',
            filter: selectedFilter,
            params,
          });

          report(90, 'Updating layer pixels…');
          const output = new ImageData(new Uint8ClampedArray(runResult.pixels), width, height);
          const { selectionMask, document: doc } = useEditorStore.getState();
          if (selectionMask.hasSelection()) {
            // Read again: the buffer handed to the worker is no longer usable.
            const before = activeLayer.ctx.getImageData(0, 0, width, height).data;
            const mask = selectionMask.getMaskData(doc.width, doc.height);
            limitToSelection(before, output.data, activeLayer, mask, doc.width, doc.height);
          }
          activeLayer.ctx.putImageData(output, 0, 0);
          activeLayer.invalidateRenderCache();

          useEditorStore.setState({ layers: [...useEditorStore.getState().layers] });
          pushHistory(`Filter gallery (${selectedFilter})`);
          recordPixelEdit({ kind: 'filter', filter: selectedFilter, params }, filterLabel);
          return runResult;
        }
      );

      setLastDuration(result.durationMs);
      notify(
        `${selectedFilter.replace(/-/g, ' ')} applied in ${result.durationMs} ms${
          result.usedGpu ? ' on the graphics chip' : result.usedWorker ? '' : ' (main thread fallback)'
        }`,
        'success'
      );
      openModal(null);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'Filter cancelled') {
        setApplyError('Cancelled. The layer was not modified.');
      } else {
        setApplyError(msg || 'The filter could not be applied.');
        notify(`Filter failed: ${msg || 'Unknown error'}`, 'error');
      }
    } finally {
      setIsApplying(false);
    }
  };

  const handleCancel = () => {
    if (isApplying) {
      filterRunner.cancel();
      setIsApplying(false);
      setApplyError('Cancelled. The layer was not modified.');
      return;
    }
    openModal(null);
  };

  return (
    <div
      onClick={(e) => {
        if (e.target === e.currentTarget) handleCancel();
      }}
      className="fixed inset-0 z-modal flex items-center justify-center bg-black/60 backdrop-blur-xs p-3 select-none animate-backdrop-enter"
    >
      <EscapeToCancel onEscape={handleCancel} />
      <div role="dialog" aria-modal="true" aria-label="Filter gallery" className="bg-pea-panel border border-pea-border shadow-2xl rounded-sm w-[760px] max-w-[95vw] max-h-[92dvh] md:h-[540px] flex flex-col text-pea-text overflow-hidden">
        {/* Header */}
        <div className="h-9 px-3 bg-pea-darker border-b border-pea-border flex items-center justify-between">
          <div className="flex items-center space-x-2">
            <Sliders size={14} className="text-pea-accent" />
            <span className="text-xs font-semibold text-pea-bright ">
              Filter gallery
            </span>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Close filter gallery"
            className="text-pea-text/60 hover:text-pea-bright p-1 cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>

        {/* Modal Body: Left Preview, Right Filters & Parameters */}
        <div className="flex flex-1 min-h-0 flex-col md:flex-row overflow-hidden">
          {/* Left: Interactive Preview Canvas */}
          <div className="h-52 md:h-auto md:flex-1 md:shrink md:min-w-0 shrink-0 bg-pea-darkest flex flex-col items-center justify-center relative p-3 border-b md:border-b-0 md:border-r border-pea-border">
            <div className="overflow-auto max-w-full max-h-full flex items-center justify-center">
              <canvas
                ref={previewCanvasRef}
                style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
                className="max-w-full shadow-lg border border-pea-border bg-pea-darker transition-transform duration-100"
              />
            </div>

            {/* Preview Toolbar */}
            <div className="absolute bottom-2 left-2 flex items-center space-x-1 bg-pea-darker/90 border border-pea-border px-2 py-0.5 rounded text-ui-xs">
              <button
                onClick={() => setZoom((z) => Math.max(0.5, z - 0.25))}
                className="hover:text-pea-bright p-0.5"
                title="Zoom out"
              >
                <ZoomOut size={12} />
              </button>
              <span className="font-mono text-pea-bright px-1">{Math.round(zoom * 100)}%</span>
              <button
                onClick={() => setZoom((z) => Math.min(2.5, z + 0.25))}
                className="hover:text-pea-bright p-0.5"
                title="Zoom in"
              >
                <ZoomIn size={12} />
              </button>
              <button
                onClick={() => setZoom(1)}
                className="hover:text-pea-bright p-0.5 ml-1 border-l border-pea-border/50 pl-1.5"
                title="Actual pixels (100%)"
              >
                <Maximize2 size={11} />
              </button>
            </div>
          </div>

          {/* Right: Category List & Parameter Sliders */}
          <div className="w-full md:w-72 flex flex-col flex-1 md:flex-none min-h-0 bg-pea-panel">
            {/* Filter Categories Accordion */}
            <div className="flex-1 overflow-y-auto p-3 space-y-3">
              {CATEGORIES.map((cat) => (
                <div key={cat.name} className="space-y-1">
                  <div className="text-ui-xs font-bold text-pea-bright/80 pb-0.5 border-b border-pea-border/40">
                    {cat.name}
                  </div>
                  <div className="grid grid-cols-2 gap-1 pt-1">
                    {cat.filters.map((f) => {
                      const isSel = selectedFilter === f.id;
                      return (
                        <button
                          key={f.id}
                          onClick={() => setSelectedFilter(f.id)}
                          disabled={isApplying}
                          className={`px-2 py-1.5 text-xs text-left rounded-xs transition-colors truncate border disabled:opacity-50 ${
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
                <div className="text-ui-xs font-bold text-pea-bright/80">
                  Parameters
                </div>

                {selectedFilter === 'gaussian-blur' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Radius:</span>
                      <span className="font-mono text-pea-bright">{params.gaussianRadius} px</span>
                    </div>
                    {/* Squared, so small radii get most of the slider. */}
                    <input
                      type="range"
                      min={7}
                      max={100}
                      value={Math.sqrt((params.gaussianRadius ?? 5) * 100)}
                      aria-valuetext={`${params.gaussianRadius} px`}
                      onChange={(e) => {
                        const r = Number(e.target.value) ** 2 / 100;
                        setParams((p) => ({ ...p, gaussianRadius: r < 10 ? Math.round(r * 10) / 10 : Math.round(r) }));
                      }}
                      className="accent-pea-accent cursor-pointer"
                    />
                  </label>
                )}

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

                {selectedFilter === 'motion-blur' && (
                  <>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Distance:</span>
                        <span className="font-mono text-pea-bright">
                          {params.motionDistance} px
                        </span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={60}
                        value={params.motionDistance}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, motionDistance: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Angle:</span>
                        <span className="font-mono text-pea-bright">{params.motionAngle}°</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={360}
                        value={params.motionAngle}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, motionAngle: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                  </>
                )}

                {selectedFilter === 'surface-blur' && (
                  <>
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
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Threshold:</span>
                        <span className="font-mono text-pea-bright">{params.surfaceThreshold}</span>
                      </div>
                      <input
                        type="range"
                        min={5}
                        max={100}
                        value={params.surfaceThreshold}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, surfaceThreshold: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                  </>
                )}

                {selectedFilter === 'lens-blur' && (
                  <>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Radius:</span>
                        <span className="font-mono text-pea-bright">{params.blurRadius} px</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={25}
                        value={params.blurRadius}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, blurRadius: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Highlight boost:</span>
                        <span className="font-mono text-pea-bright">{params.lensBrightness}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={100}
                        value={params.lensBrightness}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, lensBrightness: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                  </>
                )}

                {selectedFilter === 'radial-blur' && (
                  <>
                    <div className="flex items-center space-x-2 text-xs">
                      <span className="text-pea-text/80">Mode:</span>
                      <button
                        type="button"
                        onClick={() => setParams((p) => ({ ...p, radialMode: 'spin' }))}
                        className={`px-2 py-0.5 rounded text-ui-xs ${
                          params.radialMode !== 'zoom'
                            ? 'bg-pea-accent text-pea-onAccent'
                            : 'bg-pea-darker border border-pea-border text-pea-text'
                        }`}
                      >
                        Spin
                      </button>
                      <button
                        type="button"
                        onClick={() => setParams((p) => ({ ...p, radialMode: 'zoom' }))}
                        className={`px-2 py-0.5 rounded text-ui-xs ${
                          params.radialMode === 'zoom'
                            ? 'bg-pea-accent text-pea-onAccent'
                            : 'bg-pea-darker border border-pea-border text-pea-text'
                        }`}
                      >
                        Zoom
                      </button>
                    </div>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Amount:</span>
                        <span className="font-mono text-pea-bright">{params.radialAmount}</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={40}
                        value={params.radialAmount}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, radialAmount: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                  </>
                )}

                {selectedFilter === 'unsharp-mask' && (
                  <>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Radius:</span>
                        <span className="font-mono text-pea-bright">{params.blurRadius} px</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={10}
                        value={params.blurRadius}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, blurRadius: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Amount:</span>
                        <span className="font-mono text-pea-bright">{params.unsharpAmount}%</span>
                      </div>
                      <input
                        type="range"
                        min={20}
                        max={300}
                        value={params.unsharpAmount}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, unsharpAmount: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Threshold:</span>
                        <span className="font-mono text-pea-bright">{params.unsharpThreshold}</span>
                      </div>
                      <input
                        type="range"
                        min={0}
                        max={50}
                        value={params.unsharpThreshold}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, unsharpThreshold: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                  </>
                )}

                {selectedFilter === 'median' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Radius:</span>
                      <span className="font-mono text-pea-bright">{params.blurRadius} px</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={params.blurRadius}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, blurRadius: Number(e.target.value) }))
                      }
                      className="accent-pea-accent cursor-pointer"
                    />
                  </label>
                )}

                {selectedFilter === 'reduce-noise' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Strength:</span>
                      <span className="font-mono text-pea-bright">{params.noiseAmount}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={20}
                      value={params.noiseAmount}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, noiseAmount: Number(e.target.value) }))
                      }
                      className="accent-pea-accent cursor-pointer"
                    />
                  </label>
                )}

                {selectedFilter === 'dust-scratches' && (
                  <>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Radius:</span>
                        <span className="font-mono text-pea-bright">{params.blurRadius} px</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={5}
                        value={params.blurRadius}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, blurRadius: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Threshold:</span>
                        <span className="font-mono text-pea-bright">{params.dustThreshold}</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={100}
                        value={params.dustThreshold}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, dustThreshold: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                  </>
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

                {selectedFilter === 'film-grain' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Amount:</span>
                      <span className="font-mono text-pea-bright">{params.filmGrainAmount}</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={100}
                      value={params.filmGrainAmount}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, filmGrainAmount: Number(e.target.value) }))
                      }
                      className="accent-pea-accent cursor-pointer"
                    />
                  </label>
                )}

                {selectedFilter === 'mosaic' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Cell size:</span>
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

                {selectedFilter === 'posterize' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Levels:</span>
                      <span className="font-mono text-pea-bright">{params.posterizeLevels}</span>
                    </div>
                    <input
                      type="range"
                      min={2}
                      max={32}
                      value={params.posterizeLevels}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, posterizeLevels: Number(e.target.value) }))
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
                        {Math.round((params.vignetteStrength ?? 0) * 100)}%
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

                {selectedFilter === 'glow' && (
                  <>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Radius:</span>
                        <span className="font-mono text-pea-bright">{params.blurRadius} px</span>
                      </div>
                      <input
                        type="range"
                        min={1}
                        max={25}
                        value={params.blurRadius}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, blurRadius: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Intensity:</span>
                        <span className="font-mono text-pea-bright">{params.glowIntensity}</span>
                      </div>
                      <input
                        type="range"
                        min={0.1}
                        max={1.5}
                        step={0.05}
                        value={params.glowIntensity}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, glowIntensity: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Threshold:</span>
                        <span className="font-mono text-pea-bright">{params.glowThreshold}</span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={240}
                        value={params.glowThreshold}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, glowThreshold: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                  </>
                )}

                {selectedFilter === 'chromatic-aberration' && (
                  <>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Shift X:</span>
                        <span className="font-mono text-pea-bright">{params.aberrationShiftX} px</span>
                      </div>
                      <input
                        type="range"
                        min={-20}
                        max={20}
                        value={params.aberrationShiftX}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, aberrationShiftX: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                    <label className="flex flex-col space-y-1 text-xs">
                      <div className="flex justify-between">
                        <span>Shift Y:</span>
                        <span className="font-mono text-pea-bright">{params.aberrationShiftY} px</span>
                      </div>
                      <input
                        type="range"
                        min={-20}
                        max={20}
                        value={params.aberrationShiftY}
                        onChange={(e) =>
                          setParams((p) => ({ ...p, aberrationShiftY: Number(e.target.value) }))
                        }
                        className="accent-pea-accent cursor-pointer"
                      />
                    </label>
                  </>
                )}

                {selectedFilter === 'lens-distortion' && (
                  <label className="flex flex-col space-y-1 text-xs">
                    <div className="flex justify-between">
                      <span>Distortion amount:</span>
                      <span className="font-mono text-pea-bright">{params.distortionAmount}</span>
                    </div>
                    <input
                      type="range"
                      min={-100}
                      max={100}
                      value={params.distortionAmount}
                      onChange={(e) =>
                        setParams((p) => ({ ...p, distortionAmount: Number(e.target.value) }))
                      }
                      className="accent-pea-accent cursor-pointer"
                    />
                  </label>
                )}

                {(selectedFilter === 'sharpen' ||
                  selectedFilter === 'high-pass' ||
                  selectedFilter === 'edge-detect' ||
                  selectedFilter === 'emboss') && (
                  <p className="text-ui-xs text-pea-text/50 italic">
                    This filter has no settings.
                  </p>
                )}

                {lastDuration !== null && (
                  <p className="text-ui-xs text-emerald-300/80 font-mono">
                    Last apply: {lastDuration} ms
                  </p>
                )}
                {applyError && (
                  <p role="alert" className="text-ui-xs text-red-300 bg-red-950/40 border border-red-900/60 rounded-xs px-2 py-1.5">
                    {applyError}
                  </p>
                )}
              </div>
            </div>

            {/* Modal Footer Controls */}
            <div className="p-3 bg-pea-darker border-t border-pea-border flex items-center justify-between">
              <label className="flex items-center space-x-2 text-ui-xs text-pea-muted cursor-pointer">
                <input
                  type="checkbox"
                  checked={asSmartFilter}
                  onChange={(e) => setAsSmartFilter(e.target.checked)}
                  className="accent-pea-accent cursor-pointer"
                />
                <span title="Keep the filter editable: you can change or remove it later from the Layers panel">Keep editable</span>
              </label>
              <div className="flex items-center space-x-2">
                <button
                  onClick={handleCancel}
                  className="dlg-btn"
                >
                  {isApplying ? 'Cancel' : 'Close'}
                </button>
                <button
                  onClick={() => void handleApply()}
                  disabled={isApplying || !activeLayer || activeLayer.locked}
                  className="dlg-btn dlg-btn-primary"
                >
                  {isApplying && <Loader2 size={12} className="animate-spin" />}
                  <span>{isApplying ? 'Applying…' : asSmartFilter ? (editingFilter ? 'Update smart filter' : 'Add as smart filter') : 'Apply filter'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
