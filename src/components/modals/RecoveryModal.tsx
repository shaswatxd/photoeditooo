import React from 'react';
import { History } from 'lucide-react';
import { AutosaveSnapshot } from '../../core/io/AutosaveManager';
import { Button, Modal } from '../ui';

interface RecoveryModalProps {
  snapshot: AutosaveSnapshot | null;
  isRecovering: boolean;
  error: string | null;
  onRecover: () => void;
  /** Hides the dialog and keeps the snapshot, so it is offered again next time. */
  onClose: () => void;
  /** Deletes the snapshot. */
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
  onClose,
  onDiscard,
}) => {
  return (
    <Modal
      open={Boolean(snapshot)}
      onClose={onClose}
      titleId="recovery-modal-title"
      title={
        <span className="inline-flex items-center gap-2">
          <History size={15} className="text-amber-400" aria-hidden="true" />
          <span>Recover unsaved session</span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onDiscard}>
            Discard snapshot
          </Button>
          <Button variant="primary" onClick={onRecover} disabled={isRecovering}>
            {isRecovering ? 'Recovering…' : 'Recover session'}
          </Button>
        </>
      }
    >
      {snapshot && (
        <div className="text-ui-sm text-pea-text leading-relaxed space-y-2">
          <p>An autosaved session was found on this device:</p>
          <p className="font-mono text-ui-xs text-pea-bright bg-pea-darker border border-pea-border rounded-xs px-2.5 py-2">
            {snapshot.name}
            <br />
            <span className="text-pea-muted">{formatTimestamp(snapshot.savedAt)}</span>
          </p>
          <p className="text-ui-xs text-pea-muted">
            Recovering replaces the current workspace. If you close this, the session is kept until your next edit is
            autosaved.
          </p>
          {error && (
            <p
              role="alert"
              className="text-ui-xs text-red-300 bg-red-950/40 border border-red-900/60 rounded-xs px-2.5 py-1.5"
            >
              {error}
            </p>
          )}
        </div>
      )}
    </Modal>
  );
};
