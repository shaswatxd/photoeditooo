import type { SupabaseClient } from '@supabase/supabase-js';
import { sanitizeSettings, type SettingsValues } from '../../store/useSettingsStore';
import type { EditorAction } from '../../store/useActionsStore';

export const CLOUD_PROJECT_BUCKET = 'projects';
export const MAX_CLOUD_PROJECT_BYTES = 50 * 1024 * 1024; // 50 MB per project

export interface CloudPreferencesPayload {
  settings: SettingsValues;
  actions: EditorAction[];
  updatedAt?: string;
}

export interface CloudProjectMeta {
  id: string;
  userId: string;
  name: string;
  width: number;
  height: number;
  sizeBytes: number;
  storagePath: string;
  updatedAt: string;
  createdAt: string;
}

export interface SaveCloudProjectInput {
  existingId?: string;
  name: string;
  width: number;
  height: number;
  projectJson: string;
}

type DbProjectRow = {
  id: string;
  user_id: string;
  name: string;
  width: number;
  height: number;
  size_bytes: number;
  storage_path: string;
  updated_at: string;
  created_at: string;
};

function mapProjectRow(row: DbProjectRow): CloudProjectMeta {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    width: row.width,
    height: row.height,
    sizeBytes: row.size_bytes,
    storagePath: row.storage_path,
    updatedAt: row.updated_at,
    createdAt: row.created_at,
  };
}

export function utf8ByteLength(str: string): number {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str).byteLength;
  }
  return str.length * 2;
}

export async function pullPreferences(
  client: SupabaseClient,
  userId: string
): Promise<CloudPreferencesPayload | null> {
  const { data, error } = await client
    .from('user_preferences')
    .select('settings, actions, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) {
    throw new Error(`Could not load synced settings: ${error.message}`);
  }
  if (!data) return null;

  const rawSettings =
    data.settings && typeof data.settings === 'object'
      ? (data.settings as Partial<SettingsValues>)
      : undefined;
  const rawActions = Array.isArray(data.actions) ? (data.actions as EditorAction[]) : [];

  return {
    settings: sanitizeSettings(rawSettings),
    actions: rawActions,
    updatedAt: typeof data.updated_at === 'string' ? data.updated_at : undefined,
  };
}

export async function pushPreferences(
  client: SupabaseClient,
  userId: string,
  payload: { settings: SettingsValues; actions: EditorAction[] }
): Promise<string> {
  const updatedAt = new Date().toISOString();
  const customOnly = payload.actions.filter((a) => !a.builtIn);

  const { error } = await client.from('user_preferences').upsert(
    {
      user_id: userId,
      settings: sanitizeSettings(payload.settings),
      actions: customOnly,
      updated_at: updatedAt,
    },
    { onConflict: 'user_id' }
  );

  if (error) {
    throw new Error(`Could not sync settings: ${error.message}`);
  }
  return updatedAt;
}

export async function listCloudProjects(
  client: SupabaseClient,
  userId: string
): Promise<CloudProjectMeta[]> {
  const { data, error } = await client
    .from('cloud_projects')
    .select('id, user_id, name, width, height, size_bytes, storage_path, updated_at, created_at')
    .eq('user_id', userId)
    .order('updated_at', { ascending: false })
    .limit(50);

  if (error) {
    throw new Error(`Could not list cloud projects: ${error.message}`);
  }
  return ((data ?? []) as DbProjectRow[]).map(mapProjectRow);
}

export async function saveCloudProject(
  client: SupabaseClient,
  userId: string,
  input: SaveCloudProjectInput
): Promise<CloudProjectMeta> {
  const sizeBytes = utf8ByteLength(input.projectJson);
  if (sizeBytes > MAX_CLOUD_PROJECT_BYTES) {
    throw new Error(
      `Project is too large for cloud sync (${Math.round(sizeBytes / (1024 * 1024))} MB; limit is 50 MB). Export a local file instead.`
    );
  }

  const projectId =
    input.existingId && /^[0-9a-f-]{36}$/i.test(input.existingId)
      ? input.existingId
      : crypto.randomUUID();
  const storagePath = `${userId}/${projectId}.json`;
  const cleanName = input.name.trim().slice(0, 120) || 'Untitled';
  const blob = new Blob([input.projectJson], { type: 'application/json' });

  const { error: uploadError } = await client.storage
    .from(CLOUD_PROJECT_BUCKET)
    .upload(storagePath, blob, {
      contentType: 'application/json',
      upsert: true,
    });

  if (uploadError) {
    throw new Error(`Could not upload project file: ${uploadError.message}`);
  }

  const now = new Date().toISOString();
  const { data, error: dbError } = await client
    .from('cloud_projects')
    .upsert(
      {
        id: projectId,
        user_id: userId,
        name: cleanName,
        width: Math.max(1, Math.round(input.width)),
        height: Math.max(1, Math.round(input.height)),
        size_bytes: sizeBytes,
        storage_path: storagePath,
        updated_at: now,
      },
      { onConflict: 'id' }
    )
    .select('id, user_id, name, width, height, size_bytes, storage_path, updated_at, created_at')
    .single();

  if (dbError) {
    throw new Error(`Could not save project record: ${dbError.message}`);
  }
  return mapProjectRow(data as DbProjectRow);
}

export async function downloadCloudProjectJson(
  client: SupabaseClient,
  project: Pick<CloudProjectMeta, 'storagePath'>
): Promise<string> {
  const { data, error } = await client.storage
    .from(CLOUD_PROJECT_BUCKET)
    .download(project.storagePath);

  if (error || !data) {
    throw new Error(`Could not download cloud project: ${error?.message ?? 'Empty response'}`);
  }
  return data.text();
}

export async function deleteCloudProject(
  client: SupabaseClient,
  userId: string,
  project: Pick<CloudProjectMeta, 'id' | 'storagePath'>
): Promise<void> {
  const { error: storageError } = await client.storage
    .from(CLOUD_PROJECT_BUCKET)
    .remove([project.storagePath]);

  if (storageError) {
    throw new Error(`Could not delete cloud file: ${storageError.message}`);
  }

  const { error: dbError } = await client
    .from('cloud_projects')
    .delete()
    .eq('id', project.id)
    .eq('user_id', userId);

  if (dbError) {
    throw new Error(`Could not remove project entry: ${dbError.message}`);
  }
}

export function formatCloudSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
