/**
 * Carries on after a sign-in on Google's page, which replaces this one: the open photo comes
 * back from the autosave, and what the user had asked for starts.
 */
import { notify } from '../components/common/ToastContainer';
import type { Resume } from './accountGate';
import { useAuthStore } from './useAuthStore';
import { useEditorStore } from './useEditorStore';

const KEY = 'photoeditooo-after-sign-in';
/** After this long the user has moved on, and a command that starts by itself would surprise them. */
const LIMIT_MS = 15 * 60 * 1000;

const COMMANDS = [
  'selectSubject',
  'selectObjectAt',
  'selectSky',
  'selectPeople',
  'removeBackground',
  'blurBackground',
  'replaceBackground',
  'blurFaces',
  'createMaskFromSubject',
] as const;

export function keepResume(resume: Resume | null, now = Date.now()): void {
  try {
    sessionStorage.setItem(KEY, JSON.stringify({ resume, at: now }));
  } catch {
    // Storage is blocked: the user recovers the photo and starts the tool again.
  }
}

/** What was kept in this tab, once. Null when this visit does not come from a sign-in. */
export function takeResume(now = Date.now()): { resume: Resume | null } | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { resume: Resume | null; at: number } | null;
    sessionStorage.removeItem(KEY);
    return kept && now - kept.at < LIMIT_MS ? { resume: kept.resume } : null;
  } catch {
    return null;
  }
}

/** Resolves once it is known whether someone is signed in. */
function accountChecked(): Promise<void> {
  if (useAuthStore.getState().initialized) return Promise.resolve();
  return new Promise((resolve) => {
    const stop = useAuthStore.subscribe(({ initialized }) => {
      if (!initialized) return;
      stop();
      resolve();
    });
  });
}

/** Starts what the user had asked for, when the sign-in worked. */
export async function runResume(resume: Resume | null): Promise<void> {
  await accountChecked();
  if (!resume || !useAuthStore.getState().user) return;
  const editor = useEditorStore.getState();
  if (resume.kind === 'tool') return editor.setActiveTool(resume.name);
  if (resume.kind === 'dialog') return editor.openModal(resume.name);
  const name = COMMANDS.find((command) => command === resume.name);
  if (!name) return;
  const result = await (editor[name] as (...args: unknown[]) => Promise<unknown>)(...resume.args);
  if (result === false || result === 'none') notify('No clear subject found in this photo', 'warn');
  if (result === 'unavailable') notify('The AI model could not run. Check your connection and try again.', 'warn');
}
