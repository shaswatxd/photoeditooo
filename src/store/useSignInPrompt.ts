import { create } from 'zustand';
import { setAccountAsker, type Resume, type SignInReason } from './accountGate';
import { signedInBefore, useAuthStore } from './useAuthStore';

export type { SignInReason };

export const useSignInPrompt = create<{ reason: SignInReason | null; resume: Resume | null }>(() => ({
  reason: null,
  resume: null,
}));

export const askToSignIn = (reason: SignInReason, resume: Resume | null = null) =>
  useSignInPrompt.setState({ reason, resume });

/** True when a feature that belongs to an account has to ask for one first. */
export function needsSignIn(): boolean {
  const { configured, initialized, user } = useAuthStore.getState();
  if (!configured || user) return false;
  // The account cannot be checked offline or while the page starts: trust the last visit.
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  return !((offline || !initialized) && signedInBefore());
}

setAccountAsker((reason, resume) => {
  if (!needsSignIn()) return Promise.resolve(true);
  askToSignIn(reason, resume);
  return new Promise((resolve) => {
    // Closing the window, or signing in from it or another tab, answers the question.
    const stop = useSignInPrompt.subscribe(({ reason: open }) => {
      if (open === reason) return;
      stop();
      resolve(!needsSignIn());
    });
  });
});
