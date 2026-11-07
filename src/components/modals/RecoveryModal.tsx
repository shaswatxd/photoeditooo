import React from 'react';
import { History, X } from 'lucide-react';
import { AutosaveSnapshot } from '../../core/io/AutosaveManager';

interface RecoveryModalProps {
  snapshot: AutosaveSnapshot | null;
  isRecovering: boolean;
  error: string | null;
  onRecover: () => void;
  onDiscard: () => void;
}

function formatTimestamp(timestamp: number): string {
  try {
    return new Date(timestamp).toLocaleString();
  } catch {
    return new Date(timestamp).toISOString();
  }
}

export const RecoveryModal: React.FC<RecoveryModalProps> = ({
  snapshot,
  isRecovering,
  error,
  onRecover,
  onDiscard,
}) => {
  if (!snapshot) return null;

  return (
    <div className="fixed inset-0 z-[210] flex items-center justify-center bg-black/70 backdrop-blur-xs p-4 select-none">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="recovery-modal-title"
        className="w-full max-w-md bg-pea-panel border border-pea-border rounded-xs shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150"
      >
        <div className="flex items-center justify-between px-4 py-2.5 bg-pea-darker border-b border-pea-border">
          <div className="flex items-center space-x-2 text-amber-400 font-medium text-xs">
            <History size={15} />
            <span id="recovery-modal-title" className="text-pea-bright font-semibold">
              Recover Unsaved Session
            </span>
          </div>
          <button
            onClick={onDiscard}
            aria-label="Discard recovery snapshot"
            className="text-pea-text hover:text-white p-0.5 rounded-xs transition-colors cursor-pointer"
          >
            <X size={14} />
          </button>
        </div>

        <div className="p-4 text-xs text-pea-text/90 leading-relaxed space-y-2">
          <p>
            PhotoEditooo found an autosaved session from a previous browser session:
          </p>
          <p className="font-mono text-[11px] text-pea-bright bg-pea-darker border border-pea-border rounded-xs px-2 py-1.5">
            {snapshot.name}
            <br />
            <span className="text-pea-text/60">{formatTimestamp(snapshot.savedAt)}</span>
          </p>
          <p className="text-[11px] text-pea-text/60">
            Recovering replaces the current workspace. The autosave file stays on this device and is
            never uploaded.
          </p>
          {error && (
            <p role="alert" className="text-[11px] text-red-300 bg-red-950/40 border border-red-900/60 rounded-xs px-2 py-1.5">
              {error}
            </p>
          )}
        </div>

        <div className="flex items-center justify-end space-x-2 px-4 py-2.5 bg-pea-darker border-t border-pea-border">
          <button
            type="button"
            onClick={onDiscard}
            className="px-3 py-1.5 rounded-xs bg-pea-hover hover:bg-pea-active text-pea-text hover:text-white text-xs transition-colors cursor-pointer font-medium"
          >
            Discard Snapshot
          </button>
          <button
            type="button"
            onClick={onRecover}
            disabled={isRecovering}
            className="px-3 py-1.5 rounded-xs bg-amber-600 hover:bg-amber-700 disabled:opacity-60 disabled:cursor-wait text-white text-xs transition-colors cursor-pointer font-medium shadow-xs"
          >
            {isRecovering ? 'Recovering…' : 'Recover Session'}
          </button>
        </div>
      </div>
    </div>
  );
};
