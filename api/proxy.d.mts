export interface RelayRequest {
  method?: string;
  url?: string;
  headers?: Record<string, string | undefined>;
  socket?: { remoteAddress?: string };
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export interface RateLimiter {
  consume(key: string): Promise<RateLimitResult>;
  reset?(): void;
}

export const MAX_BYTES: number;
export const VERCEL_MAX_BYTES: number;
export const TIMEOUT_MS: number;
export const BOT_WALL_MESSAGE: string;
export const USER_AGENT: string;

export function setRateLimiter(limiter: RateLimiter): void;
/** Replaces the upstream fetch; pass null to restore the DNS-pinned default. */
export function setUpstreamFetch(fetchImpl: ((input: string | URL, init?: RequestInit) => Promise<Response>) | null): void;
export function createMemoryTokenBucket(options?: {
  capacity?: number;
  refillPerSecond?: number;
  maxEntries?: number;
  now?: () => number;
}): RateLimiter;
export function createUpstashRateLimiter(options: {
  url: string;
  token: string;
  limit?: number;
  windowSeconds?: number;
  prefix?: string;
  fetchImpl?: typeof fetch;
  fallback?: RateLimiter;
}): RateLimiter;
export function createDefaultRateLimiter(): RateLimiter;
export function isAllowedRelayRequest(req: RelayRequest): { ok: true } | { ok: false; reason: string };

export default function handler(req: RelayRequest, res: unknown): Promise<void>;
