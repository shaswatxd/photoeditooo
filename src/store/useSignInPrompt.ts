import { create } from 'zustand';
import { useAuthStore } from './useAuthStore';

/** What the user was doing when the sign-in window opened. */
export type SignInReason = 'general' | 'look' | 'cloud';

export const useSignInPrompt = create<{ reason: SignInReason | null }>(() => ({ reason: null }));

export const askToSignIn = (reason: SignInReason) => useSignInPrompt.setState({ reason });

/** True when a feature that belongs to an account has to ask for one first. */
export function needsSignIn(): boolean {
  const { configured, user } = useAuthStore.getState();
  return configured && !user;
}
