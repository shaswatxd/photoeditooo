import React from 'react';
import { useEditorStore } from '../../store/useEditorStore';
import { History, RotateCcw } from 'lucide-react';

export const HistoryPanel: React.FC = () => {
  const { historyEntries, history, jumpToHistory } = useEditorStore();
  const currentIndex = history.getCurrentIndex();

  return (
    <div className="flex flex-col h-full text-xs text-pea-text select-none bg-pea-panel">
      <div className="p-2 border-b border-pea-border bg-pea-darker/50 flex items-center justify-between text-[11px] font-medium text-pea-bright">
        <span className="flex items-center space-x-1.5">
          <History size={13} />
          <span>History States</span>
        </span>
        <span className="text-[10px] text-pea-text/60 font-mono">
          {currentIndex + 1} / {historyEntries.length}
        </span>
      </div>

      <div className="flex-1 overflow-y-auto divide-y divide-pea-border/40">
        {historyEntries.length === 0 && (
          <div className="p-4 text-center text-pea-text/50 text-[11px]">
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
              <RotateCcw size={12} className={`mr-2 ${isActive ? 'text-pea-accent' : 'opacity-40'}`} />
              <span className="truncate">{entry.description}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
