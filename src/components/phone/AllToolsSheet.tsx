import React, { useMemo } from 'react';
import { X } from 'lucide-react';
import { useEditorStore } from '../../store/useEditorStore';
import { EscapeToCancel } from '../common/EscapeToCancel';
import { ColorSwatches } from '../tooldock/ColorSwatches';
import { getAllToolItems } from '../tooldock/toolDefinitions';

/** Every tool by name, for people who know what they are looking for. */
export const AllToolsSheet: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  const { activeTool, setActiveTool, quickMaskMode, toggleQuickMask } = useEditorStore();
  // Every tool on its own, as the sheet has no group menu (see getAllToolItems).
  const allTools = useMemo(() => getAllToolItems(18), []);

  return (
    <div className="fixed inset-0 z-155 flex flex-col justify-end md:hidden">
      <EscapeToCancel onEscape={onClose} />
      <div
        onClick={onClose}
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
            onClick={onClose}
            aria-label="Close tools sheet"
            className="min-w-[44px] min-h-[44px] flex items-center justify-center text-pea-text hover:text-pea-bright rounded-sm cursor-pointer touch-manipulation"
          >
            <X size={18} />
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
                  onClose();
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
              onClose();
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
  );
};
