import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { Brush, History, RotateCcw } from 'lucide-react';
import { useHistoryBrushStore } from '../../store/useHistoryBrushStore';

export const HistoryPanel: React.FC = () => {
  const { historyEntries, history, jumpToHistory } = useEditorStore();
  const currentIndex = history.getCurrentIndex();
  const { sourceId, setSource } = useHistoryBrushStore();
  // The History brush paints from the chosen step, or the first one.
  const source = historyEntries.some((e) => e.id === sourceId) ? sourceId : historyEntries[0]?.id;

  return (
    <div className="flex flex-col h-full text-xs text-pea-text select-none bg-pea-panel">
      <div className="p-2 border-b border-pea-border bg-pea-darker/50 flex items-center justify-between text-ui-xs font-medium text-pea-bright">
        <span className="flex items-center space-x-1.5">
          <History size={13} />
          <span>History states</span>
        </span>
        <span className="text-ui-xs text-pea-text/60 font-mono">
          {currentIndex + 1} / {historyEntries.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-pea-border/40">
        {historyEntries.length === 0 && (
          <div className="p-4 text-center text-pea-text/50 text-ui-xs">
            No history states yet
          </div>
        )}
        {historyEntries.map((entry, idx) => {
          const isActive = idx === currentIndex;
          const isFuture = idx > currentIndex;

          return (
            <div
              key={entry.id}
              onClick={() => jumpToHistory(idx)}
              className={`flex items-center px-3 py-1.5 cursor-pointer text-xs transition-colors ${
                isActive
                  ? 'bg-pea-hover text-pea-bright font-semibold'
                  : isFuture
                  ? 'opacity-40 hover:opacity-75 text-pea-text'
                  : 'hover:bg-pea-darker/50 text-pea-text'
              }`}
            >
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setSource(entry.id);
                }}
                title={entry.id === source ? 'The History brush paints from this step' : 'Paint from this step with the History brush'}
                aria-label={`History brush source: ${entry.description}`}
                aria-pressed={entry.id === source}
                className={`mr-1.5 -ml-1 p-0.5 rounded cursor-pointer ${
                  entry.id === source ? 'text-pea-accent' : 'text-pea-text/25 hover:text-pea-text/70'
                }`}
              >
                <Brush size={11} />
              </button>
              <RotateCcw size={12} className={`mr-2 ${isActive ? 'text-pea-accent' : 'opacity-40'}`} />
              <span className="truncate">{entry.description}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
