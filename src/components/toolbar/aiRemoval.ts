import { useEditorStore } from '../../store/useEditorStore';
import { notify } from '../common/ToastContainer';

/** Redoes the last object removal with AI and tells the user when it cannot. */
export async function retryRemovalWithAiNotified(): Promise<void> {
  try {
    if (!(await useEditorStore.getState().retryRemovalWithAi())) {
      notify('The layer changed since that removal. Draw around the object again.', 'warn');
    }
  } catch {
    notify('The AI fill could not run. Check your connection and try again.', 'warn');
  }
}
