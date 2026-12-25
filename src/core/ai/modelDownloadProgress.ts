import { useProgressStore } from '../../store/useProgressStore';

const megabytes = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/**
 * Shows an AI model download on the global progress bar. It reuses the task of
 * the AI command that triggered the download, or starts its own when there is
 * none. Call `done` when the download ends, successfully or not.
 */
export function createDownloadReporter() {
  let ownTaskId: string | null = null;
  let reportedTaskId: string | null = null;
  const current = useProgressStore.getState().task;
  const startedIn = current?.status === 'running' ? current.id : null;

  return {
    report(loadedBytes: number, totalBytes: number | null): void {
      const store = useProgressStore.getState();
      // A compressed transfer can deliver more bytes than Content-Length says.
      const percent = totalBytes
        ? Math.min(100, Math.round((loadedBytes / totalBytes) * 100))
        : null;
      const detail = `Downloading AI model… ${
        percent === null ? megabytes(loadedBytes) : `${percent}%`
      }`;

      // Keeps to its first task: when the user stops that one, the download must not show a new bar.
      let id = reportedTaskId ?? startedIn ?? store.task?.id;
      if (!id) {
        id = store.startTask({ label: 'AI model', detail, percent });
        ownTaskId = id;
      }
      store.updateTask(id, { detail, percent });
      reportedTaskId = id;
    },

    done(): void {
      const store = useProgressStore.getState();
      if (ownTaskId) {
        store.finishTask(ownTaskId);
      } else if (reportedTaskId) {
        // The AI engine still has to start, which can take a while on a slow link.
        store.updateTask(reportedTaskId, { detail: 'Starting AI engine…', percent: null });
      }
      ownTaskId = null;
      reportedTaskId = null;
    },
  };
}
