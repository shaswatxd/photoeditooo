import React from 'react';
import { Loader2, CheckCircle2, X } from 'lucide-react';
import { useProgressStore } from '../../store/useProgressStore';

/**
 * Floating progress bar HUD shown at the top-center of the workspace whenever
 * an AI tool, filter, import, or export operation is in progress.
 */
export const OperationProgressOverlay: React.FC = () => {
  const task = useProgressStore((s) => s.task);
  const cancelTask = useProgressStore((s) => s.cancelTask);

  if (!task) return null;

  const isCompleting = task.status === 'completing';
  const isDeterminate = task.percent !== null;
  const clampedPercent = isDeterminate ? Math.max(4, Math.min(100, task.percent!)) : 0;

  return (
    <div
      className="fixed top-[74px] sm:top-[68px] left-1/2 -translate-x-1/2 z-confirm w-[340px] max-w-[calc(100vw-24px)] pointer-events-auto select-none"
      role="status"
      aria-live="polite"
    >
      <div className="bg-pea-panel/95 backdrop-blur-md border border-pea-border shadow-2xl rounded-md px-3.5 py-2.5 text-pea-bright">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            {isCompleting ? (
              <CheckCircle2 size={14} className="text-emerald-400 shrink-0" />
            ) : (
              <Loader2 size={14} className="text-sky-400 animate-spin shrink-0" />
            )}
            <span className="text-xs font-semibold tracking-wide truncate">
              {task.label}
            </span>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span
              className={`font-mono text-ui-xs tabular-nums ${
                isCompleting ? 'text-emerald-400' : 'text-sky-400'
              }`}
            >
              {isDeterminate ? `${task.percent}%` : 'Working…'}
            </span>
            {task.cancellable && !isCompleting && (
              <button
                type="button"
                onClick={cancelTask}
                title="Cancel operation"
                aria-label={`Cancel ${task.label}`}
                className="p-0.5 rounded text-pea-text/70 hover:text-pea-bright hover:bg-pea-hover transition-colors cursor-pointer"
              >
                <X size={12} />
              </button>
            )}
          </div>
        </div>

        {/* Progress Bar */}
        <div
          className="mt-2 h-1.5 w-full rounded-full bg-pea-darkest overflow-hidden border border-pea-border/70 relative"
          role="progressbar"
          aria-label={task.label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={isDeterminate ? task.percent! : undefined}
        >
          {isDeterminate ? (
            <div
              className={`h-full rounded-full relative overflow-hidden origin-left transition-[transform,background-color] duration-200 ease-out ${
                isCompleting
                  ? 'bg-emerald-500'
                  : 'bg-linear-to-r from-pea-accent via-sky-400 to-blue-400'
              }`}
              style={{ transform: `scaleX(${clampedPercent / 100})` }}
            >
              {!isCompleting && (
                <div className="absolute inset-0 bg-linear-to-r from-transparent via-white/30 to-transparent progress-bar-shimmer" />
              )}
            </div>
          ) : (
            <div className="h-full rounded-full bg-linear-to-r from-pea-accent via-sky-400 to-pea-accent progress-bar-indeterminate" />
          )}
        </div>

        {/* Current step detail */}
        {task.detail && (
          <div className="mt-1.5 text-ui-xs text-pea-text truncate">
            {task.detail}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Compact inline progress meter for the bottom status bar.
 */
export const StatusBarProgress: React.FC = () => {
  const task = useProgressStore((s) => s.task);
  if (!task) return null;

  const isCompleting = task.status === 'completing';
  const isDeterminate = task.percent !== null;
  const clampedPercent = isDeterminate ? Math.max(6, Math.min(100, task.percent!)) : 0;

  return (
    <div className="flex items-center space-x-2 text-ui-xs text-pea-bright">
      <Loader2
        size={10}
        className={isCompleting ? 'text-emerald-400' : 'text-sky-400 animate-spin'}
      />
      <span className="truncate max-w-[140px]">{task.label}</span>
      <div className="w-20 h-1.5 rounded-full bg-pea-darkest overflow-hidden border border-pea-border/70">
        {isDeterminate ? (
          <div
            className={`h-full w-full rounded-full origin-left transition-transform duration-200 ease-out ${
              isCompleting ? 'bg-emerald-500' : 'bg-sky-400'
            }`}
            style={{ transform: `scaleX(${clampedPercent / 100})` }}
          />
        ) : (
          <div className="h-full rounded-full bg-sky-400 progress-bar-indeterminate" />
        )}
      </div>
      {isDeterminate && (
        <span className="font-mono text-sky-400 tabular-nums w-7 text-right">
          {task.percent}%
        </span>
      )}
    </div>
  );
};
