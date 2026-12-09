/**
 * Per-IP rate limiters for /api/proxy.
 *
 * Uses Upstash Redis / Vercel KV REST API automatically when environment
 * variables (UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN, or
 * KV_REST_API_URL + KV_REST_API_TOKEN) are configured, and falls back to an
 * in-memory token bucket for local development or single-instance deploys.
 */

export function getClientIp(req) {
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim();
  }
  const realIp = req.headers?.['x-real-ip'];
  if (typeof realIp === 'string' && realIp.trim()) {
    return realIp.trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

export function createMemoryTokenBucket({
  capacity = 30,
  refillPerSecond = 0.5,
  maxEntries = 1000,
  now = () => Date.now(),
} = {}) {
  const buckets = new Map();

  function pruneOldest() {
    if (buckets.size < maxEntries) return;
    const firstKey = buckets.keys().next().value;
    if (firstKey !== undefined) {
      buckets.delete(firstKey);
    }
  }

  return {
    async consume(key) {
      const ts = now();
      let entry = buckets.get(key);
      if (!entry) {
        pruneOldest();
        entry = { tokens: capacity, lastRefill: ts };
        buckets.set(key, entry);
      } else {
        const elapsedSeconds = Math.max(0, (ts - entry.lastRefill) / 1000);
        entry.tokens = Math.min(capacity, entry.tokens + elapsedSeconds * refillPerSecond);
        entry.lastRefill = ts;
      }

      if (entry.tokens >= 1) {
        entry.tokens -= 1;
        return {
          allowed: true,
          remaining: Math.floor(entry.tokens),
          retryAfterSeconds: 0,
        };
      }

      const missing = 1 - entry.tokens;
      const retryAfterSeconds = Math.max(1, Math.ceil(missing / refillPerSecond));
      return {
        allowed: false,
        remaining: 0,
        retryAfterSeconds,
      };
    },
    reset() {
      buckets.clear();
    },
  };
}

/**
 * Zero-dependency Upstash Redis / Vercel KV REST fixed-window rate limiter.
 * Falls back to the provided local bucket if the remote store is unreachable.
 */
export function createUpstashRateLimiter({
  url,
  token,
  limit = 30,
  windowSeconds = 60,
  prefix = 'photoeditooo:rl:proxy:',
  fetchImpl = globalThis.fetch,
  fallback = createMemoryTokenBucket({ capacity: limit, refillPerSecond: limit / windowSeconds }),
}) {
  const baseUrl = String(url || '').replace(/\/+$/, '');

  return {
    async consume(key) {
      const redisKey = `${prefix}${key}`;
      try {
        const res = await fetchImpl(`${baseUrl}/pipeline`, {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify([
            ['INCR', redisKey],
            ['EXPIRE', redisKey, windowSeconds, 'NX'],
            ['TTL', redisKey],
          ]),
        });

        if (!res.ok) {
          return fallback.consume(key);
        }

        const data = await res.json();
        const count = Number(data?.[0]?.result ?? 0);
        const ttl = Number(data?.[2]?.result ?? windowSeconds);

        if (!Number.isFinite(count) || count <= 0) {
          return fallback.consume(key);
        }

        if (count <= limit) {
          return {
            allowed: true,
            remaining: Math.max(0, limit - count),
            retryAfterSeconds: 0,
          };
        }

        return {
          allowed: false,
          remaining: 0,
          retryAfterSeconds: Math.max(1, Number.isFinite(ttl) && ttl > 0 ? Math.ceil(ttl) : windowSeconds),
        };
      } catch {
        return fallback.consume(key);
      }
    },
  };
}

/**
 * Selects Upstash/Vercel KV automatically when credentials exist in the
 * environment; otherwise returns an in-memory token bucket.
 */
export function createDefaultRateLimiter() {
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;
  if (url && token) {
    return createUpstashRateLimiter({ url, token, limit: 30, windowSeconds: 60 });
  }
  return createMemoryTokenBucket({ capacity: 30, refillPerSecond: 0.5 });
}
