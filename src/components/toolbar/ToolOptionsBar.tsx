import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import {
  ZoomIn,
  ZoomOut,
  Maximize2,
  AlignStartVertical,
  AlignCenterVertical,
  AlignEndVertical,
  AlignStartHorizontal,
  AlignCenterHorizontal,
  AlignEndHorizontal,
  Check,
  X,
  Bold,
  Italic,
  AlignLeft,
  AlignCenter,
  AlignRight,
  Type,
  Square,
  Plus,
  Minus,
  Scan,
  Scissors,
  Columns2,
  Loader2,
  Undo2,
  Redo2,
} from 'lucide-react';
import { notify } from '../common/ToastContainer';
import { BlendMode, SelectionMode, ToolOptions, ToolType } from '../../types/editor';
import { safeHexColor } from '../../utils/canvasHelper';
import { loadGoogleFont } from '../../utils/fontLoader';
import { CUSTOM_SHAPES } from '../../utils/customShapes';
import { FontPickerDropdown } from '../common/FontPickerDropdown';

const SELECTION_MODES: { id: SelectionMode; label: string; hint: string; icon: React.ReactNode }[] = [
  { id: 'new', label: 'New selection', hint: 'Replace the current selection', icon: <Square size={12} /> },
  { id: 'add', label: 'Add to selection', hint: 'Shift + drag', icon: <Plus size={12} /> },
  { id: 'subtract', label: 'Subtract from selection', hint: 'Alt + drag', icon: <Minus size={12} /> },
  { id: 'intersect', label: 'Intersect with selection', hint: 'Shift + Alt + drag', icon: <X size={12} /> },
];

const SelectionModePicker: React.FC<{
  value: SelectionMode;
  onChange: (mode: SelectionMode) => void;
}> = ({ value, onChange }) => (
  <div
    className="flex items-center rounded-xs border border-pea-border overflow-hidden"
    role="group"
    aria-label="Selection mode"
  >
    {SELECTION_MODES.map((mode) => {
      const active = value === mode.id;
      return (
        <button
          key={mode.id}
          type="button"
          onClick={() => onChange(mode.id)}
          aria-pressed={active}
          title={`${mode.label} (${mode.hint})`}
          className={`px-1.5 py-1 transition-colors ${
            active
              ? 'bg-pea-accent/25 text-pea-bright'
              : 'bg-pea-darker text-pea-text/70 hover:bg-pea-hover hover:text-pea-bright'
          }`}
        >
          {mode.icon}
        </button>
      );
    })}
  </div>
);

export const ToolOptionsBar: React.FC = () => {
  const {
    activeTool,
    setActiveTool,
    toolOptions,
    setToolOptions,
    zoom,
    setZoom,
    setPan,
    foregroundColor,
    backgroundColor,
    alignLayer,
    convertPathToSelection,
    fillPath,
    strokePath,
    createGradientFillLayer,
    transformState,
    commitTransform,
    cancelTransform,
    updateTransform,
    selectSubject,
    removeBackground,
    aiBusy,
    beforeAfterMode,
    toggleBeforeAfter,
    hasDocument,
    history,
    undo,
    redo,
  } = useEditorStore();

  if (transformState.active) {
    return (
      <div className="tool-options-bar h-10 sm:h-8 bg-pea-darker border-b border-pea-border flex items-center justify-between gap-2 px-2 sm:px-3 text-xs text-pea-text select-none overflow-hidden">
        <div className="flex-1 min-w-0 flex items-center space-x-3 sm:space-x-4 overflow-x-auto no-scrollbar whitespace-nowrap">
          <span className="font-semibold text-amber-400 uppercase tracking-wider text-ui-xs pr-2.5 border-r border-pea-border shrink-0 select-none flex items-center space-x-1.5">
            <span>{transformState.target === 'selection-bounds' ? 'Transform Selection' : 'Free Transform'}</span>
          </span>

          <div className="flex items-center space-x-3 text-xs">
            {/* Position X & Y */}
            <label className="flex items-center space-x-1">
              <span className="text-pea-text/70">X:</span>
              <input
                type="number"
                value={Math.round(transformState.x)}
                onChange={(e) => updateTransform({ x: Number(e.target.value) })}
                className="w-14 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
              />
              <span className="text-ui-xs text-pea-text/50">px</span>
            </label>

            <label className="flex items-center space-x-1">
              <span className="text-pea-text/70">Y:</span>
              <input
                type="number"
                value={Math.round(transformState.y)}
                onChange={(e) => updateTransform({ y: Number(e.target.value) })}
                className="w-14 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
              />
              <span className="text-ui-xs text-pea-text/50">px</span>
            </label>

            {/* Width & Height % */}
            <label className="flex items-center space-x-1 border-l border-pea-border pl-2.5">
              <span className="text-pea-text/70">W:</span>
              <input
                type="number"
                value={Math.round(transformState.scaleX * 100)}
                onChange={(e) => updateTransform({ scaleX: Math.max(0.01, Number(e.target.value) / 100) })}
                className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
              />
              <span className="text-ui-xs text-pea-text/50">%</span>
            </label>

            <label className="flex items-center space-x-1">
              <span className="text-pea-text/70">H:</span>
              <input
                type="number"
                value={Math.round(transformState.scaleY * 100)}
                onChange={(e) => updateTransform({ scaleY: Math.max(0.01, Number(e.target.value) / 100) })}
                className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
              />
              <span className="text-ui-xs text-pea-text/50">%</span>
            </label>

            {/* Angle */}
            <label className="flex items-center space-x-1 border-l border-pea-border pl-2.5">
              <span className="text-pea-text/70">∠:</span>
              <input
                type="number"
                value={Math.round((transformState.rotation * 180) / Math.PI)}
                onChange={(e) => updateTransform({ rotation: (Number(e.target.value) * Math.PI) / 180 })}
                className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
              />
              <span className="text-ui-xs text-pea-text/50">°</span>
            </label>

            {/* Skew H & V */}
            <label className="flex items-center space-x-1 border-l border-pea-border pl-2.5">
              <span className="text-pea-text/70">Skew H:</span>
              <input
                type="number"
                value={Math.round(((transformState.skewX ?? 0) * 180) / Math.PI)}
                onChange={(e) => updateTransform({ skewX: (Number(e.target.value) * Math.PI) / 180 })}
                className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
              />
              <span className="text-ui-xs text-pea-text/50">°</span>
            </label>

            <label className="flex items-center space-x-1">
              <span className="text-pea-text/70">V:</span>
              <input
                type="number"
                value={Math.round(((transformState.skewY ?? 0) * 180) / Math.PI)}
                onChange={(e) => updateTransform({ skewY: (Number(e.target.value) * Math.PI) / 180 })}
                className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
              />
              <span className="text-ui-xs text-pea-text/50">°</span>
            </label>

            {/* Commit and Cancel Buttons */}
            <div className="flex items-center space-x-1.5 border-l border-pea-border pl-3">
              <button
                onClick={() => commitTransform()}
                className="px-2.5 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-xs text-xs flex items-center space-x-1 cursor-pointer transition-colors"
                title="Commit Transform (Enter)"
              >
                <Check size={12} />
                <span>Commit</span>
              </button>
              <button
                onClick={() => cancelTransform()}
                className="px-2.5 py-0.5 bg-pea-hover hover:bg-red-500/30 hover:text-red-300 text-pea-text rounded-xs text-xs flex items-center space-x-1 cursor-pointer transition-colors"
                title="Cancel Transform (Esc)"
              >
                <X size={12} />
                <span>Cancel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Right zoom controls */}
        <div className="flex items-center space-x-1 sm:space-x-1.5 pl-2 sm:pl-3 border-l border-pea-border/60 shrink-0">
          <button
            onClick={() => setZoom(zoom / 1.2)}
            title="Zoom Out (Ctrl -)"
            className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs cursor-pointer"
          >
            <ZoomOut size={13} />
          </button>
          <span className="font-mono text-pea-bright text-ui-xs w-10 text-center">
            {Math.round(zoom * 100)}%
          </span>
          <button
            onClick={() => setZoom(zoom * 1.2)}
            title="Zoom In (Ctrl +)"
            className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs cursor-pointer"
          >
            <ZoomIn size={13} />
          </button>
          <button
            onClick={() => {
              setZoom(1.0);
              setPan({ x: 40, y: 30 });
            }}
            title="Reset View 100% (Ctrl 0)"
            className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs ml-1 cursor-pointer"
          >
            <Maximize2 size={13} />
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="tool-options-bar h-10 sm:h-8 bg-pea-darker border-b border-pea-border flex items-center justify-between gap-2 px-2 sm:px-3 text-xs text-pea-text select-none overflow-hidden">
      {/* Left tool options */}
      <div className="flex-1 min-w-0 flex items-center space-x-3 sm:space-x-4 overflow-x-auto no-scrollbar whitespace-nowrap">
        <span className="font-semibold text-pea-bright uppercase tracking-wider text-ui-xs pr-2.5 border-r border-pea-border shrink-0 select-none">
          {activeTool.replace('-', ' ')}
        </span>

        {/* Move Tool Controls */}
        {activeTool === 'move' && (
          <div className="flex items-center space-x-3">
            <label className="flex items-center space-x-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={toolOptions.autoSelect ?? true}
                onChange={(e) => setToolOptions({ autoSelect: e.target.checked })}
                className="accent-pea-accent cursor-pointer"
              />
              <span>Auto-Select</span>
            </label>
            <label className="flex items-center space-x-1.5 cursor-pointer border-l border-pea-border pl-2.5">
              <input
                type="checkbox"
                checked={!!toolOptions.transformControls}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setToolOptions({ transformControls: checked });
                  const store = useEditorStore.getState();
                  if (checked) {
                    store.startTransform();
                  } else {
                    store.commitTransform();
                  }
                }}
                className="accent-pea-accent cursor-pointer"
              />
              <span>Transform controls</span>
            </label>

            {/* Alignment Buttons */}
            <div className="flex items-center space-x-0.5 border-l border-pea-border pl-2.5">
              <button
                onClick={() => alignLayer('top')}
                title="Align Top Edges"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignStartVertical size={13} />
              </button>
              <button
                onClick={() => alignLayer('center-v')}
                title="Align Vertical Centers"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignCenterVertical size={13} />
              </button>
              <button
                onClick={() => alignLayer('bottom')}
                title="Align Bottom Edges"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignEndVertical size={13} />
              </button>
              <button
                onClick={() => alignLayer('left')}
                title="Align Left Edges"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignStartHorizontal size={13} />
              </button>
              <button
                onClick={() => alignLayer('center-h')}
                title="Align Horizontal Centers"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignCenterHorizontal size={13} />
              </button>
              <button
                onClick={() => alignLayer('right')}
                title="Align Right Edges"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignEndHorizontal size={13} />
              </button>
            </div>

            {/* 1-Click Subject & Background Actions in the Move toolbar */}
            <div className="hidden md:flex items-center space-x-1.5 border-l border-pea-border pl-2.5">
              <button
                type="button"
                disabled={aiBusy}
                onClick={async () => {
                  if (aiBusy) return;
                  const ok = await selectSubject();
                  if (ok) notify('Subject selected', 'success');
                  else notify('Could not clearly isolate subject', 'warn');
                }}
                className="px-2 py-0.5 rounded-xs bg-pea-darkest hover:bg-pea-hover text-pea-bright border border-pea-border text-ui-xs font-medium flex items-center space-x-1 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-wait"
                title="Isolate the primary subject (Select Subject)"
              >
                {aiBusy ? (
                  <Loader2 size={11} className="text-sky-400 animate-spin" />
                ) : (
                  <Scan size={11} className="text-sky-400" />
                )}
                <span>{aiBusy ? 'Working…' : 'Select Subject'}</span>
              </button>
              <button
                type="button"
                disabled={aiBusy}
                onClick={async () => {
                  if (aiBusy) return;
                  const ok = await removeBackground();
                  if (ok) notify('Background removed', 'success');
                  else notify('Could not remove background on active layer', 'warn');
                }}
                className="px-2 py-0.5 rounded-xs bg-pea-darkest hover:bg-pea-hover text-pea-bright border border-pea-border text-ui-xs font-medium flex items-center space-x-1 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-wait"
                title="Remove Background on active layer"
              >
                {aiBusy ? (
                  <Loader2 size={11} className="text-sky-400 animate-spin" />
                ) : (
                  <Scissors size={11} className="text-pea-text" />
                )}
                <span>{aiBusy ? 'Working…' : 'Remove BG'}</span>
              </button>
            </div>
          </div>
        )}

        {(activeTool === 'marquee-rect' ||
          activeTool === 'marquee-ellipse' ||
          activeTool === 'lasso' ||
          activeTool === 'magic-wand' ||
          activeTool === 'quick-selection') && (
          <div className="flex items-center space-x-2">
            <span>Mode:</span>
            <SelectionModePicker
              value={toolOptions.selectionMode ?? 'new'}
              onChange={(selectionMode) => setToolOptions({ selectionMode })}
            />
            {activeTool === 'lasso' && (
              <label className="flex items-center space-x-1.5 ml-2">
                <span>Type:</span>
                <select
                  value={toolOptions.lassoMode ?? 'freehand'}
                  onChange={(e) => setToolOptions({ lassoMode: e.target.value as ToolOptions['lassoMode'] })}
                  className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none cursor-pointer"
                >
                  <option value="freehand">Freehand Lasso</option>
                  <option value="polygonal">Polygonal (Click Points)</option>
                  <option value="magnetic">Magnetic (Edge Snap)</option>
                </select>
              </label>
            )}
            {activeTool === 'quick-selection' && (
              <div className="flex items-center space-x-1.5 ml-2">
                <span>Size:</span>
                <input
                  type="range"
                  min="5"
                  max="80"
                  value={toolOptions.brushSize || 20}
                  onChange={(e) => setToolOptions({ brushSize: Number(e.target.value) })}
                  className="w-16 h-1 bg-pea-darkest accent-pea-accent cursor-pointer"
                />
                <span className="w-7 text-ui-xs text-pea-bright font-mono">{toolOptions.brushSize || 20}px</span>
              </div>
            )}
            {/* On a phone the options row scrolls sideways, so the AI actions are
                pulled to the front to stay visible without horizontal scrolling. */}
            <div className="flex items-center space-x-1.5 order-first border-l-0 pl-0 ml-0 sm:order-none sm:ml-2 sm:pl-2 sm:border-l sm:border-pea-border">
              <button
                type="button"
                disabled={aiBusy}
                onClick={async () => {
                  if (aiBusy) return;
                  const ok = await selectSubject();
                  if (ok) notify('Subject selected', 'success');
                  else notify('Could not clearly isolate subject', 'warn');
                }}
                className="px-2 py-0.5 rounded-xs bg-pea-darkest hover:bg-pea-hover text-pea-bright border border-pea-border text-ui-xs font-medium flex items-center space-x-1 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-wait"
                title="Isolate the primary subject with on-device segmentation"
              >
                {aiBusy ? (
                  <Loader2 size={11} className="text-sky-400 animate-spin" />
                ) : (
                  <Scan size={11} className="text-sky-400" />
                )}
                <span>{aiBusy ? 'Working…' : 'Select Subject'}</span>
              </button>
              <button
                type="button"
                disabled={aiBusy}
                onClick={async () => {
                  if (aiBusy) return;
                  const ok = await removeBackground();
                  if (ok) notify('Background removed', 'success');
                  else notify('Could not remove background on active layer', 'warn');
                }}
                className="px-2 py-0.5 rounded-xs bg-pea-darkest hover:bg-pea-hover text-pea-bright border border-pea-border text-ui-xs font-medium flex items-center space-x-1 transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-wait"
                title="Remove background on active layer (runs 100% offline in-browser)"
              >
                {aiBusy ? (
                  <Loader2 size={11} className="text-sky-400 animate-spin" />
                ) : (
                  <Scissors size={11} className="text-pea-text" />
                )}
                <span>{aiBusy ? 'Working…' : 'Remove BG'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Marquee Options */}
        {(activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse') && (
          <div className="flex items-center space-x-2">
            <span>Shape:</span>
            <select
              value={activeTool}
              onChange={(e) => setActiveTool(e.target.value as ToolType)}
              className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none"
            >
              <option value="marquee-rect">Rectangular Marquee</option>
              <option value="marquee-ellipse">Elliptical Marquee</option>
            </select>
          </div>
        )}

        {/* Brush & Clone Stamp Controls */}
        {(activeTool === 'brush' || activeTool === 'clone-stamp') && (
          <div className="flex items-center space-x-3">
            <label className="flex items-center space-x-1.5">
              <span>Size:</span>
              <input
                type="range"
                min="1"
                max="150"
                value={toolOptions.brushSize}
                onChange={(e) => setToolOptions({ brushSize: Number(e.target.value) })}
                className="w-20 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-7 text-right">{toolOptions.brushSize}px</span>
            </label>

            <label className="flex items-center space-x-1.5">
              <span>Opacity:</span>
              <input
                type="range"
                min="0.05"
                max="1.0"
                step="0.05"
                value={toolOptions.brushOpacity}
                onChange={(e) => setToolOptions({ brushOpacity: Number(e.target.value) })}
                className="w-16 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-8 text-right">
                {Math.round(toolOptions.brushOpacity * 100)}%
              </span>
            </label>

            <label className="flex items-center space-x-1.5">
              <span>Hardness:</span>
              <input
                type="range"
                min="0.1"
                max="1.0"
                step="0.05"
                value={toolOptions.brushHardness}
                onChange={(e) => setToolOptions({ brushHardness: Number(e.target.value) })}
                className="w-16 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-7 text-right">
                {Math.round(toolOptions.brushHardness * 100)}%
              </span>
            </label>

            {activeTool === 'clone-stamp' && (
              <>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={toolOptions.cloneAligned ?? true}
                    onChange={(e) => setToolOptions({ cloneAligned: e.target.checked })}
                    className="accent-pea-accent cursor-pointer"
                  />
                  <span>Aligned</span>
                </label>

                <label className="flex items-center space-x-1">
                  <span className="text-pea-text/70">Sample:</span>
                  <select
                    value={toolOptions.cloneSample ?? 'current'}
                    onChange={(e) => setToolOptions({ cloneSample: e.target.value as ToolOptions['cloneSample'] })}
                    className="bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright text-xs focus:outline-none"
                  >
                    <option value="current">Current Layer</option>
                    <option value="all">All Layers</option>
                  </select>
                </label>
              </>
            )}
          </div>
        )}

        {/* Brush dynamics: dab spacing and stylus pressure */}
        {activeTool === 'brush' && (
          <div className="hidden sm:flex items-center space-x-3">
            <label className="flex items-center space-x-1">
              <span>Flow:</span>
              <input
                type="number"
                min="1"
                max="100"
                value={Math.round((toolOptions.brushFlow ?? 1) * 100)}
                onChange={(e) =>
                  setToolOptions({ brushFlow: Math.max(1, Math.min(100, Number(e.target.value) || 0)) / 100 })
                }
                className="w-11 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
              />
              <span>%</span>
            </label>

            <label className="flex items-center space-x-1">
              <span>Smooth:</span>
              <input
                type="number"
                min="0"
                max="100"
                value={Math.round((toolOptions.brushSmoothing ?? 0) * 100)}
                onChange={(e) =>
                  setToolOptions({ brushSmoothing: Math.max(0, Math.min(100, Number(e.target.value) || 0)) / 100 })
                }
                className="w-11 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
              />
              <span>%</span>
            </label>

            <label className="flex items-center space-x-1.5">
              <span>Spacing:</span>
              <input
                type="range"
                min="0.05"
                max="1"
                step="0.05"
                value={toolOptions.brushSpacing ?? 0.25}
                onChange={(e) => setToolOptions({ brushSpacing: Number(e.target.value) })}
                className="w-16 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-8 text-right">
                {Math.round((toolOptions.brushSpacing ?? 0.25) * 100)}%
              </span>
            </label>

            <button
              type="button"
              onClick={() =>
                setToolOptions({ brushPressureSize: !(toolOptions.brushPressureSize ?? true) })
              }
              title="Scale brush size with pen/touch pressure"
              aria-pressed={toolOptions.brushPressureSize ?? true}
              className={`px-2 py-0.5 rounded border text-ui-xs transition-colors ${
                (toolOptions.brushPressureSize ?? true)
                  ? 'border-pea-accent text-pea-bright bg-pea-accent/15'
                  : 'border-pea-border text-pea-muted hover:text-pea-text'
              }`}
            >
              Pressure
            </button>

            <label className="flex items-center space-x-1 border-l border-pea-border pl-2.5">
              <span>Tip:</span>
              <select
                value={toolOptions.brushPreset ?? 'round'}
                onChange={(e) => {
                  const preset = e.target.value as ToolOptions['brushPreset'];
                  if (preset === 'airbrush') {
                    setToolOptions({ brushPreset: preset, brushHardness: 0.2, brushSpacing: 0.12 });
                  } else if (preset === 'calligraphy') {
                    setToolOptions({ brushPreset: preset, brushHardness: 0.95, brushSpacing: 0.08 });
                  } else if (preset === 'chalk') {
                    setToolOptions({ brushPreset: preset, brushHardness: 0.75, brushSpacing: 0.22 });
                  } else if (preset === 'splatter') {
                    setToolOptions({ brushPreset: preset, brushHardness: 0.9, brushSpacing: 0.45 });
                  } else {
                    setToolOptions({ brushPreset: 'round', brushHardness: 0.9, brushSpacing: 0.25 });
                  }
                }}
                className="bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright text-xs focus:outline-none cursor-pointer"
              >
                <option value="round">Round</option>
                <option value="airbrush">Soft Airbrush</option>
                <option value="calligraphy">Calligraphy</option>
                <option value="chalk">Textured Chalk</option>
                <option value="splatter">Splatter</option>
              </select>
            </label>

            <label className="flex items-center space-x-1">
              <span>Symmetry:</span>
              <select
                value={toolOptions.brushSymmetry ?? 'off'}
                onChange={(e) => setToolOptions({ brushSymmetry: e.target.value as ToolOptions['brushSymmetry'] })}
                className="bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright text-xs focus:outline-none cursor-pointer"
              >
                <option value="off">Off</option>
                <option value="vertical">Vertical Mirror</option>
                <option value="horizontal">Horizontal Mirror</option>
                <option value="quad">Quad (4-Way)</option>
                <option value="radial-6">Mandala (6-Way)</option>
              </select>
            </label>
          </div>
        )}

        {/* Eraser Controls */}
        {activeTool === 'eraser' && (
          <div className="flex items-center space-x-3">
            <label className="flex items-center space-x-1.5">
              <span>Size:</span>
              <input
                type="range"
                min="1"
                max="200"
                value={toolOptions.eraserSize}
                onChange={(e) => setToolOptions({ eraserSize: Number(e.target.value) })}
                className="w-24 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-7 text-right">{toolOptions.eraserSize}px</span>
            </label>
          </div>
        )}

        {/* Spot Healing Brush Controls */}
        {activeTool === 'healing' && (
          <div className="flex items-center space-x-3">
            <label className="flex items-center space-x-1.5">
              <span>Size:</span>
              <input
                type="range"
                min="5"
                max="150"
                value={toolOptions.healingSize ?? 25}
                onChange={(e) => setToolOptions({ healingSize: Number(e.target.value) })}
                className="w-24 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-7 text-right">{toolOptions.healingSize ?? 25}px</span>
            </label>
            <span className="text-ui-xs text-pea-text/70 italic hidden sm:inline">
              Paint over a spot to remove it.
            </span>
          </div>
        )}

        {/* Patch Tool Controls */}
        {activeTool === 'patch' && (
          <div className="flex items-center space-x-3">
            <label className="flex items-center space-x-1.5">
              <span>Patch:</span>
              <select
                value={toolOptions.patchMode ?? 'source'}
                onChange={(e) => setToolOptions({ patchMode: e.target.value as ToolOptions['patchMode'] })}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none"
              >
                <option value="source">Source (Sample Clean Area)</option>
                <option value="destination">Destination (Clone to Target)</option>
              </select>
            </label>
            <label className="flex items-center space-x-1.5">
              <span>Feather:</span>
              <input
                type="range"
                min="0"
                max="15"
                value={toolOptions.patchFeather ?? 3}
                onChange={(e) => setToolOptions({ patchFeather: Number(e.target.value) })}
                className="w-16 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-6 text-right">{toolOptions.patchFeather ?? 3}px</span>
            </label>
            <span className="text-ui-xs text-pea-text/70 italic hidden sm:inline">
              Select an area, then drag inside it to sample a replacement.
            </span>
          </div>
        )}

        {/* Dodge, Burn & Sponge Controls */}
        {(activeTool === 'dodge' || activeTool === 'burn' || activeTool === 'sponge') && (
          <div className="flex items-center space-x-3">
            <label className="flex items-center space-x-1.5">
              <span>Tool:</span>
              <select
                value={activeTool}
                onChange={(e) => setActiveTool(e.target.value as ToolType)}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none"
              >
                <option value="dodge">Dodge (Lighten)</option>
                <option value="burn">Burn (Darken)</option>
                <option value="sponge">Sponge (Saturation)</option>
              </select>
            </label>

            {activeTool === 'sponge' ? (
              <>
                <label className="flex items-center space-x-1.5">
                  <span>Mode:</span>
                  <select
                    value={toolOptions.spongeMode ?? 'desaturate'}
                    onChange={(e) => setToolOptions({ spongeMode: e.target.value as ToolOptions['spongeMode'] })}
                    className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none"
                  >
                    <option value="desaturate">Desaturate</option>
                    <option value="saturate">Saturate</option>
                  </select>
                </label>

                <label className="flex items-center space-x-1.5">
                  <span>Flow:</span>
                  <input
                    type="range"
                    min="0.05"
                    max="1.0"
                    step="0.05"
                    value={toolOptions.spongeFlow ?? 0.5}
                    onChange={(e) => setToolOptions({ spongeFlow: Number(e.target.value) })}
                    className="w-20 accent-pea-accent cursor-pointer"
                  />
                  <span className="font-mono w-8 text-right">
                    {Math.round((toolOptions.spongeFlow ?? 0.5) * 100)}%
                  </span>
                </label>
              </>
            ) : (
              <>
                <label className="flex items-center space-x-1.5">
                  <span>Range:</span>
                  <select
                    value={toolOptions.dodgeBurnRange ?? 'midtones'}
                    onChange={(e) => setToolOptions({ dodgeBurnRange: e.target.value as ToolOptions['dodgeBurnRange'] })}
                    className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none"
                  >
                    <option value="shadows">Shadows</option>
                    <option value="midtones">Midtones</option>
                    <option value="highlights">Highlights</option>
                  </select>
                </label>

                <label className="flex items-center space-x-1.5">
                  <span>Exposure:</span>
                  <input
                    type="range"
                    min="0.05"
                    max="1.0"
                    step="0.05"
                    value={toolOptions.dodgeBurnExposure ?? 0.5}
                    onChange={(e) => setToolOptions({ dodgeBurnExposure: Number(e.target.value) })}
                    className="w-20 accent-pea-accent cursor-pointer"
                  />
                  <span className="font-mono w-8 text-right">
                    {Math.round((toolOptions.dodgeBurnExposure ?? 0.5) * 100)}%
                  </span>
                </label>
              </>
            )}

            <label className="flex items-center space-x-1.5">
              <span>Size:</span>
              <input
                type="range"
                min="5"
                max="200"
                value={toolOptions.brushSize}
                onChange={(e) => setToolOptions({ brushSize: Number(e.target.value) })}
                className="w-20 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-7 text-right">{toolOptions.brushSize}px</span>
            </label>
          </div>
        )}

        {/* Blur, Sharpen & Smudge Controls */}
        {(activeTool === 'blur' || activeTool === 'sharpen' || activeTool === 'smudge') && (
          <div className="flex items-center space-x-3">
            <label className="flex items-center space-x-1.5">
              <span>Tool:</span>
              <select
                value={activeTool}
                onChange={(e) => setActiveTool(e.target.value as ToolType)}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none"
              >
                <option value="blur">Blur Tool</option>
                <option value="sharpen">Sharpen Tool</option>
                <option value="smudge">Smudge Tool</option>
              </select>
            </label>

            <label className="flex items-center space-x-1.5">
              <span>Size:</span>
              <input
                type="range"
                min="5"
                max="200"
                value={toolOptions.blurSharpenSize ?? 30}
                onChange={(e) => setToolOptions({ blurSharpenSize: Number(e.target.value) })}
                className="w-20 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-7 text-right">{toolOptions.blurSharpenSize ?? 30}px</span>
            </label>

            <label className="flex items-center space-x-1.5">
              <span>Strength:</span>
              <input
                type="range"
                min="0.05"
                max="1.0"
                step="0.05"
                value={toolOptions.blurSharpenStrength ?? 0.5}
                onChange={(e) => setToolOptions({ blurSharpenStrength: Number(e.target.value) })}
                className="w-20 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-8 text-right">
                {Math.round((toolOptions.blurSharpenStrength ?? 0.5) * 100)}%
              </span>
            </label>
          </div>
        )}

        {/* Paint Bucket Controls */}
        {activeTool === 'paint-bucket' && (
          <div className="flex items-center space-x-2">
            <span>Tolerance:</span>
            <input
              type="number"
              min="0"
              max="255"
              value={toolOptions.tolerance}
              onChange={(e) => setToolOptions({ tolerance: Number(e.target.value) })}
              className="w-14 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono text-xs focus:outline-none"
            />
          </div>
        )}

        {/* Magic Wand Controls */}
        {activeTool === 'magic-wand' && (
          <div className="flex items-center space-x-4">
            <label className="flex items-center space-x-1.5">
              <span>Tolerance:</span>
              <input
                type="number"
                min="0"
                max="100"
                value={toolOptions.wandTolerance ?? 32}
                onChange={(e) =>
                  setToolOptions({ wandTolerance: Math.max(0, Math.min(100, Number(e.target.value))) })
                }
                className="w-14 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono text-xs focus:outline-none"
              />
            </label>

            <label className="flex items-center space-x-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={toolOptions.wandContiguous ?? true}
                onChange={(e) => setToolOptions({ wandContiguous: e.target.checked })}
                className="accent-pea-accent cursor-pointer rounded-xs"
              />
              <span className="text-pea-bright">Contiguous</span>
            </label>

            <span className="text-ui-xs text-pea-text/70 italic hidden sm:inline">
              Click canvas to select matching colors. Press Delete to clear.
            </span>
          </div>
        )}

        {/* Shape Controls */}
        {activeTool.startsWith('shape-') && (
          <div className="flex items-center space-x-3">
            <label className="flex items-center space-x-1.5">
              <span>Type:</span>
              <select
                value={activeTool}
                onChange={(e) => setActiveTool(e.target.value as ToolType)}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none"
              >
                <option value="shape-rect">Rectangle</option>
                <option value="shape-ellipse">Ellipse / Circle</option>
                <option value="shape-line">Line</option>
                <option value="shape-custom">Custom Shape</option>
              </select>
            </label>

            {activeTool === 'shape-custom' && (
              <label className="flex items-center space-x-1.5">
                <span>Shape:</span>
                <select
                  value={toolOptions.customShapeId || 'heart'}
                  onChange={(e) => setToolOptions({ customShapeId: e.target.value })}
                  className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none cursor-pointer"
                >
                  {CUSTOM_SHAPES.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="flex items-center space-x-1.5">
              <span>Fill:</span>
              <input
                type="color"
                value={safeHexColor(toolOptions.shapeFillColor, '#3b82f6')}
                onChange={(e) => setToolOptions({ shapeFillColor: e.target.value })}
                className="w-5 h-5 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
              />
            </label>

            <label className="flex items-center space-x-1.5">
              <span>Stroke:</span>
              <input
                type="color"
                value={safeHexColor(toolOptions.shapeStrokeColor, '#ffffff')}
                onChange={(e) => setToolOptions({ shapeStrokeColor: e.target.value })}
                className="w-5 h-5 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
              />
            </label>

            <label className="flex items-center space-x-1.5">
              <span>Width:</span>
              <input
                type="number"
                min="0"
                max="50"
                value={toolOptions.shapeStrokeWidth}
                onChange={(e) => setToolOptions({ shapeStrokeWidth: Number(e.target.value) })}
                className="w-12 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono focus:outline-none"
              />
            </label>

            {(activeTool === 'shape-rect' || activeTool === 'shape-ellipse') && (
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={toolOptions.vectorShapes !== false}
                  onChange={(e) => setToolOptions({ vectorShapes: e.target.checked })}
                  className="accent-pea-accent cursor-pointer"
                />
                <span className="text-pea-bright" title="Create an editable vector shape layer instead of painted pixels">
                  Editable
                </span>
              </label>
            )}

            {activeTool === 'shape-rect' && toolOptions.vectorShapes !== false && (
              <label className="flex items-center space-x-1.5">
                <span>Radius:</span>
                <input
                  type="number"
                  min="0"
                  max="500"
                  value={toolOptions.shapeCornerRadius ?? 0}
                  onChange={(e) =>
                    setToolOptions({ shapeCornerRadius: Math.max(0, Number(e.target.value)) })
                  }
                  className="w-12 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono focus:outline-none"
                />
              </label>
            )}
          </div>
        )}

        {/* Gradient Controls */}
        {activeTool === 'gradient' && (
          <div className="flex items-center space-x-3">
            {/* Gradient Swatch Preview */}
            <div
              className="w-16 h-5 border border-pea-border rounded-xs shadow-inner cursor-pointer"
              title="Click to toggle reverse"
              style={{
                background: `linear-gradient(to right, ${
                  toolOptions.gradientReverse ? backgroundColor : foregroundColor
                }, ${toolOptions.gradientReverse ? foregroundColor : backgroundColor})`,
              }}
              onClick={() => setToolOptions({ gradientReverse: !toolOptions.gradientReverse })}
            />

            {/* Gradient Style / Type */}
            <div className="flex items-center space-x-1.5">
              <span>Type:</span>
              <select
                value={toolOptions.gradientType || 'linear'}
                onChange={(e) => setToolOptions({ gradientType: e.target.value as ToolOptions['gradientType'] })}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none"
              >
                <option value="linear">Linear</option>
                <option value="radial">Radial</option>
                <option value="angle">Angle</option>
                <option value="reflected">Reflected</option>
                <option value="diamond">Diamond</option>
              </select>
            </div>

            {/* Blend Mode */}
            <div className="flex items-center space-x-1.5">
              <span>Blend:</span>
              <select
                value={toolOptions.gradientBlendMode || 'source-over'}
                onChange={(e) => setToolOptions({ gradientBlendMode: e.target.value as BlendMode })}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none"
              >
                <option value="source-over">Normal</option>
                <option value="multiply">Multiply</option>
                <option value="screen">Screen</option>
                <option value="overlay">Overlay</option>
                <option value="darken">Darken</option>
                <option value="lighten">Lighten</option>
                <option value="color-dodge">Color Dodge</option>
                <option value="color-burn">Color Burn</option>
                <option value="hard-light">Hard Light</option>
                <option value="soft-light">Soft Light</option>
                <option value="difference">Difference</option>
              </select>
            </div>

            {/* Opacity */}
            <label className="flex items-center space-x-1.5">
              <span>Opacity:</span>
              <input
                type="range"
                min="0.05"
                max="1.0"
                step="0.05"
                value={toolOptions.gradientOpacity ?? 1.0}
                onChange={(e) => setToolOptions({ gradientOpacity: Number(e.target.value) })}
                className="w-16 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-8 text-right">
                {Math.round((toolOptions.gradientOpacity ?? 1.0) * 100)}%
              </span>
            </label>

            {/* Reverse Checkbox */}
            <label className="flex items-center space-x-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={!!toolOptions.gradientReverse}
                onChange={(e) => setToolOptions({ gradientReverse: e.target.checked })}
                className="accent-pea-accent cursor-pointer"
              />
              <span>Reverse</span>
            </label>

            {/* Dither Checkbox */}
            <label className="flex items-center space-x-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={toolOptions.gradientDither ?? true}
                onChange={(e) => setToolOptions({ gradientDither: e.target.checked })}
                className="accent-pea-accent cursor-pointer"
              />
              <span>Dither</span>
            </label>

            {/* New Fill Layer button */}
            <button
              onClick={() => createGradientFillLayer()}
              className="px-2 py-0.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs cursor-pointer flex items-center space-x-1"
            >
              <span>New Fill Layer</span>
            </button>
          </div>
        )}

        {/* Pen Tool Controls */}
        {activeTool === 'pen' && (
          <div className="flex items-center space-x-3">
            <div className="flex items-center space-x-1.5">
              <span>Mode:</span>
              <select
                value={toolOptions.penMode ?? 'path'}
                onChange={(e) => setToolOptions({ penMode: e.target.value as ToolOptions['penMode'] })}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none"
              >
                <option value="path">Path</option>
                <option value="shape">Shape</option>
              </select>
            </div>

            <button
              onClick={() => convertPathToSelection()}
              className="px-2 py-0.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs cursor-pointer"
            >
              <span>Selection...</span>
            </button>

            <button
              onClick={() => fillPath()}
              className="px-2 py-0.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs cursor-pointer"
            >
              <span>Fill</span>
            </button>

            <button
              onClick={() => strokePath()}
              className="px-2 py-0.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs cursor-pointer"
            >
              <span>Stroke</span>
            </button>

            <button
              onClick={() => {
                const store = useEditorStore.getState();
                if (store.activePathId) {
                  store.deletePath(store.activePathId);
                }
              }}
              className="px-2 py-0.5 bg-pea-hover hover:bg-red-500/20 hover:text-red-300 text-pea-text rounded-xs text-xs cursor-pointer"
            >
              <span>Clear</span>
            </button>
          </div>
        )}

        {/* Text Controls */}
        {activeTool === 'text' && (
          <div className="flex items-center space-x-2.5">
            {/* Font Family */}
            <FontPickerDropdown
              compact
              value={toolOptions.fontFamily || 'Arial, sans-serif'}
              onChange={(fam) => {
                loadGoogleFont(fam);
                setToolOptions({ fontFamily: fam });
                const state = useEditorStore.getState();
                const active = state.layers.find((l) => l.id === state.activeLayerId);
                if (active && active.type === 'text') {
                  state.updateTextLayer(active.id, { fontFamily: fam });
                }
              }}
            />

            {/* Font Size */}
            <label className="flex items-center space-x-1">
              <span>Size:</span>
              <input
                type="number"
                min="8"
                max="250"
                value={toolOptions.fontSize}
                onChange={(e) => {
                  const sz = Number(e.target.value);
                  setToolOptions({ fontSize: sz });
                  const state = useEditorStore.getState();
                  const active = state.layers.find((l) => l.id === state.activeLayerId);
                  if (active && active.type === 'text') {
                    state.updateTextLayer(active.id, { fontSize: sz, lineHeight: Math.round(sz * 1.25) });
                  }
                }}
                className="w-13 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs focus:outline-none"
              />
              <span className="text-ui-xs">px</span>
            </label>

            {/* Bold / Italic */}
            <div className="flex items-center space-x-0.5 bg-pea-darkest border border-pea-border rounded-xs p-0.5">
              <button
                type="button"
                onClick={() => {
                  const b = !toolOptions.textBold;
                  setToolOptions({ textBold: b });
                  const state = useEditorStore.getState();
                  const active = state.layers.find((l) => l.id === state.activeLayerId);
                  if (active && active.type === 'text') {
                    state.updateTextLayer(active.id, { bold: b });
                  }
                }}
                title="Bold"
                className={`p-0.5 rounded-2xs ${
                  toolOptions.textBold ? 'bg-pea-accent text-white' : 'text-pea-text hover:text-white'
                }`}
              >
                <Bold size={12} />
              </button>
              <button
                type="button"
                onClick={() => {
                  const it = !toolOptions.textItalic;
                  setToolOptions({ textItalic: it });
                  const state = useEditorStore.getState();
                  const active = state.layers.find((l) => l.id === state.activeLayerId);
                  if (active && active.type === 'text') {
                    state.updateTextLayer(active.id, { italic: it });
                  }
                }}
                title="Italic"
                className={`p-0.5 rounded-2xs ${
                  toolOptions.textItalic ? 'bg-pea-accent text-white' : 'text-pea-text hover:text-white'
                }`}
              >
                <Italic size={12} />
              </button>
            </div>

            {/* Alignment */}
            <div className="flex items-center space-x-0.5 bg-pea-darkest border border-pea-border rounded-xs p-0.5">
              <button
                type="button"
                onClick={() => {
                  setToolOptions({ textAlign: 'left' });
                  const state = useEditorStore.getState();
                  const active = state.layers.find((l) => l.id === state.activeLayerId);
                  if (active && active.type === 'text') {
                    state.updateTextLayer(active.id, { align: 'left' });
                  }
                }}
                title="Align Left"
                className={`p-0.5 rounded-2xs ${
                  toolOptions.textAlign !== 'center' && toolOptions.textAlign !== 'right'
                    ? 'bg-pea-accent text-white'
                    : 'text-pea-text hover:text-white'
                }`}
              >
                <AlignLeft size={12} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setToolOptions({ textAlign: 'center' });
                  const state = useEditorStore.getState();
                  const active = state.layers.find((l) => l.id === state.activeLayerId);
                  if (active && active.type === 'text') {
                    state.updateTextLayer(active.id, { align: 'center' });
                  }
                }}
                title="Align Center"
                className={`p-0.5 rounded-2xs ${
                  toolOptions.textAlign === 'center' ? 'bg-pea-accent text-white' : 'text-pea-text hover:text-white'
                }`}
              >
                <AlignCenter size={12} />
              </button>
              <button
                type="button"
                onClick={() => {
                  setToolOptions({ textAlign: 'right' });
                  const state = useEditorStore.getState();
                  const active = state.layers.find((l) => l.id === state.activeLayerId);
                  if (active && active.type === 'text') {
                    state.updateTextLayer(active.id, { align: 'right' });
                  }
                }}
                title="Align Right"
                className={`p-0.5 rounded-2xs ${
                  toolOptions.textAlign === 'right' ? 'bg-pea-accent text-white' : 'text-pea-text hover:text-white'
                }`}
              >
                <AlignRight size={12} />
              </button>
            </div>

            {/* Color */}
            <label className="flex items-center space-x-1">
              <span>Color:</span>
              <input
                type="color"
                value={safeHexColor(toolOptions.textColor, '#ffffff')}
                onChange={(e) => {
                  const col = e.target.value;
                  setToolOptions({ textColor: col });
                  const state = useEditorStore.getState();
                  const active = state.layers.find((l) => l.id === state.activeLayerId);
                  if (active && active.type === 'text') {
                    state.updateTextLayer(active.id, { color: col });
                  }
                }}
                className="w-5 h-5 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
              />
            </label>

            {/* Outline Quick Control */}
            <div className="flex items-center space-x-1 pl-1 border-l border-pea-border/60">
              <span className="text-ui-xs text-pea-muted">Outline:</span>
              <input
                type="color"
                value={safeHexColor(toolOptions.textStrokeColor, '#000000')}
                onChange={(e) => {
                  const sCol = e.target.value;
                  const newWidth = (toolOptions.textStrokeWidth ?? 0) === 0 ? 3 : toolOptions.textStrokeWidth;
                  setToolOptions({ textStrokeColor: sCol, textStrokeWidth: newWidth });
                  const state = useEditorStore.getState();
                  const active = state.layers.find((l) => l.id === state.activeLayerId);
                  if (active && active.type === 'text') {
                    state.updateTextLayer(active.id, { strokeColor: sCol, strokeWidth: newWidth });
                  }
                }}
                title="Text outline / stroke color"
                className="w-5 h-5 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
              />
              <input
                type="number"
                min="0"
                max="25"
                value={toolOptions.textStrokeWidth ?? 0}
                onChange={(e) => {
                  const sW = Number(e.target.value);
                  setToolOptions({ textStrokeWidth: sW });
                  const state = useEditorStore.getState();
                  const active = state.layers.find((l) => l.id === state.activeLayerId);
                  if (active && active.type === 'text') {
                    state.updateTextLayer(active.id, { strokeWidth: sW });
                  }
                }}
                title="Outline width (0 = off)"
                className="w-10 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs focus:outline-none"
              />
            </div>

            {/* Edit Text Dialog button */}
            <button
              type="button"
              onClick={() => {
                const state = useEditorStore.getState();
                state.openTextEditor();
              }}
              className="px-2 py-0.5 bg-pea-hover hover:bg-pea-accent hover:text-white text-pea-bright rounded-xs text-xs flex items-center space-x-1 cursor-pointer"
            >
              <Type size={12} />
              <span>Edit Text...</span>
            </button>
          </div>
        )}

        {/* Crop Controls */}
        {activeTool === 'crop' && (
          <div className="flex items-center space-x-3">
            <span>Aspect Ratio:</span>
            <select
              value={toolOptions.cropAspect}
              onChange={(e) => setToolOptions({ cropAspect: e.target.value as ToolOptions['cropAspect'] })}
              className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-none"
            >
              <option value="free">Freeform</option>
              <option value="1:1">1 : 1 (Square)</option>
              <option value="16:9">16 : 9</option>
              <option value="4:3">4 : 3</option>
            </select>

            <button
              onClick={() => {
                const state = useEditorStore.getState();
                const rect = state.cropRect || { x: 0, y: 0, width: state.document.width, height: state.document.height };
                state.executeCrop(rect);
              }}
              className="px-2.5 py-0.5 bg-emerald-600 hover:bg-emerald-500 text-white font-medium rounded-xs text-xs flex items-center space-x-1 cursor-pointer"
            >
              <span>Apply Crop</span>
            </button>

            <button
              onClick={() => {
                useEditorStore.getState().setActiveTool('move');
              }}
              className="px-2 py-0.5 bg-pea-hover hover:bg-pea-active text-pea-text rounded-xs text-xs cursor-pointer"
            >
              <span>Cancel</span>
            </button>
          </div>
        )}
      </div>

      {/* Right history, zoom & Before/After comparison controls */}
      <div className="flex items-center space-x-1 sm:space-x-1.5 pl-2 sm:pl-3 border-l border-pea-border/60 shrink-0">
        {hasDocument && (
          // Below md, MobileBottomToolbar pins Undo/Redo instead.
          <div className="hidden md:flex items-center mr-0.5 sm:mr-1" role="group" aria-label="History">
            <button
              type="button"
              onClick={() => undo()}
              disabled={!history.canUndo()}
              title="Undo (Ctrl+Z)"
              aria-label="Undo"
              className="p-1 rounded-xs text-pea-text hover:text-pea-bright hover:bg-pea-hover cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-pea-text"
            >
              <Undo2 size={14} />
            </button>
            <button
              type="button"
              onClick={() => redo()}
              disabled={!history.canRedo()}
              title="Redo (Ctrl+Shift+Z)"
              aria-label="Redo"
              className="p-1 rounded-xs text-pea-text hover:text-pea-bright hover:bg-pea-hover cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-pea-text"
            >
              <Redo2 size={14} />
            </button>
          </div>
        )}
        {hasDocument && (
          <button
            type="button"
            onClick={() => toggleBeforeAfter()}
            title="Toggle Before / After Split Comparison"
            aria-pressed={beforeAfterMode === 'split'}
            className={`px-2 py-0.5 rounded-xs border text-ui-xs flex items-center space-x-1 cursor-pointer transition-colors mr-0.5 sm:mr-1 ${
              beforeAfterMode === 'split'
                ? 'bg-pea-accent text-white border-pea-accent font-medium'
                : 'bg-pea-darkest text-pea-text hover:text-pea-bright border-pea-border hover:bg-pea-hover'
            }`}
          >
            <Columns2 size={12} />
            <span className="hidden lg:inline">Compare</span>
          </button>
        )}
        <button
          onClick={() => setZoom(zoom / 1.2)}
          title="Zoom Out (Ctrl -)"
          className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs cursor-pointer"
        >
          <ZoomOut size={13} />
        </button>

        <span className="font-mono text-pea-bright text-ui-xs w-10 text-center">
          {Math.round(zoom * 100)}%
        </span>

        <button
          onClick={() => setZoom(zoom * 1.2)}
          title="Zoom In (Ctrl +)"
          className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs cursor-pointer"
        >
          <ZoomIn size={13} />
        </button>

        <button
          onClick={() => {
            setZoom(1.0);
            setPan({ x: 40, y: 30 });
          }}
          title="Reset View 100% (Ctrl 0)"
          className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs ml-1 cursor-pointer"
        >
          <Maximize2 size={13} />
        </button>
      </div>
    </div>
  );
};
