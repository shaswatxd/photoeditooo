import { useEditorStore, type ObjectRemoval } from '../../store/useEditorStore';
import { AiCancelled } from '../../core/ai/aiCancel';
import { notify } from '../common/ToastContainer';

/** Resolves once no AI task is running. */
function aiIdle(): Promise<void> {
  if (!useEditorStore.getState().aiBusy) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = useEditorStore.subscribe((state) => {
      if (state.aiBusy) return;
      stop();
      resolve();
    });
  });
}

/**
 * Redoes an object removal (default: the last one) with AI and tells the user
 * when it cannot. Waits for a fill already running, so quick loops queue up.
 */
export async function retryRemovalWithAiNotified(removal?: ObjectRemoval): Promise<boolean> {
  try {
    // Another waiter can start first when the engine frees up: wait again then.
    do await aiIdle();
    while (useEditorStore.getState().aiBusy);
    const done = await useEditorStore.getState().retryRemovalWithAi(removal);
    if (!done) notify('The layer changed since that removal. Draw around the object again.', 'warn');
    return done;
  } catch (error) {
    // Stopped by the user: the texture fill stays.
    if (error instanceof AiCancelled) return false;
    notify('The AI fill could not run. Check your connection and try again.', 'warn');
    return false;
  }
}
