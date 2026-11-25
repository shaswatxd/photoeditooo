import React, { useRef } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ToolType } from '../../types/editor';
import { ColorSwatches } from './ColorSwatches';
import { useLongPress } from '../../hooks/useLongPress';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import {
  useToolItems,
  isToolItemActive,
  resolveToolSelection,
  openToolMenuAt,
} from './toolDefinitions';

export const ToolDock: React.FC = () => {
  const { activeTool, setActiveTool, quickMaskMode, toggleQuickMask } = useEditorStore();
  const touchHint = isMobileOrTouchDevice();
  const tools = useToolItems(15);

  // Which tool the finger is currently holding; the long press callback only
  // receives coordinates, so the tool travels through a ref.
  const pressedToolRef = useRef<ToolType | null>(null);
  const longPress = useLongPress((x, y) => {
    const toolId = pressedToolRef.current;
    if (toolId) openToolMenuAt(x, y, toolId);
  });

  return (
    <div className="hidden md:flex w-10 bg-pea-darker border-r border-pea-border flex-col items-center py-1 select-none z-30 overflow-y-auto overflow-x-hidden shrink-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div className="flex flex-col space-y-0.5">
        {tools.map((t) => {
          const isActive = isToolItemActive(t.id, activeTool);

          return (
            <button
              key={t.id}
              onClick={() => setActiveTool(resolveToolSelection(t.id, activeTool))}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                openToolMenuAt(e.clientX + 10, e.clientY - 10, t.id);
              }}
              onPointerDown={(e) => {
                // Only tools with a sub-tool group have anything to show.
                pressedToolRef.current = t.hasSubTools ? t.id : null;
                longPress.onPointerDown(e);
              }}
              onPointerMove={longPress.onPointerMove}
              onPointerUp={longPress.onPointerUp}
              onPointerLeave={longPress.onPointerLeave}
              onPointerCancel={longPress.onPointerCancel}
              onClickCapture={longPress.onClickCapture}
              title={`${t.label} (${t.hotkey}) — ${touchHint ? 'Long-press' : 'Right-click'} for options`}
              className={`w-9 h-9 sm:w-7 sm:h-7 relative flex items-center justify-center rounded-xs transition-colors cursor-pointer touch-manipulation ${
                isActive
                  ? 'bg-pea-hover text-pea-bright border border-pea-border'
                  : 'text-pea-text hover:bg-pea-hover/60 hover:text-pea-bright'
              }`}
            >
              {t.icon}
              {t.hasSubTools && (
                <div className="absolute bottom-0.5 right-0.5 w-0 h-0 border-l-[3px] border-l-transparent border-b-[3px] border-b-pea-text/60 pointer-events-none" />
              )}
            </button>
          );
        })}
      </div>

      <ColorSwatches />

      {/* Quick Mask Mode Toggle Button */}
      <div className="mt-2 pt-1 border-t border-pea-border/50 flex flex-col items-center">
        <button
          onClick={toggleQuickMask}
          title={quickMaskMode ? 'Standard Mode (Q) — Exit Quick Mask' : 'Edit in Quick Mask Mode (Q)'}
          className={`w-9 h-9 sm:w-7 sm:h-7 flex items-center justify-center rounded-xs transition-colors cursor-pointer touch-manipulation ${
            quickMaskMode
              ? 'bg-red-500/20 text-red-400 border border-red-500/40 shadow-xs'
              : 'text-pea-text hover:bg-pea-hover/60 hover:text-pea-bright'
          }`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="3 3" />
            <circle cx="12" cy="12" r="5" fill={quickMaskMode ? 'currentColor' : 'none'} />
          </svg>
        </button>
      </div>
    </div>
  );
};
