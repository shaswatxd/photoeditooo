import type { LookupFunction } from 'node:net';

export type SafeHostResolver = (hostname: string) => Promise<Array<{ address: string; family: number }>>;

export type UpstreamFetch = (
  input: string | URL,
  init?: { method?: string; headers?: Record<string, string>; signal?: AbortSignal; redirect?: string }
) => Promise<Response>;

export function createPinnedLookup(resolver?: SafeHostResolver): LookupFunction;
export function createPinnedFetch(options?: { resolver?: SafeHostResolver }): UpstreamFetch;
export const pinnedFetch: UpstreamFetch;
