import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

function readEnv(key: 'VITE_SUPABASE_URL' | 'VITE_SUPABASE_ANON_KEY'): string {
  try {
    const val = import.meta.env?.[key];
    return typeof val === 'string' ? val.trim() : '';
  } catch {
    return '';
  }
}

export function isCloudConfigured(): boolean {
  const url = readEnv('VITE_SUPABASE_URL');
  const key = readEnv('VITE_SUPABASE_ANON_KEY');
  if (!url || !key) return false;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
  } catch {
    return false;
  }
}

/**
 * Lazily returns the shared Supabase browser client configured for COOP-safe
 * redirect PKCE auth. Returns null when env vars are not set (local-only mode).
 */
export function getSupabaseClient(): SupabaseClient | null {
  if (!isCloudConfigured()) return null;
  if (cachedClient) return cachedClient;

  cachedClient = createClient(
    readEnv('VITE_SUPABASE_URL'),
    readEnv('VITE_SUPABASE_ANON_KEY'),
    {
      auth: {
        flowType: 'pkce',
        detectSessionInUrl: true,
        persistSession: true,
        autoRefreshToken: true,
        storageKey: 'photoeditooo-supabase-auth',
      },
    }
  );
  return cachedClient;
}
