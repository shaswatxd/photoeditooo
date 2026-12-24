import { Component, ErrorInfo, ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { logger } from '../../utils/logger';
import { isChunkLoadError, saveAndReload } from '../../utils/staleBuild';
import { autosave } from '../../core/io/autosave';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  error: Error | null;
  reloading: boolean;
}

export class ErrorBoundary extends Component<Props, State> {
  public override state: State = {
    hasError: false,
    error: null,
    reloading: false,
  };

  public static getDerivedStateFromError(error: Error): Partial<State> {
    return { hasError: true, error };
  }

  public override componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    logger.error('ui', 'ErrorBoundary caught an unhandled error', { error, errorInfo });
  }

  private handleReset = () => {
    this.setState({ hasError: false, error: null, reloading: false });
  };

  private handleReload = () => {
    window.location.reload();
  };

  /** Autosaves the open document first, so the recovery prompt restores it after the reload. */
  private handleSaveAndReload = () => {
    this.setState({ reloading: true });
    void saveAndReload(() => autosave.saveNow());
  };

  private renderUpdateAvailable(): ReactNode {
    return (
      <div className="fixed inset-0 z-modal flex items-center justify-center bg-pea-darkest text-pea-text p-4">
        <div
          role="alertdialog"
          aria-labelledby="update-available-title"
          className="max-w-md w-full bg-pea-panel border border-pea-accent/40 rounded-lg p-6 shadow-2xl space-y-4"
        >
          <div className="flex items-center space-x-3 text-pea-accent">
            <RotateCcw size={22} />
            <h2 id="update-available-title" className="text-base font-semibold text-pea-bright">
              PhotoEditooo was updated
            </h2>
          </div>
          <p className="text-xs text-pea-text/80 leading-relaxed">
            A newer version was released while this tab was open, so part of the editor could not load. Reload
            to switch to the new version. Your open document is autosaved first and offered for recovery after
            the reload.
          </p>
          <div className="flex items-center justify-end pt-2">
            <button
              onClick={this.handleSaveAndReload}
              disabled={this.state.reloading}
              className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-pea-accent hover:bg-pea-accentHover disabled:opacity-60 text-pea-onAccent font-medium rounded cursor-pointer transition-colors"
            >
              <RotateCcw size={12} />
              <span>{this.state.reloading ? 'Saving…' : 'Save and reload'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  public override render(): ReactNode {
    if (this.state.hasError && isChunkLoadError(this.state.error)) {
      return this.renderUpdateAvailable();
    }

    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 z-modal flex items-center justify-center bg-pea-darkest text-pea-text p-4">
          <div className="max-w-md w-full bg-pea-panel border border-red-500/40 rounded-lg p-6 shadow-2xl space-y-4">
            <div className="flex items-center space-x-3 text-red-400">
              <AlertTriangle size={24} />
              <h2 className="text-base font-semibold text-pea-bright">Unexpected render error</h2>
            </div>
            <p className="text-xs text-pea-text/80 leading-relaxed">
              An unexpected graphics or state error occurred. Your document may still be preserved in memory.
            </p>
            {this.state.error && (
              <div className="bg-pea-darker border border-pea-border rounded p-3 text-ui-xs font-mono text-red-300 wrap-break-word max-h-32 overflow-y-auto">
                {this.state.error.message || String(this.state.error)}
              </div>
            )}
            <div className="flex items-center justify-end space-x-2 pt-2">
              <button
                onClick={this.handleReset}
                className="px-3 py-1.5 text-xs bg-pea-darker hover:bg-pea-hover text-pea-text rounded cursor-pointer transition-colors"
              >
                Try recovering
              </button>
              <button
                onClick={this.handleReload}
                className="flex items-center space-x-1.5 px-3 py-1.5 text-xs bg-pea-accent hover:bg-pea-accentHover text-pea-onAccent font-medium rounded cursor-pointer transition-colors"
              >
                <RotateCcw size={12} />
                <span>Reload application</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
