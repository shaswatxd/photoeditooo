import React, { useState } from 'react';
import { Loader2, Mail } from 'lucide-react';
import { autosave } from '../../core/io/autosave';
import { useAuthStore } from '../../store/useAuthStore';
import { useEditorStore } from '../../store/useEditorStore';
import { keepResume } from '../../store/signInResume';
import { useSignInPrompt } from '../../store/useSignInPrompt';
import { useSettingsStore } from '../../store/useSettingsStore';
import { notify } from './ToastContainer';

/** Sign in with Google or a link sent by email. */
export const SignInForm: React.FC = () => {
  const busy = useAuthStore((s) => s.busy);
  const syncError = useAuthStore((s) => s.syncError);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const sendMagicLink = useAuthStore((s) => s.sendMagicLink);
  const [email, setEmail] = useState('');
  const [linkSent, setLinkSent] = useState(false);

  const handleGoogle = async () => {
    try {
      // Google's page replaces this one, so the open photo is saved on this device first.
      const { hasDocument, isDirty, setDirty } = useEditorStore.getState();
      const kept = hasDocument && useSettingsStore.getState().autosaveEnabled && (await autosave.saveBeforeLeaving().catch(() => false));
      if (kept) keepResume(useSignInPrompt.getState().resume);
      // Kept, so the browser need not warn about losing it.
      if (kept && isDirty) {
        setDirty(false);
        window.addEventListener('pageshow', () => setDirty(true), { once: true });
      }
      await signInWithGoogle();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Google sign-in failed', 'error');
    }
  };

  const handleMagicLink = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await sendMagicLink(email);
      setLinkSent(true);
      notify('Check your email for the sign-in link', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not send link', 'error');
    }
  };

  return (
    <div className="space-y-4">
      <button
        type="button"
        disabled={busy}
        onClick={() => void handleGoogle()}
        className="w-full flex items-center justify-center gap-2 min-h-11 px-3 rounded-md bg-pea-bright hover:opacity-90 text-pea-darkest font-semibold text-ui-sm transition-opacity cursor-pointer disabled:opacity-50"
      >
        {busy ? (
          <Loader2 size={14} className="animate-spin" />
        ) : (
          <svg className="size-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83Z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3c-1.07.72-2.44 1.14-4.06 1.14-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24Z" />
            <path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4.01-3.1Z" />
            <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.1C6.23 6.88 8.88 4.77 12 4.77Z" />
          </svg>
        )}
        <span>Continue with Google</span>
      </button>

      <div className="flex items-center gap-2 text-ui-sm text-pea-muted">
        <span className="flex-1 h-px bg-pea-border/70" />
        <span>or email link</span>
        <span className="flex-1 h-px bg-pea-border/70" />
      </div>

      <form onSubmit={(e) => void handleMagicLink(e)} className="flex flex-col sm:flex-row gap-2">
        <input
          type="email"
          required
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (linkSent) setLinkSent(false);
          }}
          placeholder="you@example.com"
          aria-label="Email address"
          className="flex-1 min-w-0 min-h-11 px-3 rounded-md bg-pea-darkest border border-pea-border text-ui-sm text-pea-bright placeholder:text-pea-muted focus:outline-hidden focus:border-pea-bright"
        />
        <button
          type="submit"
          disabled={busy}
          className="inline-flex items-center justify-center gap-1.5 min-h-11 px-3.5 rounded-md bg-pea-hover hover:bg-pea-active border border-pea-border text-pea-bright text-ui-sm font-medium cursor-pointer disabled:opacity-50 shrink-0"
        >
          <Mail size={13} />
          <span>{linkSent ? 'Send again' : 'Email me a link'}</span>
        </button>
      </form>

      {linkSent && (
        <p className="text-ui-sm text-emerald-300" role="status">
          Sign-in link sent to {email}. Open it in this browser to finish signing in.
        </p>
      )}
      {syncError && (
        <p className="text-ui-sm text-red-300" role="alert">
          {syncError}
        </p>
      )}
    </div>
  );
};
