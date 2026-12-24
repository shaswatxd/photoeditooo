import { Component, type ReactNode } from 'react';
import { isChunkLoadError, saveAndReload } from '../../utils/staleBuild';
import { autosave } from '../../core/io/autosave';
import { resetFailedLoads } from '../../utils/retryableLazy';

interface Props {
  children: ReactNode;
  /** Changes when another window opens or the window closes; clears the error. */
  resetKey: string;
  onClose: () => void;
}

interface State {
  error: Error | null;
  reloading: boolean;
}

/**
 * Catches a window whose code failed to download, so a bad connection shows a
 * small box over the editor instead of replacing the whole app. Other errors
 * go on to the app's ErrorBoundary.
 */
export class ModalLoadBoundary extends Component<Props, State> {
  public override state: State = { error: null, reloading: false };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { error };
  }

  public override componentDidUpdate(prev: Props): void {
    if (prev.resetKey !== this.props.resetKey && this.state.error) {
      resetFailedLoads();
      this.setState({ error: null });
    }
  }

  private retry = () => {
    resetFailedLoads();
    this.setState({ error: null });
  };

  private close = () => {
    this.setState({ error: null });
    this.props.onClose();
  };

  private reload = () => {
    this.setState({ reloading: true });
    void saveAndReload(() => autosave.saveNow());
  };

  public override render(): ReactNode {
    const { error, reloading } = this.state;
    if (!error) return this.props.children;
    if (!isChunkLoadError(error)) throw error;

    return (
      <div
        className="fixed inset-0 z-150 flex items-center justify-center bg-black/45 p-4"
        onClick={this.close}
        onKeyDown={(e) => e.key === 'Escape' && this.close()}
        role="presentation"
      >
        <div
          role="alertdialog"
          aria-labelledby="modal-load-error-title"
          aria-describedby="modal-load-error-text"
          onClick={(e) => e.stopPropagation()}
          className="max-w-sm w-full bg-pea-panel border border-pea-border rounded-lg shadow-modal p-4 space-y-3 text-pea-text"
        >
          <h2 id="modal-load-error-title" className="text-sm font-semibold text-pea-bright">
            Couldn't open this window
          </h2>
          <p id="modal-load-error-text" className="text-xs leading-relaxed text-pea-text/85">
            Check your internet connection and try again. If PhotoEditooo was just updated, save and reload
            instead. Your photo is kept either way.
          </p>
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={this.close}
              className="px-3 py-1.5 text-xs rounded border border-pea-border hover:bg-pea-hover hover:text-pea-bright cursor-pointer"
            >
              Close
            </button>
            <button
              type="button"
              onClick={this.reload}
              disabled={reloading}
              className="px-3 py-1.5 text-xs rounded border border-pea-border hover:bg-pea-hover hover:text-pea-bright disabled:opacity-60 cursor-pointer"
            >
              {reloading ? 'Saving…' : 'Save and reload'}
            </button>
            <button
              type="button"
              onClick={this.retry}
              autoFocus
              className="px-3 py-1.5 text-xs rounded bg-pea-accent hover:bg-pea-accentHover text-pea-onAccent font-medium cursor-pointer"
            >
              Try again
            </button>
          </div>
        </div>
      </div>
    );
  }
}
