import React, { useMemo, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ToolType } from '../../types/editor';
import { TOOL_INFO } from '../../config/toolInfo';
import { notify } from '../common/ToastContainer';
import { ColorSwatches } from './ColorSwatches';
import { EscapeToCancel } from '../common/EscapeToCancel';
import { canInspectLayerForAi, canMutateRasterLayerForAi } from '../../core/ai/layerGuards';
import {
  getAllToolItems,
  isToolItemActive,
  resolveToolSelection,
} from './toolDefinitions';
import {
  Move,
  Paintbrush,
  Eraser,
  SquareDashed,
  Crop,
  Type,
  Undo2,
  Redo2,
  MoreHorizontal,
  X,
  Scan,
  Scissors,
} from 'lucide-react';

interface QuickBarTool {
  id: ToolType;
  label: string;
  icon: React.ReactNode;
}

const PRIMARY_TOOLS: QuickBarTool[] = [
  { id: 'move', label: TOOL_INFO.move.name, icon: <Move size={18} /> },
  { id: 'brush', label: TOOL_INFO.brush.name, icon: <Paintbrush size={18} /> },
  { id: 'eraser', label: TOOL_INFO.eraser.name, icon: <Eraser size={18} /> },
  { id: 'marquee-rect', label: TOOL_INFO['marquee-rect'].name, icon: <SquareDashed size={18} /> },
  { id: 'crop', label: TOOL_INFO.crop.name, icon: <Crop size={18} /> },
  { id: 'text', label: TOOL_INFO.text.name, icon: <Type size={18} /> },
];

/**
 * Fixed-slot bottom action bar shown below the `md` (768px) breakpoint.
 * Keeps primary tools, Undo/Redo, and a "More" sheet of all tools
 * within thumb reach without overlapping the viewport.
 */
export const MobileBottomToolbar: React.FC = () => {
  const {
    activeTool,
    setActiveTool,
    hasDocument,
    history,
    historyEntries: _historyEntries,
    undo,
    redo,
    quickMaskMode,
    toggleQuickMask,
    selectSubject,
    removeBackground,
    aiBusy,
    layers,
    activeLayerId,
  } = useEditorStore();

  const activeLayer = layers.find((l) => l.id === activeLayerId);
  const canSelectSubject = hasDocument && canInspectLayerForAi(activeLayer);
  const canRemoveBg = hasDocument && canMutateRasterLayerForAi(activeLayer);

  const [moreOpen, setMoreOpen] = useState(false);
  // Every tool on its own, as the sheet has no group menu (see getAllToolItems).
  const allTools = useMemo(() => getAllToolItems(18), []);

  const canUndo = hasDocument && history.canUndo();
  const canRedo = hasDocument && history.canRedo();

  const runAiAction = async (
    action: () => Promise<boolean>,
    success: string,
    failure: string
  ) => {
    setMoreOpen(false);
    if (await action()) notify(success, 'success');
    else notify(failure, 'warn');
  };

  const handleSelectTool = (itemId: ToolType) => {
    setActiveTool(resolveToolSelection(itemId, activeTool));
    setMoreOpen(false);
  };

  return (
    <>
      <nav
        aria-label="Mobile toolbar"
        className="md:hidden h-16 bg-pea-darker border-t border-pea-border flex items-center px-1.5 shrink-0 select-none z-40"
      >
        <div className="flex-1 min-w-0 flex items-center gap-0.5 overflow-x-auto no-scrollbar">
          {PRIMARY_TOOLS.map((tool) => {
            const isActive = isToolItemActive(tool.id, activeTool);
            return (
              <button
                key={tool.id}
                type="button"
                onClick={() => handleSelectTool(tool.id)}
                aria-label={tool.label}
                aria-pressed={isActive}
                title={tool.label}
                className={`min-w-[46px] min-h-[46px] shrink-0 flex items-center justify-center rounded-md active:scale-90 transition-[transform,background-color,color,border-color] cursor-pointer touch-manipulation ${
                  isActive
                    ? 'bg-pea-hover text-pea-bright border border-pea-accent/60'
                    : 'text-pea-text hover:bg-pea-hover/60 hover:text-pea-bright'
                }`}
              >
                {tool.icon}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-0.5 pl-1 ml-1 border-l border-pea-border shrink-0">
          <button
            type="button"
            onClick={() => undo()}
            disabled={!canUndo}
            aria-label="Undo"
            title="Undo"
            className="min-w-[46px] min-h-[46px] shrink-0 flex items-center justify-center rounded-md active:scale-90 transition-transform text-pea-text hover:bg-pea-hover/60 hover:text-pea-bright disabled:opacity-30 cursor-pointer touch-manipulation"
          >
            <Undo2 size={18} />
          </button>

          <button
            type="button"
            onClick={() => redo()}
            disabled={!canRedo}
            aria-label="Redo"
            title="Redo"
            className="min-w-[46px] min-h-[46px] shrink-0 flex items-center justify-center rounded-md active:scale-90 transition-transform text-pea-text hover:bg-pea-hover/60 hover:text-pea-bright disabled:opacity-30 cursor-pointer touch-manipulation"
          >
            <Redo2 size={18} />
          </button>

          <button
            type="button"
            onClick={() => setMoreOpen(true)}
            aria-label="More tools"
            aria-expanded={moreOpen}
            title="More tools"
            className={`min-w-[46px] min-h-[46px] shrink-0 flex items-center justify-center rounded-md active:scale-90 transition-[transform,background-color,color,border-color] cursor-pointer touch-manipulation ${
              moreOpen
                ? 'bg-pea-hover text-pea-bright border border-pea-accent/60'
                : 'text-pea-text hover:bg-pea-hover/60 hover:text-pea-bright'
            }`}
          >
            <MoreHorizontal size={18} />
          </button>
        </div>
      </nav>

      {/* Bottom sheet with full tool list, ColorSwatches, and Quick Mask */}
      {moreOpen && (
        <div className="fixed inset-0 z-155 flex flex-col justify-end md:hidden">
          <EscapeToCancel onEscape={() => setMoreOpen(false)} />
          <div
            onClick={() => setMoreOpen(false)}
            aria-hidden="true"
            className="fixed inset-0 bg-black/60 backdrop-blur-2xs animate-backdrop-enter"
          />

          <div
            role="dialog"
            aria-modal="true"
            aria-label="All tools"
            className="relative z-10 bg-pea-panel border-t border-pea-border rounded-t-xl shadow-modal max-h-[78vh] flex flex-col pb-[env(safe-area-inset-bottom)] animate-sheet-enter"
          >
            <div className="flex items-center justify-between px-4 py-2.5 border-b border-pea-border bg-pea-darker rounded-t-xl">
              <span className="text-xs font-semibold text-pea-bright">
                All tools
              </span>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Close tools sheet"
                className="min-w-[44px] min-h-[44px] flex items-center justify-center text-pea-text hover:text-pea-bright rounded-sm cursor-pointer touch-manipulation"
              >
                <X size={18} />
              </button>
            </div>

            <div className="px-3 pt-3 grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canSelectSubject || aiBusy}
                title={
                  canSelectSubject
                    ? 'Select the main subject of the image automatically'
                    : 'Pick an image layer first. This does not work on groups or adjustment layers'
                }
                onClick={() =>
                  runAiAction(selectSubject, 'Subject selected', 'No clear subject found to select')
                }
                className="min-h-[48px] rounded-md border border-pea-border bg-pea-darker/60 flex items-center justify-center gap-2 text-xs text-pea-bright hover:bg-pea-hover disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer touch-manipulation"
              >
                <Scan size={16} className="text-pea-accent" />
                <span>Select subject</span>
              </button>
              <button
                type="button"
                disabled={!canRemoveBg || aiBusy}
                title={
                  canRemoveBg
                    ? 'Cut out the subject and remove the background of this layer'
                    : 'Pick an unlocked image layer first'
                }
                onClick={() =>
                  runAiAction(
                    removeBackground,
                    'Background removed',
                    'No clear subject found to cut out'
                  )
                }
                className="min-h-[48px] rounded-md border border-pea-border bg-pea-darker/60 flex items-center justify-center gap-2 text-xs text-pea-bright hover:bg-pea-hover disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer touch-manipulation"
              >
                <Scissors size={16} />
                <span>Remove background</span>
              </button>
            </div>

            <div className="p-3 overflow-y-auto grid grid-cols-3 gap-2">
              {allTools.map((t) => {
                const isActive = activeTool === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => {
                      setActiveTool(t.id);
                      setMoreOpen(false);
                    }}
                    aria-label={t.label}
                    aria-pressed={isActive}
                    className={`min-h-[48px] px-2.5 py-2 rounded-md border flex items-center gap-2 text-left text-xs transition-colors cursor-pointer touch-manipulation ${
                      isActive
                        ? 'bg-pea-hover text-pea-bright border-pea-accent font-medium'
                        : 'bg-pea-darker/60 text-pea-text border-pea-border hover:bg-pea-hover hover:text-pea-bright'
                    }`}
                  >
                    <span className="shrink-0">{t.icon}</span>
                    <span className="line-clamp-2 leading-tight">{t.label.replace(/ Tool$/, '')}</span>
                  </button>
                );
              })}
            </div>

            <div className="px-4 py-3 border-t border-pea-border bg-pea-darker/70 flex items-center justify-between gap-4">
              <div className="flex items-center">
                <ColorSwatches />
              </div>

              <button
                type="button"
                onClick={() => {
                  toggleQuickMask();
                  setMoreOpen(false);
                }}
                aria-label={quickMaskMode ? 'Exit quick mask mode' : 'Enter quick mask mode'}
                aria-pressed={quickMaskMode}
                className={`min-h-[44px] px-3 py-2 rounded-md border flex items-center gap-2 text-xs transition-colors cursor-pointer touch-manipulation ${
                  quickMaskMode
                    ? 'bg-red-500/20 text-red-400 border-red-500/40'
                    : 'bg-pea-panel text-pea-text border-pea-border hover:text-pea-bright'
                }`}
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="3 3" />
                  <circle cx="12" cy="12" r="5" fill={quickMaskMode ? 'currentColor' : 'none'} />
                </svg>
                <span>Quick mask</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
