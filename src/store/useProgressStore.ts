import { create } from 'zustand';

export interface ProgressTask {
  id: string;
  label: string;
  detail?: string;
  /** 0..100 for determinate progress, or null for an indeterminate bar. */
  percent: number | null;
  status: 'running' | 'completing';
  cancellable?: boolean;
  onCancel?: () => void;
}

export interface StartProgressOptions {
  label: string;
  detail?: string;
  percent?: number | null;
  cancellable?: boolean;
  onCancel?: () => void;
}

interface ProgressState {
  task: ProgressTask | null;
  startTask: (options: StartProgressOptions) => string;
  updateTask: (
    id: string,
    patch: { label?: string; detail?: string; percent?: number | null }
  ) => void;
  finishTask: (id: string, options?: { immediate?: boolean; detail?: string }) => void;
  cancelTask: () => void;
}

let seq = 0;
let finishTimer: ReturnType<typeof setTimeout> | null = null;

function clampPercent(value: number | null | undefined): number | null {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  return Math.max(0, Math.min(100, Math.round(value)));
}

function clearPendingFinishTimer() {
  if (finishTimer !== null) {
    clearTimeout(finishTimer);
    finishTimer = null;
  }
}

export const useProgressStore = create<ProgressState>((set, get) => ({
  task: null,

  startTask: (options) => {
    clearPendingFinishTimer();
    const id = `progress_${++seq}`;
    set({
      task: {
        id,
        label: options.label,
        detail: options.detail,
        percent: options.percent === undefined ? 0 : clampPercent(options.percent),
        status: 'running',
        cancellable: Boolean(options.cancellable && options.onCancel),
        onCancel: options.onCancel,
      },
    });
    return id;
  },

  updateTask: (id, patch) => {
    const current = get().task;
    if (!current || current.id !== id) return;
    set({
      task: {
        ...current,
        label: patch.label !== undefined ? patch.label : current.label,
        detail: patch.detail !== undefined ? patch.detail : current.detail,
        percent:
          patch.percent !== undefined ? clampPercent(patch.percent) : current.percent,
      },
    });
  },

  finishTask: (id, options) => {
    const current = get().task;
    if (!current || current.id !== id) return;

    clearPendingFinishTimer();

    if (options?.immediate || import.meta.env?.MODE === 'test') {
      set({ task: null });
      return;
    }

    set({
      task: {
        ...current,
        percent: 100,
        detail: options?.detail ?? 'Done',
        status: 'completing',
        cancellable: false,
        onCancel: undefined,
      },
    });

    finishTimer = setTimeout(() => {
      finishTimer = null;
      if (get().task?.id === id) {
        set({ task: null });
      }
    }, 260);
  },

  cancelTask: () => {
    const current = get().task;
    if (!current) return;
    const cancelCb = current.onCancel;
    clearPendingFinishTimer();
    set({ task: null });
    cancelCb?.();
  },
}));

/**
 * Yields control back to the browser long enough to commit a paint frame so
 * progress UI visibly updates before synchronous CPU-heavy canvas work begins.
 */
export function yieldToPaint(): Promise<void> {
  if (
    typeof window === 'undefined' ||
    typeof requestAnimationFrame === 'undefined' ||
    import.meta.env?.MODE === 'test'
  ) {
    return Promise.resolve();
  }
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      setTimeout(resolve, 0);
    });
  });
}

export interface ProgressControls {
  report: (percent: number | null, detail?: string) => void;
  reportAndYield: (percent: number | null, detail?: string) => Promise<void>;
  isCancelled: () => boolean;
}

export interface RunWithProgressOptions extends StartProgressOptions {
  /** Yield a paint frame right after showing the bar (default: true). */
  yieldBeforeWork?: boolean;
  /** Detail text shown briefly when reaching 100% (default: 'Done'). */
  completeDetail?: string;
}

/**
 * Runs an async or synchronous heavy tool operation while driving the global
 * progress bar cleanly from start to 100% completion.
 */
export async function runWithProgress<T>(
  options: RunWithProgressOptions,
  work: (controls: ProgressControls) => Promise<T> | T
): Promise<T> {
  let cancelled = false;
  const userOnCancel = options.onCancel;

  const id = useProgressStore.getState().startTask({
    label: options.label,
    detail: options.detail,
    percent: options.percent ?? 12,
    cancellable: options.cancellable,
    onCancel: userOnCancel
      ? () => {
          cancelled = true;
          userOnCancel();
        }
      : undefined,
  });

  const controls: ProgressControls = {
    report: (percent, detail) => {
      useProgressStore.getState().updateTask(id, { percent, detail });
    },
    reportAndYield: async (percent, detail) => {
      useProgressStore.getState().updateTask(id, { percent, detail });
      await yieldToPaint();
    },
    isCancelled: () => cancelled,
  };

  let succeeded = false;
  try {
    if (options.yieldBeforeWork !== false) {
      await yieldToPaint();
    }
    const result = await work(controls);
    succeeded = true;
    return result;
  } finally {
    useProgressStore.getState().finishTask(id, {
      immediate: !succeeded || cancelled,
      detail: options.completeDetail ?? 'Done',
    });
  }
}
