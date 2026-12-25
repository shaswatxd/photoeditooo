import { useAuthStore } from '../../store/useAuthStore';
import { useEditorStore } from '../../store/useEditorStore';
import { askToSignIn, needsSignIn } from '../../store/useSignInPrompt';
import { notify } from './ToastContainer';

async function save(existingId?: string): Promise<void> {
  try {
    const saved = await useAuthStore.getState().saveCurrentDocumentToCloud(existingId);
    if (saved) notify(`Saved "${saved.name}" to cloud`, 'success');
  } catch (err) {
    notify(err instanceof Error ? err.message : 'Could not save to cloud', 'error');
  }
}

/** Saves the open document to the cloud, asking before it replaces a different project with the same name. */
export async function saveToCloud(): Promise<void> {
  if (needsSignIn()) {
    askToSignIn('cloud');
    return;
  }
  const auth = useAuthStore.getState();
  const linked = auth.linkedCloudProject();
  if (linked) return save(linked.id);

  await auth.refreshCloudProjects();
  const editor = useEditorStore.getState();
  const sameName = useAuthStore
    .getState()
    .cloudProjects.find((p) => p.name === (editor.document.name.trim().slice(0, 120) || 'Untitled'));
  if (!sameName) return save();
  editor.requestDiscardConfirmation(
    () => void save(sameName.id),
    `Your cloud already has a project named "${sameName.name}". Saving will replace it. To keep both, cancel and rename this document first.`,
    'Replace cloud project?',
    { confirmLabel: 'Replace', cancelLabel: 'Cancel', tone: 'warning', alwaysPrompt: true }
  );
}
