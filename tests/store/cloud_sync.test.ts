import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { SupabaseClient } from '@supabase/supabase-js';
import {
  deleteCloudProject,
  downloadCloudProjectJson,
  formatCloudSize,
  listCloudProjects,
  MAX_CLOUD_PROJECT_BYTES,
  pullPreferences,
  pushPreferences,
  saveCloudProject,
} from '../../src/core/cloud/cloudSync';
import { isCloudConfigured } from '../../src/core/cloud/supabaseClient';
import { BUILT_IN_ACTIONS, useActionsStore } from '../../src/store/useActionsStore';
import { DEFAULT_SETTINGS } from '../../src/store/useSettingsStore';

function mockSupabase() {
  const storageUpload = vi.fn().mockResolvedValue({ data: { path: 'u1/p1.json' }, error: null });
  const storageDownload = vi.fn().mockResolvedValue({
    data: new Blob(['{"layers":[]}'], { type: 'application/json' }),
    error: null,
  });
  const storageRemove = vi.fn().mockResolvedValue({ data: [], error: null });

  const upsertPrefs = vi.fn().mockResolvedValue({ error: null });
  const maybeSingle = vi.fn().mockResolvedValue({
    data: {
      settings: { defaultBrushSize: 80, defaultExportFormat: 'webp', defaultExportQuality: 10 },
      actions: [
        {
          id: 'custom-1',
          name: 'Synced Action',
          steps: [{ type: 'deselect', label: 'Deselect' }],
          builtIn: false,
        },
      ],
      updated_at: '2026-12-25T00:00:00.000Z',
    },
    error: null,
  });

  const projectRow = {
    id: '11111111-1111-4111-8111-111111111111',
    user_id: 'user-1',
    name: 'Poster',
    width: 1080,
    height: 1350,
    size_bytes: 13,
    storage_path: 'user-1/11111111-1111-4111-8111-111111111111.json',
    updated_at: '2026-12-25T00:00:00.000Z',
    created_at: '2026-12-25T00:00:00.000Z',
  };

  const singleProject = vi.fn().mockResolvedValue({ data: projectRow, error: null });
  const limitProjects = vi.fn().mockResolvedValue({ data: [projectRow], error: null });
  const deleteEq2 = vi.fn().mockResolvedValue({ error: null });

  const client = {
    from: vi.fn((table: string) => {
      if (table === 'user_preferences') {
        return {
          select: () => ({ eq: () => ({ maybeSingle }) }),
          upsert: upsertPrefs,
        };
      }
      return {
        select: () => ({
          eq: () => ({
            order: () => ({ limit: limitProjects }),
          }),
        }),
        upsert: () => ({
          select: () => ({ single: singleProject }),
        }),
        delete: () => ({
          eq: () => ({ eq: deleteEq2 }),
        }),
      };
    }),
    storage: {
      from: () => ({
        upload: storageUpload,
        download: storageDownload,
        remove: storageRemove,
      }),
    },
  } as unknown as SupabaseClient;

  return { client, storageUpload, storageDownload, storageRemove, upsertPrefs, projectRow };
}

describe('Optional Supabase cloud sync', () => {
  beforeEach(() => {
    const store: Record<string, string> = {};
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store[k] ?? null,
      setItem: (k: string, v: string) => {
        store[k] = v;
      },
      removeItem: (k: string) => {
        delete store[k];
      },
    });
  });

  it('reports not configured when Vite Supabase env keys are absent and configured when valid', () => {
    vi.stubEnv('VITE_SUPABASE_URL', '');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', '');
    expect(isCloudConfigured()).toBe(false);

    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co');
    vi.stubEnv('VITE_SUPABASE_ANON_KEY', 'sb_publishable_test');
    expect(isCloudConfigured()).toBe(true);

    vi.unstubAllEnvs();
  });

  it('pulls and sanitizes remote settings and custom actions', async () => {
    const { client } = mockSupabase();
    const res = await pullPreferences(client, 'user-1');
    expect(res).not.toBeNull();
    expect(res!.settings.defaultBrushSize).toBe(80);
    expect(res!.settings.defaultExportFormat).toBe('webp');
    // Invalid quality (10) gets clamped to safe minimum 50
    expect(res!.settings.defaultExportQuality).toBe(50);
    expect(res!.actions).toHaveLength(1);
    expect(res!.actions[0].name).toBe('Synced Action');
  });

  it('pushes only custom actions (never built-in presets)', async () => {
    const { client, upsertPrefs } = mockSupabase();
    await pushPreferences(client, 'user-1', {
      settings: DEFAULT_SETTINGS,
      actions: [
        BUILT_IN_ACTIONS[0],
        {
          id: 'c1',
          name: 'My Macro',
          steps: [{ type: 'deselect', label: 'Deselect' }],
          builtIn: false,
        },
      ],
    });
    expect(upsertPrefs).toHaveBeenCalledTimes(1);
    const payload = upsertPrefs.mock.calls[0][0] as { actions: { id: string }[] };
    expect(payload.actions).toHaveLength(1);
    expect(payload.actions[0].id).toBe('c1');
  });

  it('saves, lists, downloads, and deletes cloud projects with size guard', async () => {
    const { client, storageUpload, storageRemove, projectRow } = mockSupabase();
    const saved = await saveCloudProject(client, 'user-1', {
      existingId: projectRow.id,
      name: 'Poster',
      width: 1080,
      height: 1350,
      projectJson: '{"layers":[]}',
    });
    expect(storageUpload).toHaveBeenCalledTimes(1);
    expect(saved.name).toBe('Poster');

    const listed = await listCloudProjects(client, 'user-1');
    expect(listed).toHaveLength(1);

    const text = await downloadCloudProjectJson(client, saved);
    expect(text).toBe('{"layers":[]}');

    await deleteCloudProject(client, 'user-1', saved);
    expect(storageRemove).toHaveBeenCalledWith([projectRow.storage_path]);

    const huge = 'x'.repeat(MAX_CLOUD_PROJECT_BYTES + 16);
    await expect(
      saveCloudProject(client, 'user-1', {
        name: 'Huge',
        width: 4000,
        height: 4000,
        projectJson: huge,
      })
    ).rejects.toThrow(/50 MB/);
  });

  it('replaces custom actions safely while ignoring built-ins and invalid entries', () => {
    useActionsStore.getState().replaceCustomActions([
      { ...BUILT_IN_ACTIONS[0] },
      { id: 'bad', name: 'Empty', steps: [] },
      {
        id: 'ok-1',
        name: 'Keep Me',
        steps: [{ type: 'deselect', label: 'Clear selection' }],
      },
      {
        id: 'ok-1',
        name: 'Duplicate ID',
        steps: [{ type: 'deselect', label: 'Clear selection' }],
      },
    ]);
    const list = useActionsStore.getState().customActions;
    expect(list).toHaveLength(1);
    expect(list[0].id).toBe('ok-1');
    expect(list[0].name).toBe('Keep Me');
  });

  it('formats cloud file sizes cleanly', () => {
    expect(formatCloudSize(512)).toBe('512 B');
    expect(formatCloudSize(4096)).toBe('4 KB');
    expect(formatCloudSize(2 * 1024 * 1024)).toBe('2.0 MB');
  });
});
