import React, { useEffect, useRef, useState } from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { ToolType } from '../../types/editor';
import { ColorSwatches } from './ColorSwatches';
import { useLongPress } from '../../hooks/useLongPress';
import { isMobileOrTouchDevice } from '../../utils/canvasHelper';
import { TOOL_INFO } from '../../config/toolInfo';
import {
  useToolItems,
  isToolItemActive,
  resolveToolSelection,
  openToolMenuAt,
} from './toolDefinitions';

const TOOLTIP_DELAY_MS = 400;

interface TipState {
  tool: ToolType;
  hotkey: string;
  hasSubTools: boolean;
  top: number;
  left: number;
}

export const ToolDock: React.FC = () => {
  const { activeTool, setActiveTool, quickMaskMode, toggleQuickMask } = useEditorStore();
  const touchHint = isMobileOrTouchDevice();
  const tools = useToolItems(15);
  const [tip, setTip] = useState<TipState | null>(null);
  const tipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Which tool the finger is currently holding; the long press callback only
  // receives coordinates, so the tool travels through a ref.
  const pressedToolRef = useRef<ToolType | null>(null);
  const longPress = useLongPress((x, y) => {
    const toolId = pressedToolRef.current;
    if (toolId) openToolMenuAt(x, y, toolId);
  });

  const hideTip = () => {
    if (tipTimer.current) clearTimeout(tipTimer.current);
    tipTimer.current = null;
    setTip(null);
  };

  useEffect(() => () => {
    if (tipTimer.current) clearTimeout(tipTimer.current);
  }, []);

  const showTipSoon = (el: HTMLElement, next: Omit<TipState, 'top' | 'left'>) => {
    if (touchHint) return;
    if (tipTimer.current) clearTimeout(tipTimer.current);
    // Moving between tools while a tip is already up switches it at once.
    const delay = tip ? 0 : TOOLTIP_DELAY_MS;
    tipTimer.current = setTimeout(() => {
      const r = el.getBoundingClientRect();
      setTip({ ...next, top: r.top + r.height / 2, left: r.right + 8 });
    }, delay);
  };

  return (
    <div className="hidden md:flex w-10 bg-pea-darker border-r border-pea-border flex-col items-center py-1 select-none z-30 overflow-y-auto overflow-x-hidden shrink-0 scrollbar-none [&::-webkit-scrollbar]:hidden">
      <div className="flex flex-col items-center gap-0.5" role="toolbar" aria-label="Tools" aria-orientation="vertical">
        {tools.map((t, i) => {
          const isActive = isToolItemActive(t.id, activeTool);
          const newGroup = i > 0 && t.group !== tools[i - 1].group;
          const shown = isActive ? activeTool : t.id;

          return (
            <React.Fragment key={t.id}>
              {newGroup && <div aria-hidden="true" className="w-5 h-px bg-pea-border my-1" />}
              <button
                type="button"
                aria-label={`${t.label} (${t.hotkey})`}
                aria-pressed={isActive}
                onClick={() => {
                  hideTip();
                  setActiveTool(resolveToolSelection(t.id, activeTool));
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  hideTip();
                  openToolMenuAt(e.clientX + 10, e.clientY - 10, t.id);
                }}
                onMouseEnter={(e) =>
                  showTipSoon(e.currentTarget, { tool: shown, hotkey: t.hotkey, hasSubTools: !!t.hasSubTools })
                }
                onMouseLeave={hideTip}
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
                className={`w-9 h-9 sm:w-8 sm:h-8 relative flex items-center justify-center rounded-xs transition-[background-color,color,box-shadow,scale] duration-150 active:scale-90 motion-reduce:active:scale-100 cursor-pointer touch-manipulation ${
                  isActive
                    ? 'bg-pea-accent/35 text-white shadow-[inset_0_0_0_1px_rgb(var(--color-accent))]'
                    : 'text-pea-text hover:bg-pea-hover hover:text-pea-bright'
                }`}
              >
                {t.icon}
                {t.hasSubTools && (
                  <div className="absolute bottom-0.5 right-0.5 w-0 h-0 border-l-[3px] border-l-transparent border-b-[3px] border-b-current opacity-50 pointer-events-none" />
                )}
              </button>
            </React.Fragment>
          );
        })}
      </div>

      <ColorSwatches />

      {/* Quick Mask Mode Toggle Button */}
      <div className="mt-2 pt-1 border-t border-pea-border/50 flex flex-col items-center">
        <button
          type="button"
          onClick={toggleQuickMask}
          aria-pressed={quickMaskMode}
          title={
            quickMaskMode
              ? 'Leave quick mask (Q): turn the painted mask back into a selection'
              : 'Quick mask (Q): paint to make a selection'
          }
          className={`w-9 h-9 sm:w-8 sm:h-8 flex items-center justify-center rounded-xs transition-colors duration-150 cursor-pointer touch-manipulation ${
            quickMaskMode
              ? 'bg-red-500/20 text-red-400 border border-red-500/40 shadow-2xs'
              : 'text-pea-text hover:bg-pea-hover hover:text-pea-bright'
          }`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="3 3" />
            <circle cx="12" cy="12" r="5" fill={quickMaskMode ? 'currentColor' : 'none'} />
          </svg>
        </button>
      </div>

      {tip && (
        <div
          role="tooltip"
          className="fixed z-200 pointer-events-none -translate-y-1/2 max-w-64 rounded-xs border border-pea-active bg-pea-hover px-2.5 py-1.5 shadow-popover animate-menu-pop"
          style={{ top: tip.top, left: tip.left }}
        >
          <div className="flex items-center gap-2 text-ui-base text-pea-bright font-medium">
            <span>{TOOL_INFO[tip.tool].name}</span>
            <kbd className="font-sans text-ui-xs text-pea-muted">{tip.hotkey}</kbd>
          </div>
          <div className="text-ui-sm text-pea-text">{TOOL_INFO[tip.tool].description}</div>
          {tip.hasSubTools && <div className="text-ui-xs text-pea-muted mt-0.5">Right-click for more tools</div>}
        </div>
      )}
    </div>
  );
};
