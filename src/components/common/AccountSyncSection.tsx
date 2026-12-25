import React from 'react';
import {
  Cloud,
  CloudOff,
  FolderOpen,
  Loader2,
  LogOut,
  RefreshCw,
  Trash2,
  UploadCloud,
} from 'lucide-react';
import { useAuthStore } from '../../store/useAuthStore';
import { useEditorStore } from '../../store/useEditorStore';
import { formatCloudSize } from '../../core/cloud/cloudSync';
import { notify } from './ToastContainer';
import { saveToCloud } from './saveToCloud';
import { SignInForm } from './SignInForm';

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
  const signOut = useAuthStore((s) => s.signOut);
  const syncPreferencesNow = useAuthStore((s) => s.syncPreferencesNow);
  const refreshCloudProjects = useAuthStore((s) => s.refreshCloudProjects);
  const openCloudProject = useAuthStore((s) => s.openCloudProject);
  const removeCloudProject = useAuthStore((s) => s.removeCloudProject);

  const hasDocument = useEditorStore((s) => s.hasDocument);
  const requestDiscardConfirmation = useEditorStore((s) => s.requestDiscardConfirmation);

  const handleSignOut = async () => {
    try {
      await signOut();
      notify('Signed out. Local files and settings are untouched.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Sign-out failed', 'error');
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
              <p className="text-ui-sm font-medium text-pea-bright">Sign-in is not available here</p>
              <p className="text-ui-xs text-pea-text/75 leading-relaxed">
                Everything works without an account, and your photos stay on this device.
              </p>
            </div>
          </div>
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
            A free account opens the AI tools, PSD, PDF, TIFF and SVG files, larger sizes and cloud projects.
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

          <SignInForm />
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
              onClick={() => void saveToCloud()}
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
