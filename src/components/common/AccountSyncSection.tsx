import React, { useState } from 'react';
import {
  Cloud,
  CloudOff,
  FolderOpen,
  Loader2,
  LogOut,
  Mail,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useEditorStore } from '../../store/useEditorStore';
import { formatCloudSize } from '../../core/cloud/cloudSync';
import { notify } from '../common/ToastContainer';

interface AccountSyncSectionProps {
  toggle: React.ReactNode;
}

export const AccountSyncSection: React.FC<AccountSyncSectionProps> = ({ toggle }) => {
  const configured = useAuthStore((s) => s.configured);
  const busy = useAuthStore((s) => s.busy);
  const user = useAuthStore((s) => s.user);
  const syncStatus = useAuthStore((s) => s.syncStatus);
  const lastSyncedAt = useAuthStore((s) => s.lastSyncedAt);
  const syncError = useAuthStore((s) => s.syncError);
  const cloudProjects = useAuthStore((s) => s.cloudProjects);
  const loadingProjects = useAuthStore((s) => s.loadingProjects);
  const signInWithGoogle = useAuthStore((s) => s.signInWithGoogle);
  const sendMagicLink = useAuthStore((s) => s.sendMagicLink);
  const signOut = useAuthStore((s) => s.signOut);
  const syncPreferencesNow = useAuthStore((s) => s.syncPreferencesNow);
  const refreshCloudProjects = useAuthStore((s) => s.refreshCloudProjects);
  const saveCurrentDocumentToCloud = useAuthStore((s) => s.saveCurrentDocumentToCloud);
  const openCloudProject = useAuthStore((s) => s.openCloudProject);
  const removeCloudProject = useAuthStore((s) => s.removeCloudProject);

  const hasDocument = useEditorStore((s) => s.hasDocument);
  const requestDiscardConfirmation = useEditorStore((s) => s.requestDiscardConfirmation);

  const [email, setEmail] = useState('');
  const [linkSent, setLinkSent] = useState(false);

  const handleGoogle = async () => {
    try {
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

  const handleSignOut = async () => {
    try {
      await signOut();
      notify('Signed out. Local files and settings are untouched.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sign-out failed', 'error');
    }
  };

  const handleSaveProject = async () => {
    try {
      const saved = await saveCurrentDocumentToCloud();
      if (saved) notify(`Saved "${saved.name}" to cloud`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not save to cloud', 'error');
    }
  };

  const handleOpenProject = async (project: (typeof cloudProjects)[number]) => {
    try {
      await openCloudProject(project);
      notify(`Opened "${project.name}" from cloud`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Could not open cloud project', 'error');
    }
  };

  const handleDeleteProject = (project: (typeof cloudProjects)[number]) => {
    requestDiscardConfirmation(
      () => {
        void removeCloudProject(project)
          .then(() => notify(`Deleted "${project.name}" from cloud`, 'success'))
          .catch((err: unknown) =>
            notify(err instanceof Error ? err.message : 'Could not delete project', 'error')
          );
      },
      `"${project.name}" will be permanently removed from your cloud storage. Your local copy stays safe.`,
      'Delete cloud project?',
      {
        confirmLabel: 'Delete',
        cancelLabel: 'Keep it',
        tone: 'danger',
        alwaysPrompt: true,
      }
    );
  };

  if (!configured) {
    return (
      <section className="space-y-4">
        <div className="mb-3">
          <h3 className="text-ui-md font-semibold text-pea-bright">Account &amp; cloud sync</h3>
          <p className="text-ui-xs text-pea-text/70 mt-0.5">
            Optional cross-device sync for settings, custom actions and projects.
          </p>
        </div>

        <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 p-4 space-y-3">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-md bg-pea-panel border border-pea-border/70 flex items-center justify-center text-pea-muted shrink-0">
              <CloudOff size={16} />
            </span>
            <div className="space-y-1 min-w-0">
              <p className="text-ui-sm font-medium text-pea-bright">Running in local-only mode</p>
              <p className="text-ui-xs text-pea-text/75 leading-relaxed">
                Everything works offline without an account. To turn on Google or Email login and cloud sync, add your Supabase project keys to <code className="px-1 py-0.5 rounded-xs bg-pea-darkest border border-pea-border font-mono">.env</code> (and Vercel environment variables):
              </p>
            </div>
          </div>

          <pre className="rounded-md bg-pea-darkest border border-pea-border/80 p-3 text-ui-xs font-mono text-pea-text/90 overflow-x-auto">
{`VITE_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
VITE_SUPABASE_ANON_KEY=YOUR_PUBLIC_ANON_KEY`}
          </pre>

          <p className="text-ui-xs text-pea-text/65">
            Run <code className="font-mono">supabase/migrations/001_cloud_sync.sql</code> once in the Supabase SQL Editor. Full steps live in <code className="font-mono">docs/CLOUD_SYNC_SETUP.md</code>.
          </p>
        </div>
      </section>
    );
  }

  if (!user) {
    return (
      <section className="space-y-4">
        <div className="mb-3">
          <h3 className="text-ui-md font-semibold text-pea-bright">Account &amp; cloud sync</h3>
          <p className="text-ui-xs text-pea-text/70 mt-0.5">
            Sign in optionally to sync settings, custom Actions and cloud projects across devices.
          </p>
        </div>

        <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 p-4 space-y-4">
          <div className="flex items-start gap-3">
            <span className="w-9 h-9 rounded-md bg-pea-panel border border-pea-border/70 flex items-center justify-center text-pea-bright shrink-0">
              <Cloud size={16} />
            </span>
            <div>
              <p className="text-ui-sm font-medium text-pea-bright">Keep your studio synced</p>
              <p className="text-ui-xs text-pea-text/75 mt-0.5">
                Guest editing stays 100% local. Files are only uploaded when you click Save to cloud.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogle()}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-md bg-pea-bright hover:opacity-90 text-pea-darkest font-semibold text-ui-xs transition-opacity cursor-pointer disabled:opacity-50"
          >
            {busy ? (
              <Loader2 size={14} className="animate-spin" />
            ) : (
              <svg className="w-3.5 h-3.5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83Z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.91l-3.88-3c-1.07.72-2.44 1.14-4.06 1.14-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24Z" />
                <path fill="#FBBC05" d="M5.28 14.28A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.28v-3.1H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4.01-3.1Z" />
                <path fill="#EA4335" d="M12 4.77c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.1C6.23 6.88 8.88 4.77 12 4.77Z" />
              </svg>
            )}
            <span>Continue with Google</span>
          </button>

          <div className="flex items-center gap-2 text-ui-xs text-pea-muted">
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
              className="flex-1 min-w-0 px-3 py-2 rounded-md bg-pea-darkest border border-pea-border text-ui-xs text-pea-bright placeholder:text-pea-muted focus:outline-hidden focus:border-pea-bright"
            />
            <button
              type="submit"
              disabled={busy}
              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-md bg-pea-hover hover:bg-pea-active border border-pea-border text-pea-bright text-ui-xs font-medium cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Mail size={13} />
              <span>{linkSent ? 'Resend link' : 'Send magic link'}</span>
            </button>
          </form>

          {linkSent && (
            <p className="text-ui-xs text-emerald-300" role="status">
              Sign-in link sent to {email}. Open it on this device to finish signing in.
            </p>
          )}
          {syncError && (
            <p className="text-ui-xs text-red-300" role="alert">
              {syncError}
            </p>
          )}
        </div>
      </section>
    );
  }

  const statusText =
    syncStatus === 'syncing'
      ? 'Syncing…'
      : syncStatus === 'error'
        ? syncError || 'Sync failed'
        : lastSyncedAt
          ? `Synced ${new Date(lastSyncedAt).toLocaleTimeString()}`
          : 'Ready to sync';

  return (
    <section className="space-y-4">
      <div className="mb-3">
        <h3 className="text-ui-md font-semibold text-pea-bright">Account &amp; cloud sync</h3>
        <p className="text-ui-xs text-pea-text/70 mt-0.5">
          Your settings, custom Actions and saved cloud projects follow your account.
        </p>
      </div>

      {/* Signed-in profile card */}
      <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 p-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          {user.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt=""
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-full object-cover border border-pea-border shrink-0"
            />
          ) : (
            <span className="w-9 h-9 rounded-full bg-pea-panel border border-pea-border flex items-center justify-center text-ui-sm font-semibold text-pea-bright shrink-0">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
          )}
          <div className="min-w-0">
            <p className="text-ui-sm font-semibold text-pea-bright truncate">{user.name}</p>
            <p className="text-ui-xs text-pea-text/70 truncate">{user.email}</p>
          </div>
        </div>

        <button
          type="button"
          disabled={busy}
          onClick={() => void handleSignOut()}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-pea-panel hover:bg-pea-hover border border-pea-border text-pea-text hover:text-pea-bright text-ui-xs cursor-pointer disabled:opacity-50"
        >
          <LogOut size={12} />
          <span>Sign out</span>
        </button>
      </div>

      {/* Sync status & toggle */}
      <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 divide-y divide-pea-border/40 overflow-hidden">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 py-3">
          <div className="min-w-0">
            <p className="text-ui-sm font-medium text-pea-bright">Auto-sync settings &amp; Actions</p>
            <p className="text-ui-xs text-pea-text/70 mt-0.5">
              Automatically syncs preferences and custom macros across signed-in devices.
            </p>
          </div>
          {toggle}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-ui-xs">
          <span
            className={`truncate ${
              syncStatus === 'error'
                ? 'text-red-300'
                : syncStatus === 'synced'
                  ? 'text-emerald-300'
                  : 'text-pea-text/75'
            }`}
          >
            {statusText}
          </span>
          <button
            type="button"
            disabled={syncStatus === 'syncing'}
            onClick={() => void syncPreferencesNow()}
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-sm bg-pea-panel hover:bg-pea-hover border border-pea-border text-pea-bright text-ui-xs cursor-pointer disabled:opacity-50 shrink-0"
          >
            <RefreshCw size={12} className={syncStatus === 'syncing' ? 'animate-spin' : ''} />
            <span>Sync now</span>
          </button>
        </div>
      </div>

      {/* Cloud Projects */}
      <div className="rounded-lg border border-pea-border/80 bg-pea-darker/60 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-3 border-b border-pea-border/50">
          <div>
            <p className="text-ui-sm font-medium text-pea-bright">Cloud projects</p>
            <p className="text-ui-xs text-pea-text/65">Private per-account storage (up to 50 MB per project).</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={loadingProjects}
              onClick={() => void refreshCloudProjects()}
              aria-label="Refresh cloud projects"
              className="p-1.5 rounded-sm bg-pea-panel hover:bg-pea-hover border border-pea-border text-pea-text hover:text-pea-bright cursor-pointer disabled:opacity-50"
            >
              <RefreshCw size={12} className={loadingProjects ? 'animate-spin' : ''} />
            </button>
            <button
              type="button"
              disabled={!hasDocument || syncStatus === 'syncing'}
              onClick={() => void handleSaveProject()}
              title={hasDocument ? 'Upload current document to cloud' : 'Open a document first'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-sm bg-pea-bright hover:opacity-90 text-pea-darkest font-semibold text-ui-xs cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <UploadCloud size={12} />
              <span>Save current</span>
            </button>
          </div>
        </div>

        {loadingProjects && cloudProjects.length === 0 ? (
          <div className="p-5 flex items-center justify-center gap-2 text-ui-xs text-pea-muted">
            <Loader2 size={14} className="animate-spin" />
            <span>Loading cloud projects…</span>
          </div>
        ) : cloudProjects.length === 0 ? (
          <div className="p-5 text-center text-ui-xs text-pea-text/65">
            No cloud projects yet. Click <span className="text-pea-bright font-medium">Save current</span> while editing to access it on another device.
          </div>
        ) : (
          <ul className="divide-y divide-pea-border/40 max-h-52 overflow-y-auto">
            {cloudProjects.map((project) => (
              <li
                key={project.id}
                className="flex items-center justify-between gap-2 px-3.5 py-2.5 hover:bg-pea-hover/30 transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-ui-xs font-medium text-pea-bright truncate">{project.name}</p>
                  <p className="text-ui-xs text-pea-text/60 tabular-nums">
                    {project.width} × {project.height} px · {formatCloudSize(project.sizeBytes)} ·{' '}
                    {new Date(project.updatedAt).toLocaleDateString()}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleOpenProject(project)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-pea-panel hover:bg-pea-hover border border-pea-border text-pea-bright text-ui-xs cursor-pointer"
                  >
                    <FolderOpen size={11} />
                    <span>Open</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteProject(project)}
                    aria-label={`Delete ${project.name}`}
                    className="p-1.5 rounded-sm text-pea-muted hover:text-red-300 hover:bg-red-950/40 cursor-pointer"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};
