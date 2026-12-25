import React from 'react';
import { NumberField } from '../common/NumberField';
import { useEditorStore } from '../../store/useEditorStore';
import {
  WARP_PRESETS,
  applyWarpPreset,
  createWarpGrid,
  type WarpPreset,
} from '../../core/transform/warpGrid';
import type { Quad } from '../../core/transform/perspective';
import { BLEND_MODE_OPTIONS } from '../../core/blendModes';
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
import { useSettingsStore } from '../../store/useSettingsStore';
import { canRunAiInpaint, isAiInpaintWarm } from '../../core/ai/AiInpaint';
import { retryRemovalWithAiNotified } from './aiRemoval';
import { BlendMode, SelectionMode, ToolOptions, ToolType } from '../../types/editor';
import { TOOL_INFO } from '../../config/toolInfo';
import { safeHexColor } from '../../utils/canvasHelper';
import { loadGoogleFont } from '../../utils/fontLoader';
import { CUSTOM_SHAPES } from '../../utils/customShapes';
import { canInspectLayerForAi, canMutateRasterLayerForAi } from '../../core/ai/layerGuards';
import { FontPickerDropdown } from '../common/FontPickerDropdown';
import { PercentInput } from './PercentInput';
import { SizeControl } from './SizeControl';
import { MoreOptions } from './MoreOptions';
import { useCloneSourceStore } from '../../store/useCloneSourceStore';
import { BrushPresetMenu } from './BrushPresetMenu';
import { BrushTipSelect } from './BrushTipSelect';
import { CROP_ASPECTS } from '../../core/cropBox';
import { requireAccount } from '../../store/accountGate';
import { fitView, zoomViewBy, zoomViewTo } from '../viewport/viewAnimation';

const SELECTION_MODES: { id: SelectionMode; label: string; hint: string; icon: React.ReactNode }[] = [
  { id: 'new', label: 'New selection', hint: 'Replace the current selection', icon: <Square size={12} /> },
  { id: 'add', label: 'Add to selection', hint: 'or hold Shift while you drag', icon: <Plus size={12} /> },
  { id: 'subtract', label: 'Remove from selection', hint: 'or hold Alt while you drag', icon: <Minus size={12} /> },
  { id: 'intersect', label: 'Keep only the overlap', hint: 'or hold Shift+Alt while you drag', icon: <X size={12} /> },
];

const RemoveObjectOptions: React.FC = () => {
  const { lastRemoval, aiBusy, activeLayerId, toolOptions, setToolOptions } = useEditorStore();
  const brush = toolOptions.removeObjectMode === 'brush';
  const modeButton = (mode: 'loop' | 'brush', label: string, hint: string) => (
    <button
      type="button"
      aria-pressed={(toolOptions.removeObjectMode ?? 'loop') === mode}
      title={hint}
      onClick={() => setToolOptions({ removeObjectMode: mode })}
      className={`px-2 py-0.5 text-xs border border-pea-border cursor-pointer ${
        (toolOptions.removeObjectMode ?? 'loop') === mode
          ? 'bg-pea-accent text-pea-onAccent'
          : 'bg-pea-darkest text-pea-text hover:bg-pea-hover'
      }`}
    >
      {label}
    </button>
  );
  const aiAlways = useSettingsStore((s) => s.aiRemoveObject);
  const updateSettings = useSettingsStore((s) => s.update);
  const ready = !!lastRemoval && lastRemoval.layerId === activeLayerId && !aiBusy;
  const size = isAiInpaintWarm() ? '' : ' (35 MB first time)';
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      <div className="flex" role="group" aria-label="How to mark the object">
        {modeButton('loop', 'Loop', 'Draw a loop around the object')}
        {modeButton('brush', 'Brush', 'Paint over the object')}
      </div>
      {brush && (
        <label className="flex items-center space-x-1.5 shrink-0 text-xs">
          <span>Size</span>
          <input
            type="range"
            min="4"
            max="300"
            value={toolOptions.brushSize || 40}
            onChange={(e) => setToolOptions({ brushSize: Number(e.target.value) })}
            className="w-14 sm:w-20 accent-pea-accent cursor-pointer"
          />
          <span className="font-mono w-9 text-right">{toolOptions.brushSize || 40}px</span>
        </label>
      )}
      <label
        className="flex items-center space-x-1.5 shrink-0 text-xs"
        title="How far past what you mark the removal reaches, to take soft edges and shadows too"
      >
        <span>Edge</span>
        <input
          type="range"
          min="0"
          max="20"
          value={toolOptions.removeObjectExpand ?? 4}
          onChange={(e) => setToolOptions({ removeObjectExpand: Number(e.target.value) })}
          className="w-14 sm:w-16 accent-pea-accent cursor-pointer"
        />
        <span className="font-mono w-9 text-right">+{toolOptions.removeObjectExpand ?? 4}px</span>
      </label>
      {/* Weak devices (little memory) keep the texture fill only. */}
      {canRunAiInpaint() && (
        <>
          <label
            className="flex items-center gap-1.5 text-xs text-pea-text cursor-pointer"
            title="Fill with AI every time you draw around something. The first use downloads about 35 MB. Your photo stays on this device."
          >
            <input
              type="checkbox"
              checked={aiAlways}
              onChange={(e) => updateSettings({ aiRemoveObject: e.target.checked })}
            />
            Use AI every time
          </label>
          {!aiAlways && (
            <button
              type="button"
              disabled={!ready}
              onClick={() => void requireAccount('ai').then((ok) => ok && retryRemovalWithAiNotified())}
              title="Redo the last removal with AI. The first use downloads about 35 MB. Your photo stays on this device."
              className="px-2.5 py-0.5 border border-pea-border bg-pea-darkest text-pea-bright text-xs hover:bg-pea-hover disabled:opacity-40 disabled:cursor-default cursor-pointer"
            >
              Try with AI{size}
            </button>
          )}
        </>
      )}
      <span className="text-ui-xs text-pea-text/70 italic hidden sm:inline">
        {brush ? 'Paint over something to remove it.' : 'Draw around something to remove it.'}
      </span>
    </div>
  );
};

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

interface AiQuickActionsProps {
  canSelectSubject: boolean;
  canRemoveBg: boolean;
  aiBusy: boolean;
  selectSubject: () => Promise<boolean>;
  removeBackground: () => Promise<boolean>;
  className?: string;
}

const AiQuickActions: React.FC<AiQuickActionsProps> = ({
  canSelectSubject,
  canRemoveBg,
  aiBusy,
  selectSubject,
  removeBackground,
  className = '',
}) => (
  <div className={className}>
    <button
      type="button"
      disabled={!canSelectSubject || aiBusy}
      onClick={async () => {
        if (aiBusy || !canSelectSubject) return;
        const ok = await selectSubject();
        if (ok) notify('Subject selected', 'success');
        else notify('No clear subject found to select', 'warn');
      }}
      className={`px-2 py-0.5 rounded-xs bg-pea-darkest hover:bg-pea-hover text-pea-bright border border-pea-border text-ui-xs font-medium flex items-center space-x-1 transition-colors cursor-pointer disabled:opacity-40 ${
        aiBusy ? 'disabled:cursor-wait' : 'disabled:cursor-not-allowed'
      }`}
      title={
        aiBusy
          ? 'Processing…'
          : canSelectSubject
          ? 'Select the main subject of the image automatically'
          : 'Pick an image layer first. This does not work on groups or adjustment layers'
      }
    >
      {aiBusy ? (
        <Loader2 size={11} className="text-pea-accent animate-spin" />
      ) : (
        <Scan size={11} className="text-pea-accent" />
      )}
      <span>{aiBusy ? 'Working…' : 'Select subject'}</span>
    </button>
    <button
      type="button"
      disabled={!canRemoveBg || aiBusy}
      onClick={async () => {
        if (aiBusy || !canRemoveBg) return;
        const ok = await removeBackground();
        if (ok) notify('Background removed', 'success');
        else notify('No clear subject found to cut out', 'warn');
      }}
      className={`px-2 py-0.5 rounded-xs bg-pea-darkest hover:bg-pea-hover text-pea-bright border border-pea-border text-ui-xs font-medium flex items-center space-x-1 transition-colors cursor-pointer disabled:opacity-40 ${
        aiBusy ? 'disabled:cursor-wait' : 'disabled:cursor-not-allowed'
      }`}
      title={
        aiBusy
          ? 'Processing…'
          : canRemoveBg
          ? 'Cut out the subject and remove the background of this layer. Runs on your device'
          : 'Pick an unlocked image layer first'
      }
    >
      {aiBusy ? (
        <Loader2 size={11} className="text-pea-accent animate-spin" />
      ) : (
        <Scissors size={11} className="text-pea-text" />
      )}
      <span>{aiBusy ? 'Working…' : 'Remove background'}</span>
    </button>
  </div>
);

interface ZoomCompareControlsProps {
  zoom: number;
  hasDocument?: boolean;
  canUndo?: boolean;
  canRedo?: boolean;
  undo?: () => void;
  redo?: () => void;
  beforeAfterMode?: string;
  toggleBeforeAfter?: () => void;
  showCompareAndHistory?: boolean;
}

const ZoomCompareControls: React.FC<ZoomCompareControlsProps> = ({
  zoom,
  hasDocument = false,
  canUndo = false,
  canRedo = false,
  undo,
  redo,
  beforeAfterMode,
  toggleBeforeAfter,
  showCompareAndHistory = false,
}) => (
  <div className="max-md:hidden order-2 sm:order-3 ml-auto flex items-center space-x-1 sm:space-x-1.5 sm:pl-3 sm:border-l sm:border-pea-border/60 shrink-0">
    {showCompareAndHistory && hasDocument && (
      // Below md, MobileBottomToolbar pins Undo/Redo instead.
      <div className="hidden md:flex items-center mr-0.5 sm:mr-1" role="group" aria-label="History">
        <button
          type="button"
          onClick={() => undo?.()}
          disabled={!canUndo}
          title="Undo (Ctrl+Z)"
          aria-label="Undo"
          className="p-1 rounded-xs text-pea-text hover:text-pea-bright hover:bg-pea-hover cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-pea-text"
        >
          <Undo2 size={14} />
        </button>
        <button
          type="button"
          onClick={() => redo?.()}
          disabled={!canRedo}
          title="Redo (Ctrl+Shift+Z)"
          aria-label="Redo"
          className="p-1 rounded-xs text-pea-text hover:text-pea-bright hover:bg-pea-hover cursor-pointer disabled:opacity-35 disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-pea-text"
        >
          <Redo2 size={14} />
        </button>
      </div>
    )}
    {showCompareAndHistory && hasDocument && (
      <button
        type="button"
        onClick={() => toggleBeforeAfter?.()}
        title="Compare before and after side by side"
        aria-label="Compare before and after"
        aria-pressed={beforeAfterMode === 'split'}
        className={`px-2 py-0.5 rounded-xs border text-ui-xs flex items-center space-x-1 cursor-pointer transition-colors mr-0.5 sm:mr-1 ${
          beforeAfterMode === 'split'
            ? 'bg-pea-accent text-pea-onAccent border-pea-accent font-medium'
            : 'bg-pea-darkest text-pea-text hover:text-pea-bright border-pea-border hover:bg-pea-hover'
        }`}
      >
        <Columns2 size={12} />
        <span className="hidden lg:inline">Compare</span>
      </button>
    )}
    <button
      type="button"
      onClick={() => zoomViewBy(1 / 1.25)}
      title="Zoom out (Ctrl+-)"
      aria-label="Zoom out"
      className="max-md:hidden p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs cursor-pointer"
    >
      <ZoomOut size={13} />
    </button>

    <button
      type="button"
      onClick={() => fitView()}
      title="Fit on screen (Ctrl+0)"
      aria-label={`Zoom ${Math.round(zoom * 100)}%. Fit on screen`}
      className="font-mono text-pea-bright text-ui-xs w-10 max-md:w-12 text-center rounded-xs hover:bg-pea-hover cursor-pointer"
    >
      {Math.round(zoom * 100)}%
    </button>

    <button
      type="button"
      onClick={() => zoomViewBy(1.25)}
      title="Zoom in (Ctrl++)"
      aria-label="Zoom in"
      className="max-md:hidden p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs cursor-pointer"
    >
      <ZoomIn size={13} />
    </button>

    <button
      type="button"
      onClick={() => zoomViewTo(1)}
      title="Actual size, 100% (Ctrl+1)"
      aria-label="Reset view 100%"
      className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded-xs ml-1 cursor-pointer"
    >
      <Maximize2 size={13} />
    </button>
  </div>
);

export const ToolOptionsBar: React.FC = () => {
  const {
    activeTool,
    setActiveTool,
    toolOptions,
    setToolOptions,
    zoom,
    foregroundColor,
    backgroundColor,
    alignLayer,
    convertPathToSelection,
    fillPath,
    strokePath,
    createGradientFillLayer,
    transformState,
    setTransformMode,
    commitTransform,
    cancelTransform,
    updateTransform,
    selectSubject,
    removeBackground,
    aiBusy,
    beforeAfterMode,
    toggleBeforeAfter,
    hasDocument,
    layers,
    activeLayerId,
    history,
    undo,
    redo,
  } = useEditorStore();

  const clonePicking = useCloneSourceStore((s) => s.picking);
  const setClonePicking = useCloneSourceStore((s) => s.setPicking);

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const canSelectSubject = hasDocument && canInspectLayerForAi(activeLayer);
  const canRemoveBg = hasDocument && canMutateRasterLayerForAi(activeLayer);

  if (transformState.active) {
    const tMode = transformState.mode ?? 'free';
    const isLayerTarget = transformState.target === 'layer';
    const titleLabel =
      transformState.target === 'selection-bounds'
        ? 'Transform selection'
        : tMode === 'perspective'
        ? 'Perspective'
        : tMode === 'warp'
        ? 'Warp grid'
        : 'Free transform';

    const resetPerspectiveQuad = () => {
      const resetQuad: Quad = [
        { x: transformState.x, y: transformState.y },
        { x: transformState.x + transformState.width, y: transformState.y },
        { x: transformState.x + transformState.width, y: transformState.y + transformState.height },
        { x: transformState.x, y: transformState.y + transformState.height },
      ];
      updateTransform({ quad: resetQuad });
    };

    const applyWarpSettings = (preset: WarpPreset, bend: number, gridSize: number) => {
      const nextGrid = applyWarpPreset(
        transformState.width,
        transformState.height,
        preset,
        bend,
        gridSize,
        gridSize,
        transformState.x,
        transformState.y
      );
      updateTransform({
        warpGrid: nextGrid,
        warpPreset: preset,
        warpBend: bend,
      });
    };

    const currentGridSize = transformState.warpGrid?.cols ?? 3;
    const currentPreset: WarpPreset = transformState.warpPreset ?? 'none';
    const currentBend = transformState.warpBend ?? 0.25;

    return (
      <div className="tool-options-bar min-h-9 sm:min-h-8 h-auto py-1 sm:py-0.5 bg-pea-darker border-b border-pea-border flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 px-2 sm:px-3 text-xs text-pea-text select-none">
        <span className="order-1 font-semibold text-amber-400 text-ui-base sm:pr-2.5 sm:border-r sm:border-pea-border shrink-0 select-none flex items-center space-x-1.5">
          <span>{titleLabel}</span>
        </span>

        {/* Phones: always in view, not at the end of a row that scrolls. */}
        <div className="md:hidden order-2 ml-auto flex gap-2">
          <button
            type="button"
            onClick={() => cancelTransform()}
            className="px-3.5 rounded-md bg-pea-hover text-pea-bright cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => commitTransform()}
            className="px-3.5 rounded-md bg-pea-bright text-pea-darkest font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>

        <div className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 sm:min-w-0 flex flex-wrap items-center max-sm:flex-nowrap max-sm:overflow-x-auto no-scrollbar max-sm:pr-6 max-sm:[mask-image:linear-gradient(to_right,black_88%,transparent)] max-sm:[&_.flex-wrap]:flex-nowrap max-sm:[&_*]:shrink-0 gap-x-2.5 sm:gap-x-3 gap-y-1.5 sm:gap-y-1 text-xs">
          {isLayerTarget && (
            <div className="flex items-center bg-pea-darkest border border-pea-border rounded-xs p-0.5 space-x-0.5">
              {(['free', 'perspective', 'warp'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setTransformMode(m)}
                  className={`px-2 py-0.5 text-ui-xs rounded-xs cursor-pointer transition-colors ${
                    tMode === m
                      ? 'bg-pea-accent text-pea-onAccent font-medium'
                      : 'text-pea-text/80 hover:text-pea-bright hover:bg-pea-hover'
                  }`}
                >
                  {m === 'free' ? 'Free' : m === 'perspective' ? 'Perspective' : 'Warp'}
                </button>
              ))}
            </div>
          )}

          {tMode === 'perspective' ? (
            <>
              <span className="text-ui-xs text-pea-text/75">
                Drag corners on canvas (Shift: symmetric taper)
              </span>
              <button
                type="button"
                onClick={resetPerspectiveQuad}
                className="px-2 py-0.5 bg-pea-hover hover:bg-pea-border text-pea-text rounded-xs text-ui-xs cursor-pointer"
              >
                Reset
              </button>
            </>
          ) : tMode === 'warp' ? (
            <>
              <label className="flex items-center space-x-1">
                <span className="text-pea-text/70">Preset:</span>
                <select
                  value={currentPreset}
                  onChange={(e) =>
                    applyWarpSettings(e.target.value as WarpPreset, currentBend, currentGridSize)
                  }
                  className="bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright text-xs rounded-xs"
                >
                  {WARP_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label}
                    </option>
                  ))}
                </select>
              </label>

              {currentPreset !== 'none' && (
                <label className="flex items-center space-x-1.5">
                  <span className="text-pea-text/70">Bend:</span>
                  <input
                    type="range"
                    min={-100}
                    max={100}
                    value={Math.round(currentBend * 100)}
                    onChange={(e) =>
                      applyWarpSettings(currentPreset, Number(e.target.value) / 100, currentGridSize)
                    }
                    className="w-20 accent-pea-accent cursor-pointer"
                  />
                  <span className="w-9 font-mono text-ui-xs text-right">
                    {Math.round(currentBend * 100)}%
                  </span>
                </label>
              )}

              <label className="flex items-center space-x-1">
                <span className="text-pea-text/70">Grid:</span>
                <select
                  value={currentGridSize}
                  onChange={(e) => {
                    const size = Number(e.target.value);
                    applyWarpSettings(currentPreset, currentBend, size);
                  }}
                  className="bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright text-xs rounded-xs"
                >
                  <option value={2}>2×2</option>
                  <option value={3}>3×3</option>
                  <option value={4}>4×4</option>
                </select>
              </label>

              <button
                type="button"
                onClick={() =>
                  updateTransform({
                    warpGrid: createWarpGrid(
                      transformState.width,
                      transformState.height,
                      currentGridSize,
                      currentGridSize,
                      transformState.x,
                      transformState.y
                    ),
                    warpPreset: 'none',
                  })
                }
                className="px-2 py-0.5 bg-pea-hover hover:bg-pea-border text-pea-text rounded-xs text-ui-xs cursor-pointer"
              >
                Reset
              </button>
            </>
          ) : (
            <>
              {/* Position X & Y */}
              <label className="flex items-center space-x-1">
                <span className="text-pea-text/70">X:</span>
                <NumberField
                  value={Math.round(transformState.x)}
                  onChange={(v) => updateTransform({ x: v })}
                  className="w-14 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
                />
                <span className="text-ui-xs text-pea-text/50">px</span>
              </label>

              <label className="flex items-center space-x-1">
                <span className="text-pea-text/70">Y:</span>
                <NumberField
                  value={Math.round(transformState.y)}
                  onChange={(v) => updateTransform({ y: v })}
                  className="w-14 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
                />
                <span className="text-ui-xs text-pea-text/50">px</span>
              </label>

              {/* Width & Height % */}
              <label className="flex items-center space-x-1 sm:border-l sm:border-pea-border sm:pl-2.5">
                <span className="text-pea-text/70">W:</span>
                <NumberField
                  min={1}
                  value={Math.round(transformState.scaleX * 100)}
                  onChange={(v) => updateTransform({ scaleX: v / 100 })}
                  className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
                />
                <span className="text-ui-xs text-pea-text/50">%</span>
              </label>

              <label className="flex items-center space-x-1">
                <span className="text-pea-text/70">H:</span>
                <NumberField
                  min={1}
                  value={Math.round(transformState.scaleY * 100)}
                  onChange={(v) => updateTransform({ scaleY: v / 100 })}
                  className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
                />
                <span className="text-ui-xs text-pea-text/50">%</span>
              </label>

              {/* Angle */}
              <label className="flex items-center space-x-1 sm:border-l sm:border-pea-border sm:pl-2.5">
                <span className="text-pea-text/70">∠:</span>
                <NumberField
                  value={Math.round((transformState.rotation * 180) / Math.PI)}
                  onChange={(v) => updateTransform({ rotation: (v * Math.PI) / 180 })}
                  className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
                />
                <span className="text-ui-xs text-pea-text/50">°</span>
              </label>

              {/* Skew H & V */}
              <label className="flex items-center space-x-1 sm:border-l sm:border-pea-border sm:pl-2.5">
                <span className="text-pea-text/70">Skew H</span>
                <NumberField
                  value={Math.round(((transformState.skewX ?? 0) * 180) / Math.PI)}
                  onChange={(v) => updateTransform({ skewX: (v * Math.PI) / 180 })}
                  className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
                />
                <span className="text-ui-xs text-pea-text/50">°</span>
              </label>

              <label className="flex items-center space-x-1">
                <span className="text-pea-text/70">V:</span>
                <NumberField
                  value={Math.round(((transformState.skewY ?? 0) * 180) / Math.PI)}
                  onChange={(v) => updateTransform({ skewY: (v * Math.PI) / 180 })}
                  className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
                />
                <span className="text-ui-xs text-pea-text/50">°</span>
              </label>
            </>
          )}

          {/* Commit and Cancel Buttons */}
          <div className="max-md:hidden flex items-center space-x-1.5 sm:border-l sm:border-pea-border sm:pl-3">
            <button
              onClick={() => commitTransform()}
              className="px-2.5 py-0.5 bg-pea-accent hover:bg-pea-accentHover text-pea-onAccent font-medium rounded-xs text-xs flex items-center space-x-1 cursor-pointer transition-colors"
              title="Apply the transform (Enter)"
            >
              <Check size={12} />
              <span>Apply</span>
            </button>
            <button
              onClick={() => cancelTransform()}
              className="px-2.5 py-0.5 bg-pea-hover hover:bg-red-500/30 hover:text-red-300 text-pea-text rounded-xs text-xs flex items-center space-x-1 cursor-pointer transition-colors"
              title="Undo the transform (Esc)"
            >
              <X size={12} />
              <span>Cancel</span>
            </button>
          </div>
        </div>

        <ZoomCompareControls zoom={zoom} />
      </div>
    );
  }

  return (
    <div className="tool-options-bar min-h-9 sm:min-h-8 h-auto py-1 sm:py-0.5 bg-pea-darker border-b border-pea-border flex flex-wrap sm:flex-nowrap items-center justify-between gap-x-2 gap-y-1.5 px-2 sm:px-3 text-xs text-pea-text select-none">
      <span
        title={TOOL_INFO[activeTool].description}
        className="order-1 font-semibold text-pea-bright text-ui-base sm:pr-2.5 sm:border-r sm:border-pea-border shrink-0 select-none"
      >
        {TOOL_INFO[activeTool].name}
      </span>

      {/* Crop has its own Crop and Cancel buttons. */}
      {activeTool !== 'crop' && (
        <button
          type="button"
          onClick={() => setActiveTool('move')}
          className="md:hidden order-2 ml-auto px-3.5 rounded-md bg-pea-bright text-pea-darkest font-semibold cursor-pointer"
        >
          Done
        </button>
      )}

      {/* Left tool options (wraps full-width below the header row on narrow mobile screens so no control clips) */}
      <div className="order-3 sm:order-2 w-full sm:w-auto sm:flex-1 sm:min-w-0 flex flex-wrap items-center max-sm:flex-nowrap max-sm:overflow-x-auto no-scrollbar max-sm:pr-6 max-sm:[mask-image:linear-gradient(to_right,black_88%,transparent)] max-sm:[&_.flex-wrap]:flex-nowrap max-sm:[&_*]:shrink-0 gap-x-2.5 sm:gap-x-3.5 gap-y-1.5 sm:gap-y-1 empty:hidden">

        {/* Move Tool Controls */}
        {activeTool === 'move' && (
          <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1.5 sm:gap-y-1">
            <label className="flex items-center space-x-1.5 cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={toolOptions.autoSelect ?? true}
                onChange={(e) => setToolOptions({ autoSelect: e.target.checked })}
                className="accent-pea-accent cursor-pointer"
              />
              <span title="Clicking the canvas picks the layer under the pointer">Auto-select layer</span>
            </label>
            <label className="flex items-center space-x-1.5 cursor-pointer sm:border-l sm:border-pea-border sm:pl-2.5 shrink-0">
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
              <span title="Show handles to resize and rotate the layer">Transform handles</span>
            </label>

            {/* Alignment Buttons */}
            <div className="flex items-center space-x-0.5 sm:border-l sm:border-pea-border sm:pl-2.5 shrink-0">
              <button
                onClick={() => alignLayer('top')}
                title="Align top edges"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignStartVertical size={13} />
              </button>
              <button
                onClick={() => alignLayer('center-v')}
                title="Align vertical centers"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignCenterVertical size={13} />
              </button>
              <button
                onClick={() => alignLayer('bottom')}
                title="Align bottom edges"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignEndVertical size={13} />
              </button>
              <button
                onClick={() => alignLayer('left')}
                title="Align left edges"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignStartHorizontal size={13} />
              </button>
              <button
                onClick={() => alignLayer('center-h')}
                title="Align horizontal centers"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignCenterHorizontal size={13} />
              </button>
              <button
                onClick={() => alignLayer('right')}
                title="Align right edges"
                className="p-1 text-pea-text hover:text-pea-bright hover:bg-pea-hover rounded transition-colors"
              >
                <AlignEndHorizontal size={13} />
              </button>
            </div>

            {/* 1-Click Subject & Background Actions in the Move toolbar */}
            <AiQuickActions
              canSelectSubject={canSelectSubject}
              canRemoveBg={canRemoveBg}
              aiBusy={aiBusy}
              selectSubject={selectSubject}
              removeBackground={removeBackground}
              className="hidden md:flex items-center space-x-1.5 border-l border-pea-border pl-2.5"
            />
          </div>
        )}

        {(activeTool === 'marquee-rect' ||
          activeTool === 'marquee-ellipse' ||
          activeTool === 'lasso' ||
          activeTool === 'magic-wand' ||
          activeTool === 'quick-selection' ||
          activeTool === 'object-select') && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 sm:gap-y-1">
            <span>Mode</span>
            <SelectionModePicker
              value={toolOptions.selectionMode ?? 'new'}
              onChange={(selectionMode) => setToolOptions({ selectionMode })}
            />
            {activeTool === 'lasso' && (
              <label className="flex items-center space-x-1.5 sm:ml-1">
                <span>Type</span>
                <select
                  value={toolOptions.lassoMode ?? 'freehand'}
                  onChange={(e) => setToolOptions({ lassoMode: e.target.value as ToolOptions['lassoMode'] })}
                  className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden cursor-pointer"
                >
                  <option value="freehand">Freehand: drag around the area</option>
                  <option value="polygonal">Straight edges: click points</option>
                  <option value="magnetic">Magnetic: snaps to edges</option>
                </select>
              </label>
            )}
            {activeTool === 'quick-selection' && (
              <>
                <SizeControl
                  value={toolOptions.brushSize || 20}
                  min={4}
                  onChange={(size) => setToolOptions({ brushSize: size })}
                />
                <label className="flex items-center space-x-1.5">
                  <span title="Higher values let the selection spread to more different colors">Tolerance</span>
                  <NumberField
                    min={4}
                    max={100}
                    value={toolOptions.wandTolerance ?? 32}
                    onChange={(v) =>
                      setToolOptions({ wandTolerance: v })
                    }
                    className="w-12 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs text-right"
                  />
                </label>
              </>
            )}
            <AiQuickActions
              canSelectSubject={canSelectSubject}
              canRemoveBg={canRemoveBg}
              aiBusy={aiBusy}
              selectSubject={selectSubject}
              removeBackground={removeBackground}
              className="flex items-center space-x-1.5 order-first border-l-0 pl-0 ml-0 sm:order-0 sm:ml-1 sm:pl-2 sm:border-l sm:border-pea-border"
            />
          </div>
        )}

        {/* Marquee Options */}
        {(activeTool === 'marquee-rect' || activeTool === 'marquee-ellipse') && (
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>Shape</span>
            <select
              value={activeTool}
              onChange={(e) => setActiveTool(e.target.value as ToolType)}
              className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden"
            >
              <option value="marquee-rect">Rectangle</option>
              <option value="marquee-ellipse">Ellipse</option>
            </select>
          </div>
        )}

        {/* Brush & Clone Stamp Controls */}
        {(activeTool === 'brush' || activeTool === 'clone-stamp' || activeTool === 'history-brush') && (
          <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1.5 sm:gap-y-1">
            {activeTool === 'brush' && <BrushPresetMenu />}
            <SizeControl value={toolOptions.brushSize ?? 30} onChange={(size) => setToolOptions({ brushSize: size })} />

            <label className="flex items-center space-x-1.5 shrink-0">
              <span>Opacity</span>
              <input
                type="range"
                min="0.05"
                max="1.0"
                step="0.05"
                value={toolOptions.brushOpacity}
                onChange={(e) => setToolOptions({ brushOpacity: Number(e.target.value) })}
                className="w-12 sm:w-16 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-8 text-right">
                {Math.round(toolOptions.brushOpacity * 100)}%
              </span>
            </label>

            <label className="flex items-center space-x-1.5 shrink-0">
              <span title="Lower values give a softer edge">Hardness</span>
              <input
                type="range"
                min="0.1"
                max="1.0"
                step="0.05"
                value={toolOptions.brushHardness}
                onChange={(e) => setToolOptions({ brushHardness: Number(e.target.value) })}
                className="w-12 sm:w-16 accent-pea-accent cursor-pointer"
              />
              <span className="font-mono w-7 text-right">
                {Math.round(toolOptions.brushHardness * 100)}%
              </span>
            </label>

            {activeTool === 'clone-stamp' && (
              <>
                <button
                  type="button"
                  aria-pressed={clonePicking}
                  onClick={() => setClonePicking(!clonePicking)}
                  title="Then click the spot to copy from (or hold Alt and click)"
                  className={`px-2 py-0.5 rounded-xs border text-ui-xs cursor-pointer transition-colors ${
                    clonePicking
                      ? 'bg-pea-accent text-pea-onAccent border-pea-accent'
                      : 'bg-pea-darkest text-pea-bright border-pea-border hover:bg-pea-hover'
                  }`}
                >
                  {clonePicking ? 'Click the photo…' : 'Set source'}
                </button>
                <label className="flex items-center space-x-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={toolOptions.cloneAligned ?? true}
                    onChange={(e) => setToolOptions({ cloneAligned: e.target.checked })}
                    className="accent-pea-accent cursor-pointer"
                  />
                  <span title="The source moves along with your brush between strokes">Aligned</span>
                </label>

                <label className="flex items-center space-x-1">
                  <span className="text-pea-text/70" title="Which layers to copy pixels from">Sample from</span>
                  <select
                    value={toolOptions.cloneSample ?? 'current'}
                    onChange={(e) => setToolOptions({ cloneSample: e.target.value as ToolOptions['cloneSample'] })}
                    className="bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright text-xs focus:outline-hidden"
                  >
                    <option value="current">Current layer</option>
                    <option value="all">All layers</option>
                  </select>
                </label>
              </>
            )}
          </div>
        )}

        {/* Brush dynamics: dab spacing and stylus pressure */}
        {activeTool === 'brush' && (
          <MoreOptions label="More brush options">
            <PercentInput
              label="Flow"
              value={toolOptions.brushFlow ?? 1}
              min={1}
              onChange={(brushFlow) => setToolOptions({ brushFlow })}
            />
            <PercentInput
              label="Smooth"
              value={toolOptions.brushSmoothing ?? 0}
              min={0}
              onChange={(brushSmoothing) => setToolOptions({ brushSmoothing })}
            />

            <label className="flex items-center space-x-1.5">
              <span title="Gap between brush dabs. Higher values give a dotted stroke">Spacing</span>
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
              title="Press harder with a pen to paint a thicker line"
              aria-pressed={toolOptions.brushPressureSize ?? true}
              className={`px-2 py-0.5 rounded border text-ui-xs transition-colors ${
                (toolOptions.brushPressureSize ?? true)
                  ? 'border-pea-accent text-pea-bright bg-pea-accent/15'
                  : 'border-pea-border text-pea-muted hover:text-pea-text'
              }`}
            >
              Pressure
            </button>

            <label className="flex items-center space-x-1.5" title="Paint with the grain of paper, canvas or stone">
              <span>Texture</span>
              <select
                value={toolOptions.brushTexture ?? 'none'}
                onChange={(e) =>
                  setToolOptions({ brushTexture: e.target.value as NonNullable<ToolOptions['brushTexture']> })
                }
                className="bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright text-xs cursor-pointer"
              >
                <option value="none">None</option>
                <option value="paper">Paper</option>
                <option value="canvas">Canvas</option>
                <option value="grain">Grain</option>
                <option value="concrete">Stone</option>
              </select>
            </label>
            {(toolOptions.brushTexture ?? 'none') !== 'none' && (
              <PercentInput
                label="Depth"
                value={toolOptions.brushTextureDepth ?? 0.6}
                min={5}
                onChange={(brushTextureDepth) => setToolOptions({ brushTextureDepth })}
              />
            )}

            <BrushTipSelect />

            <label className="flex items-center space-x-1">
              <span title="Mirror each stroke as you paint">Symmetry</span>
              <select
                value={toolOptions.brushSymmetry ?? 'off'}
                onChange={(e) => setToolOptions({ brushSymmetry: e.target.value as ToolOptions['brushSymmetry'] })}
                className="bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright text-xs focus:outline-hidden cursor-pointer"
              >
                <option value="off">Off</option>
                <option value="vertical">Mirror left and right</option>
                <option value="horizontal">Mirror top and bottom</option>
                <option value="quad">4 ways</option>
                <option value="radial-6">6 ways (mandala)</option>
              </select>
            </label>
          </MoreOptions>
        )}

        {/* Eraser Controls */}
        {activeTool === 'eraser' && (
          <div className="flex items-center space-x-3">
            <SizeControl value={toolOptions.eraserSize ?? 30} onChange={(size) => setToolOptions({ eraserSize: size })} />
            <PercentInput
              label="Opacity"
              value={toolOptions.eraserOpacity ?? 1}
              min={1}
              onChange={(eraserOpacity) => setToolOptions({ eraserOpacity })}
            />
            <PercentInput
              label="Hardness"
              value={toolOptions.eraserHardness ?? 1}
              min={5}
              onChange={(eraserHardness) => setToolOptions({ eraserHardness })}
            />
          </div>
        )}

        {/* Spot Healing Brush Controls */}
        {activeTool === 'healing' && (
          <div className="flex items-center space-x-3">
            <SizeControl value={toolOptions.healingSize ?? 30} min={5} onChange={(size) => setToolOptions({ healingSize: size })} />
            <span className="text-ui-xs text-pea-text/70 italic hidden sm:inline">
              Paint over a spot to remove it.
            </span>
          </div>
        )}

        {/* Remove object: optional AI retry */}
        {activeTool === 'remove-object' && <RemoveObjectOptions />}

        {/* Patch Tool Controls */}
        {activeTool === 'patch' && (
          <div className="flex items-center space-x-3">
            <label className="flex items-center space-x-1.5">
              <span title="Which way the pixels move when you drag the selection">Patch</span>
              <select
                value={toolOptions.patchMode ?? 'source'}
                onChange={(e) => setToolOptions({ patchMode: e.target.value as ToolOptions['patchMode'] })}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden"
              >
                <option value="source">Fix the selection with the spot you drag to</option>
                <option value="destination">Copy the selection to the spot you drag to</option>
              </select>
            </label>
            <label className="flex items-center space-x-1.5">
              <span title="Softens the edge of the patch">Feather</span>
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
          <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1.5 sm:gap-y-1">
            <label className="flex items-center space-x-1.5">
              <span>Tool</span>
              <select
                value={activeTool}
                onChange={(e) => setActiveTool(e.target.value as ToolType)}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden"
              >
                <option value="dodge">Dodge: lighten</option>
                <option value="burn">Burn: darken</option>
                <option value="sponge">Sponge: change color strength</option>
              </select>
            </label>

            {activeTool === 'sponge' ? (
              <>
                <label className="flex items-center space-x-1.5">
                  <span>Mode</span>
                  <select
                    value={toolOptions.spongeMode ?? 'desaturate'}
                    onChange={(e) => setToolOptions({ spongeMode: e.target.value as ToolOptions['spongeMode'] })}
                    className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden"
                  >
                    <option value="desaturate">Weaker colors</option>
                    <option value="saturate">Stronger colors</option>
                  </select>
                </label>

                <label className="flex items-center space-x-1.5">
                  <span title="How fast the effect builds up as you go over the same spot">Flow</span>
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
                  <span title="Which tones are changed">Range</span>
                  <select
                    value={toolOptions.dodgeBurnRange ?? 'midtones'}
                    onChange={(e) => setToolOptions({ dodgeBurnRange: e.target.value as ToolOptions['dodgeBurnRange'] })}
                    className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden"
                  >
                    <option value="shadows">Shadows</option>
                    <option value="midtones">Midtones</option>
                    <option value="highlights">Highlights</option>
                  </select>
                </label>

                <label className="flex items-center space-x-1.5">
                  <span title="How strong each stroke is">Exposure</span>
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

            <SizeControl value={toolOptions.brushSize ?? 30} min={5} onChange={(size) => setToolOptions({ brushSize: size })} />
          </div>
        )}

        {/* Blur, Sharpen & Smudge Controls */}
        {(activeTool === 'blur' || activeTool === 'sharpen' || activeTool === 'smudge') && (
          <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1.5 sm:gap-y-1">
            <label className="flex items-center space-x-1.5">
              <span>Tool</span>
              <select
                value={activeTool}
                onChange={(e) => setActiveTool(e.target.value as ToolType)}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden"
              >
                <option value="blur">Blur</option>
                <option value="sharpen">Sharpen</option>
                <option value="smudge">Smudge</option>
              </select>
            </label>

            <SizeControl value={toolOptions.blurSharpenSize ?? 30} min={5} onChange={(size) => setToolOptions({ blurSharpenSize: size })} />

            <label className="flex items-center space-x-1.5">
              <span title="How much each stroke changes the pixels">Strength</span>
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
            <span title="Higher values select a wider range of colors">Tolerance</span>
            <NumberField
              min={0}
              max={255}
              value={toolOptions.tolerance}
              onChange={(v) => setToolOptions({ tolerance: v })}
              className="w-14 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono text-xs focus:outline-hidden"
            />
          </div>
        )}

        {/* Magic Wand Controls */}
        {activeTool === 'magic-wand' && (
          <div className="flex items-center space-x-4">
            <label className="flex items-center space-x-1.5">
              <span title="Higher values select a wider range of colors">Tolerance</span>
              <NumberField
                min={0}
                max={100}
                value={toolOptions.wandTolerance ?? 32}
                onChange={(v) =>
                  setToolOptions({ wandTolerance: v })
                }
                className="w-14 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono text-xs focus:outline-hidden"
              />
            </label>

            <label className="flex items-center space-x-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={toolOptions.wandContiguous ?? true}
                onChange={(e) => setToolOptions({ wandContiguous: e.target.checked })}
                className="accent-pea-accent cursor-pointer rounded-xs"
              />
              <span className="text-pea-bright" title="Only select matching colors that touch the spot you click">Connected only</span>
            </label>

          </div>
        )}

        {/* Magic Eraser Controls */}
        {activeTool === 'magic-eraser' && (
          <div className="flex items-center space-x-4">
            <label className="flex items-center space-x-1.5">
              <span title="Higher values erase a wider range of shades around the color you click">Tolerance</span>
              <NumberField
                min={0}
                max={100}
                value={toolOptions.magicEraserTolerance ?? 25}
                onChange={(v) =>
                  setToolOptions({ magicEraserTolerance: v })
                }
                className="w-14 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono text-xs focus:outline-hidden"
              />
            </label>
            <label className="flex items-center space-x-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={toolOptions.magicEraserContiguous ?? true}
                onChange={(e) => setToolOptions({ magicEraserContiguous: e.target.checked })}
                className="accent-pea-accent cursor-pointer rounded-xs"
              />
              <span className="text-pea-bright" title="Only erase matching colors that touch the spot you click">
                Connected only
              </span>
            </label>
            <label className="flex items-center space-x-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={toolOptions.magicEraserSmooth ?? true}
                onChange={(e) => setToolOptions({ magicEraserSmooth: e.target.checked })}
                className="accent-pea-accent cursor-pointer rounded-xs"
              />
              <span className="text-pea-bright" title="Fade the border pixels so the edge is not hard and jagged">
                Smooth edges
              </span>
            </label>
          </div>
        )}

        {/* Shape Controls */}
        {activeTool.startsWith('shape-') && (
          <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1.5 sm:gap-y-1">
            <label className="flex items-center space-x-1.5">
              <span>Type</span>
              <select
                value={activeTool}
                onChange={(e) => setActiveTool(e.target.value as ToolType)}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden"
              >
                <option value="shape-rect">Rectangle</option>
                <option value="shape-ellipse">Ellipse</option>
                <option value="shape-line">Line</option>
                <option value="shape-custom">Custom shape</option>
              </select>
            </label>

            {activeTool === 'shape-custom' && (
              <label className="flex items-center space-x-1.5">
                <span>Shape</span>
                <select
                  value={toolOptions.customShapeId || 'heart'}
                  onChange={(e) => setToolOptions({ customShapeId: e.target.value })}
                  className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden cursor-pointer"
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
              <span>Fill</span>
              <input
                type="color"
                value={safeHexColor(toolOptions.shapeFillColor, '#3b82f6')}
                onChange={(e) => setToolOptions({ shapeFillColor: e.target.value })}
                className="w-5 h-5 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
              />
            </label>

            <label className="flex items-center space-x-1.5">
              <span title="Outline color">Outline</span>
              <input
                type="color"
                value={safeHexColor(toolOptions.shapeStrokeColor, '#ffffff')}
                onChange={(e) => setToolOptions({ shapeStrokeColor: e.target.value })}
                className="w-5 h-5 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
              />
            </label>

            <label className="flex items-center space-x-1.5">
              <span>Width</span>
              <NumberField
                min={0}
                value={toolOptions.shapeStrokeWidth}
                onChange={(v) => setToolOptions({ shapeStrokeWidth: v })}
                className="w-12 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono focus:outline-hidden"
              />
            </label>

            {(activeTool === 'shape-rect' ||
              activeTool === 'shape-ellipse' ||
              activeTool === 'shape-line' ||
              activeTool === 'shape-custom') && (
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
                <span title="Corner roundness">Corners</span>
                <NumberField
                  min={0}
                  value={toolOptions.shapeCornerRadius ?? 0}
                  onChange={(v) =>
                    setToolOptions({ shapeCornerRadius: v })
                  }
                  className="w-12 bg-pea-darkest border border-pea-border px-1.5 py-0.5 text-pea-bright font-mono focus:outline-hidden"
                />
              </label>
            )}
          </div>
        )}

        {/* Gradient Controls */}
        {activeTool === 'gradient' && (
          <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1.5 sm:gap-y-1">
            {/* Gradient Swatch Preview */}
            <div
              className="w-16 h-5 border border-pea-border rounded-xs shadow-inner cursor-pointer"
              title="Swap the start and end colors"
              style={{
                background: `linear-gradient(to right, ${
                  toolOptions.gradientReverse ? backgroundColor : foregroundColor
                }, ${toolOptions.gradientReverse ? foregroundColor : backgroundColor})`,
              }}
              onClick={() => setToolOptions({ gradientReverse: !toolOptions.gradientReverse })}
            />

            {/* Gradient Style / Type */}
            <div className="flex items-center space-x-1.5">
              <span>Type</span>
              <select
                value={toolOptions.gradientType || 'linear'}
                onChange={(e) => setToolOptions({ gradientType: e.target.value as ToolOptions['gradientType'] })}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden"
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
              <span title="How the gradient mixes with the pixels under it">Blend</span>
              <select
                value={toolOptions.gradientBlendMode || 'source-over'}
                onChange={(e) => setToolOptions({ gradientBlendMode: e.target.value as BlendMode })}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden"
              >
                {BLEND_MODE_OPTIONS.map((b) => (
                  <option key={b.value} value={b.value}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Opacity */}
            <label className="flex items-center space-x-1.5">
              <span>Opacity</span>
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
              <span title="Adds fine noise to avoid visible color bands">Smooth banding</span>
            </label>

            {/* New Fill Layer button */}
            <button
              onClick={() => createGradientFillLayer()}
              className="px-2 py-0.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs cursor-pointer flex items-center space-x-1"
            >
              <span title="Add a new layer filled with this gradient">Fill a new layer</span>
            </button>
          </div>
        )}

        {/* Pen Tool Controls */}
        {activeTool === 'pen' && (
          <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-3 gap-y-1.5 sm:gap-y-1">
            <div className="flex items-center space-x-1.5">
              <span>Mode</span>
              <select
                value={toolOptions.penMode ?? 'path'}
                onChange={(e) => setToolOptions({ penMode: e.target.value as ToolOptions['penMode'] })}
                className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden"
              >
                <option value="path">Path</option>
                <option value="shape">Shape</option>
              </select>
            </div>

            <button
              onClick={() => convertPathToSelection()}
              className="px-2 py-0.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs cursor-pointer"
            >
              <span>Make selection</span>
            </button>

            <button
              onClick={() => {
                const r = useEditorStore.getState().addVectorMaskFromPath();
                if (r === 'not-closed') notify('Close the path first: click its first point', 'warn');
                else if (r === 'no-path') notify('Draw a closed path first', 'warn');
                else if (r === 'no-layer') notify('Pick an unlocked layer first', 'warn');
                else notify('Vector mask added. Edit the path and the mask follows.', 'success');
              }}
              title="Mask the active layer with this path; editing the path updates the mask"
              className="px-2 py-0.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs cursor-pointer"
            >
              <span>Vector mask</span>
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
          <div className="flex flex-wrap items-center gap-x-2 sm:gap-x-2.5 gap-y-1.5 sm:gap-y-1">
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
              <span>Size</span>
              <NumberField
                min={8}
                value={toolOptions.fontSize}
                onChange={(sz) => {
                  setToolOptions({ fontSize: sz });
                  const state = useEditorStore.getState();
                  const active = state.layers.find((l) => l.id === state.activeLayerId);
                  if (active && active.type === 'text') {
                    state.updateTextLayer(active.id, { fontSize: sz, lineHeight: Math.round(sz * 1.25) });
                  }
                }}
                className="w-13 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs focus:outline-hidden"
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
                  toolOptions.textBold ? 'bg-pea-accent text-pea-onAccent' : 'text-pea-text hover:text-white'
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
                  toolOptions.textItalic ? 'bg-pea-accent text-pea-onAccent' : 'text-pea-text hover:text-white'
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
                title="Align left"
                className={`p-0.5 rounded-2xs ${
                  toolOptions.textAlign !== 'center' && toolOptions.textAlign !== 'right'
                    ? 'bg-pea-accent text-pea-onAccent'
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
                title="Center"
                className={`p-0.5 rounded-2xs ${
                  toolOptions.textAlign === 'center' ? 'bg-pea-accent text-pea-onAccent' : 'text-pea-text hover:text-white'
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
                title="Align right"
                className={`p-0.5 rounded-2xs ${
                  toolOptions.textAlign === 'right' ? 'bg-pea-accent text-pea-onAccent' : 'text-pea-text hover:text-white'
                }`}
              >
                <AlignRight size={12} />
              </button>
            </div>

            {/* Color */}
            <label className="flex items-center space-x-1">
              <span>Color</span>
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
              <span className="text-ui-xs text-pea-muted">Outline</span>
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
                title="Outline color"
                className="w-5 h-5 bg-transparent border border-pea-border rounded-xs cursor-pointer p-0"
              />
              <NumberField
                min={0}
                value={toolOptions.textStrokeWidth ?? 0}
                onChange={(sW) => {
                  setToolOptions({ textStrokeWidth: sW });
                  const state = useEditorStore.getState();
                  const active = state.layers.find((l) => l.id === state.activeLayerId);
                  if (active && active.type === 'text') {
                    state.updateTextLayer(active.id, { strokeWidth: sW });
                  }
                }}
                title="Outline width. 0 means no outline"
                className="w-10 bg-pea-darkest border border-pea-border px-1 py-0.5 text-pea-bright font-mono text-xs focus:outline-hidden"
              />
            </div>

            {/* Edit Text Dialog button */}
            <button
              type="button"
              onClick={() => {
                const state = useEditorStore.getState();
                state.openTextEditor();
              }}
              className="px-2 py-0.5 bg-pea-hover hover:bg-pea-accent hover:text-pea-onAccent text-pea-bright rounded-xs text-xs flex items-center space-x-1 cursor-pointer"
            >
              <Type size={12} />
              <span>Edit text</span>
            </button>
          </div>
        )}

        {/* Crop Controls */}
        {activeTool === 'crop' && (
          <div className="flex flex-wrap items-center gap-x-2.5 sm:gap-x-3 gap-y-1.5 sm:gap-y-1">
            <span title="Keep the crop at a fixed shape">Ratio</span>
            <select
              aria-label="Crop ratio"
              value={toolOptions.cropAspect}
              onChange={(e) => setToolOptions({ cropAspect: e.target.value as ToolOptions['cropAspect'] })}
              className="bg-pea-darkest border border-pea-border px-2 py-0.5 text-pea-bright text-xs focus:outline-hidden"
            >
              {CROP_ASPECTS.map(({ id, label }) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => useEditorStore.getState().openModal('straighten')}
              title="Fix a tilted horizon by turning the image a few degrees"
              className="max-sm:order-last px-2.5 py-0.5 bg-pea-darkest hover:bg-pea-hover border border-pea-border text-pea-bright rounded-xs text-xs cursor-pointer"
            >
              Straighten…
            </button>

            <button
              onClick={() => {
                const state = useEditorStore.getState();
                const rect = state.cropRect || { x: 0, y: 0, width: state.document.width, height: state.document.height };
                state.executeCrop(rect);
              }}
              className="px-2.5 py-0.5 bg-pea-accent hover:bg-pea-accentHover text-pea-onAccent font-medium rounded-xs text-xs flex items-center space-x-1 cursor-pointer"
            >
              <span>Crop</span>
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

      <ZoomCompareControls
        zoom={zoom}
        hasDocument={hasDocument}
        canUndo={history.canUndo()}
        canRedo={history.canRedo()}
        undo={undo}
        redo={redo}
        beforeAfterMode={beforeAfterMode}
        toggleBeforeAfter={toggleBeforeAfter}
        showCompareAndHistory
      />
    </div>
  );
};
