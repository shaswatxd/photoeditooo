import { signInReturnError, withoutSignInResult } from '../core/cloud/signInReturn';
import { notify } from '../components/common/ToastContainer';
import { create } from 'zustand';
import { canReturnFromGoogle, googleSignInUrl, preferSupabaseRedirect, takeGoogleToken } from '../core/cloud/googleSignIn';
import type { User } from '@supabase/supabase-js';
import { getSupabaseClient, isCloudConfigured } from '../core/cloud/supabaseClient';
import {
  deleteCloudProject,
  downloadCloudProjectJson,
  listCloudProjects,
  pullPreferences,
  pushPreferences,
  saveCloudProject,
  type CloudProjectMeta,
} from '../core/cloud/cloudSync';
import { useSettingsStore, type SettingsValues } from './useSettingsStore';
import { useActionsStore } from './useActionsStore';
import { saveWaitingLook } from './myLooks';
import { useEditorStore } from './useEditorStore';
import { ProjectSerializer } from '../core/io/ProjectSerializer';

export type SyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

const AUTO_SYNC_KEY = 'photoeditooo-cloud-autosync';

const SIGNED_IN_KEY = 'photoeditooo-signed-in';

/** True when the last visit on this device ended signed in. */
export function signedInBefore(): boolean {
  try {
    return localStorage.getItem(SIGNED_IN_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberSignedIn(yes: boolean): void {
  try {
    if (yes) localStorage.setItem(SIGNED_IN_KEY, '1');
    else localStorage.removeItem(SIGNED_IN_KEY);
  } catch {
    // Storage is blocked: the account is only checked online.
  }
}

function readAutoSyncPref(): boolean {
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(AUTO_SYNC_KEY) : null;
    return raw !== 'false';
  } catch {
    return true;
  }
}

function writeAutoSyncPref(enabled: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(AUTO_SYNC_KEY, String(enabled));
  } catch {
    // Ignore storage errors
  }
}

function extractSettingsValues(): SettingsValues {
  const s = useSettingsStore.getState();
  return {
    autosaveEnabled: s.autosaveEnabled,
    autosaveIntervalMs: s.autosaveIntervalMs,
    historySteps: s.historySteps,
    useWorkerForFilters: s.useWorkerForFilters,
    useGpuForFilters: s.useGpuForFilters,
    highQualitySegmentation: s.highQualitySegmentation,
    aiRemoveObject: s.aiRemoveObject,
    rulerVisible: s.rulerVisible,
    gridVisible: s.gridVisible,
    snapToGuides: s.snapToGuides,
    defaultBrushSize: s.defaultBrushSize,
    invertScrollZoom: s.invertScrollZoom,
    defaultExportFormat: s.defaultExportFormat,
    defaultExportQuality: s.defaultExportQuality,
    defaultExportDpi: s.defaultExportDpi,
    motionPreference: s.motionPreference,
  };
}

export interface AuthUserSummary {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
}

function toUserSummary(user: User): AuthUserSummary {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const name =
    (typeof meta.full_name === 'string' && meta.full_name.trim()) ||
    (typeof meta.name === 'string' && meta.name.trim()) ||
    user.email?.split('@')[0] ||
    'Creator';
  const avatarUrl =
    (typeof meta.avatar_url === 'string' && meta.avatar_url) ||
    (typeof meta.picture === 'string' && meta.picture) ||
    undefined;
  return {
    id: user.id,
    email: user.email ?? '',
    name,
    avatarUrl,
  };
}

interface AuthStoreState {
  configured: boolean;
  initialized: boolean;
  busy: boolean;
  user: AuthUserSummary | null;
  autoSync: boolean;
  syncStatus: SyncStatus;
  lastSyncedAt: string | null;
  syncError: string | null;
  cloudProjects: CloudProjectMeta[];
  loadingProjects: boolean;

  initAuth: () => () => void;
  setAutoSync: (enabled: boolean) => void;
  signInWithGoogle: () => Promise<void>;
  sendMagicLink: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  syncPreferencesNow: () => Promise<void>;
  pullPreferencesNow: () => Promise<void>;
  refreshCloudProjects: () => Promise<void>;
  /** The cloud project the open document was opened from or saved to in this session. */
  linkedCloudProject: () => CloudProjectMeta | undefined;
  saveCurrentDocumentToCloud: (existingId?: string) => Promise<CloudProjectMeta | null>;
  openCloudProject: (project: CloudProjectMeta) => Promise<void>;
  removeCloudProject: (project: CloudProjectMeta) => Promise<void>;
}

let applyingRemoteUpdate = false;
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let initializedOnce = false;
/** Open document id -> cloud project id. */
const cloudLinks = new Map<string, string>();

function linkOpenDocument(projectId: string): void {
  const documentId = useEditorStore.getState().activeDocumentId;
  if (documentId) cloudLinks.set(documentId, projectId);
}

export const useAuthStore = create<AuthStoreState>((set, get) => ({
  configured: isCloudConfigured(),
  initialized: false,
  busy: false,
  user: null,
  autoSync: readAutoSyncPref(),
  syncStatus: 'idle',
  lastSyncedAt: null,
  syncError: null,
  cloudProjects: [],
  loadingProjects: false,

  initAuth: () => {
    const configured = isCloudConfigured();
    // Read before the client is made: it may clean the address itself.
    const returnedTo = configured ? window.location.href : '';
    const client = getSupabaseClient();
    set({ configured });

    if (!client) {
      set({ initialized: true });
      return () => undefined;
    }

    if (initializedOnce) return () => undefined;
    initializedOnce = true;

    const handleSignedIn = (user: User) => {
      const summary = toUserSummary(user);
      const prevId = get().user?.id;
      rememberSignedIn(true);
      set({ user: summary, syncError: null });
      if (prevId !== summary.id) {
        // With auto-sync off, settings changed on this device must not be replaced on every visit.
        // A look saved just before signing in is added after the pull, which replaces the list.
        void (get().autoSync ? get().pullPreferencesNow() : Promise.resolve()).then(() => {
          const look = saveWaitingLook();
          if (look) notify(`Saved "${look}" to My looks`, 'success');
        });
        void get().refreshCloudProjects();
      }
    };

    const finishStart = (user: User | undefined) => {
      if (user) handleSignedIn(user);
      const cameBackWithCode = new URL(returnedTo).searchParams.has('code');
      const problem =
        signInReturnError(returnedTo) ??
        (cameBackWithCode && !user
          ? 'Sign-in did not finish. Open the link in the same browser you asked for it in.'
          : null);
      set({ initialized: true, ...(problem ? { syncError: problem } : {}) });
      if (problem) notify(problem, 'error');
      if (problem || cameBackWithCode) {
        window.history.replaceState(window.history.state, '', withoutSignInResult(window.location.href));
      }
    };
    const fromGoogle = new URL(returnedTo).hash.includes('id_token=');
    const start = async () => {
      if (fromGoogle) {
        // The token must not stay in the address or the history.
        window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
        const answer = takeGoogleToken(returnedTo);
        const result = answer && (await client.auth.signInWithIdToken({ provider: 'google', ...answer }));
        if (!result || result.error) {
          preferSupabaseRedirect();
          const message = 'Google sign-in did not finish. Please try again.';
          set({ syncError: message });
          notify(message, 'error');
        }
      }
      return (await client.auth.getSession()).data.session?.user;
    };
    start().then(finishStart, () => finishStart(undefined));

    // Back from Google's page can restore this one as it was left, with the button still waiting.
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) set({ busy: false });
    };
    window.addEventListener('pageshow', onPageShow);

    const { data: listener } = client.auth.onAuthStateChange((event, session) => {
      if (session?.user && (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'INITIAL_SESSION')) {
        handleSignedIn(session.user);
      } else if (event === 'SIGNED_OUT') {
        rememberSignedIn(false);
        set({
          user: null,
          syncStatus: 'idle',
          lastSyncedAt: null,
          syncError: null,
          cloudProjects: [],
        });
      }
    });

    const scheduleAutoSync = () => {
      if (applyingRemoteUpdate) return;
      const { user, autoSync } = get();
      if (!user || !autoSync) return;
      if (syncTimer) clearTimeout(syncTimer);
      syncTimer = setTimeout(() => {
        syncTimer = null;
        void get().syncPreferencesNow();
      }, 1500);
    };

    const unsubSettings = useSettingsStore.subscribe(scheduleAutoSync);
    const unsubActions = useActionsStore.subscribe((state, prev) => {
      if (state.customActions !== prev.customActions) {
        scheduleAutoSync();
      }
    });

    return () => {
      if (syncTimer) {
        clearTimeout(syncTimer);
        syncTimer = null;
      }
      window.removeEventListener('pageshow', onPageShow);
      listener.subscription.unsubscribe();
      unsubSettings();
      unsubActions();
      initializedOnce = false;
    };
  },

  setAutoSync: (enabled) => {
    writeAutoSyncPref(enabled);
    set({ autoSync: enabled });
    if (enabled && get().user) {
      void get().syncPreferencesNow();
    }
  },

  signInWithGoogle: async () => {
    const client = getSupabaseClient();
    if (!client) throw new Error('Cloud sync is not configured yet.');
    set({ busy: true, syncError: null });
    try {
      if (canReturnFromGoogle(window.location.origin)) {
        window.location.assign(await googleSignInUrl());
        return;
      }
      const { error } = await client.auth.signInWithOAuth({
        provider: 'google',
        options: {
          // Redirect PKCE flow keeps Cross-Origin-Opener-Policy: same-origin intact.
          redirectTo: window.location.origin,
          skipBrowserRedirect: false,
        },
      });
      if (error) throw error;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Google sign-in failed.';
      set({ syncError: message, busy: false });
      throw new Error(message, { cause: err });
    }
  },

  sendMagicLink: async (email) => {
    const client = getSupabaseClient();
    if (!client) throw new Error('Cloud sync is not configured yet.');
    const trimmed = email.trim();
    if (!trimmed || !trimmed.includes('@')) {
      throw new Error('Enter a valid email address.');
    }
    set({ busy: true, syncError: null });
    try {
      const { error } = await client.auth.signInWithOtp({
        email: trimmed,
        options: {
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) throw error;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not send sign-in link.';
      set({ syncError: message });
      throw new Error(message, { cause: err });
    } finally {
      set({ busy: false });
    }
  },

  signOut: async () => {
    const client = getSupabaseClient();
    set({ busy: true, syncError: null });
    try {
      if (client) {
        // This device only: other signed-in devices keep their session.
        const { error } = await client.auth.signOut({ scope: 'local' });
        if (error) throw error;
      }
      set({
        user: null,
        syncStatus: 'idle',
        lastSyncedAt: null,
        cloudProjects: [],
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Sign-out failed.';
      set({ syncError: message });
      throw new Error(message, { cause: err });
    } finally {
      set({ busy: false });
    }
  },

  pullPreferencesNow: async () => {
    const client = getSupabaseClient();
    const user = get().user;
    if (!client || !user) return;
    set({ syncStatus: 'syncing', syncError: null });
    try {
      const remote = await pullPreferences(client, user.id);
      if (remote) {
        applyingRemoteUpdate = true;
        try {
          useSettingsStore.getState().update(remote.settings);
          useActionsStore.getState().replaceCustomActions(remote.actions);
        } finally {
          applyingRemoteUpdate = false;
        }
        set({
          syncStatus: 'synced',
          lastSyncedAt: remote.updatedAt ?? new Date().toISOString(),
          syncError: null,
        });
      } else {
        // First login for this user: seed cloud with current local prefs.
        await get().syncPreferencesNow();
      }
    } catch (err) {
      set({
        syncStatus: 'error',
        syncError: err instanceof Error ? err.message : 'Could not pull cloud settings.',
      });
    }
  },

  syncPreferencesNow: async () => {
    const client = getSupabaseClient();
    const user = get().user;
    if (!client || !user) return;
    set({ syncStatus: 'syncing', syncError: null });
    try {
      const updatedAt = await pushPreferences(client, user.id, {
        settings: extractSettingsValues(),
        actions: useActionsStore.getState().customActions,
      });
      set({ syncStatus: 'synced', lastSyncedAt: updatedAt, syncError: null });
    } catch (err) {
      set({
        syncStatus: 'error',
        syncError: err instanceof Error ? err.message : 'Could not sync settings.',
      });
    }
  },

  refreshCloudProjects: async () => {
    const client = getSupabaseClient();
    const user = get().user;
    if (!client || !user) return;
    set({ loadingProjects: true });
    try {
      const list = await listCloudProjects(client, user.id);
      set({ cloudProjects: list });
    } catch (err) {
      set({ syncError: err instanceof Error ? err.message : 'Could not load cloud projects.' });
    } finally {
      set({ loadingProjects: false });
    }
  },

  linkedCloudProject: () => {
    const id = cloudLinks.get(useEditorStore.getState().activeDocumentId ?? '');
    return get().cloudProjects.find((p) => p.id === id);
  },

  saveCurrentDocumentToCloud: async (existingId) => {
    const client = getSupabaseClient();
    const user = get().user;
    if (!client || !user) throw new Error('Sign in to save projects to the cloud.');
    const editor = useEditorStore.getState();
    if (!editor.hasDocument || editor.layers.length === 0) {
      throw new Error('Open a document before saving to the cloud.');
    }

    set({ syncStatus: 'syncing', syncError: null });
    try {
      const projectJson = await ProjectSerializer.serializeAsync({
        name: editor.document.name,
        width: editor.document.width,
        height: editor.document.height,
        layers: editor.layers,
        activeLayerId: editor.activeLayerId,
        selection: editor.selectionMask.hasSelection()
          ? editor.selectionMask.getMaskData(editor.document.width, editor.document.height)
          : null,
        savedSelections: editor.savedSelections,
      });

      const saved = await saveCloudProject(client, user.id, {
        existingId,
        name: editor.document.name,
        width: editor.document.width,
        height: editor.document.height,
        projectJson,
      });
      // The user may have switched tabs during the upload.
      if (editor.activeDocumentId) cloudLinks.set(editor.activeDocumentId, saved.id);
      const rest = get().cloudProjects.filter((p) => p.id !== saved.id);
      set({
        cloudProjects: [saved, ...rest],
        syncStatus: 'synced',
        lastSyncedAt: saved.updatedAt,
      });
      return saved;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Cloud save failed.';
      set({ syncStatus: 'error', syncError: message });
      throw new Error(message, { cause: err });
    }
  },

  openCloudProject: async (project) => {
    const client = getSupabaseClient();
    if (!client) throw new Error('Cloud sync is not configured yet.');
    set({ syncStatus: 'syncing', syncError: null });
    try {
      const json = await downloadCloudProjectJson(client, project);
      const loaded = await ProjectSerializer.deserialize(json);
      const editor = useEditorStore.getState();
      editor.openDocumentSafe({
        name: loaded.name,
        width: loaded.width,
        height: loaded.height,
        layers: loaded.layers,
        activeLayerId: loaded.activeLayerId || loaded.layers[0]?.id,
        selection: loaded.selection,
        savedSelections: loaded.savedSelections,
      });
      linkOpenDocument(project.id);
      useEditorStore.getState().openModal(null);
      set({ syncStatus: 'synced' });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not open cloud project.';
      set({ syncStatus: 'error', syncError: message });
      throw new Error(message, { cause: err });
    }
  },

  removeCloudProject: async (project) => {
    const client = getSupabaseClient();
    const user = get().user;
    if (!client || !user) return;
    set({ syncError: null });
    try {
      await deleteCloudProject(client, user.id, project);
      set({ cloudProjects: get().cloudProjects.filter((p) => p.id !== project.id) });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Could not delete cloud project.';
      set({ syncError: message });
      throw new Error(message, { cause: err });
    }
  },
}));
