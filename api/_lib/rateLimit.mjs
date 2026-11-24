/**
 * Per-IP token bucket rate limiter for /api/proxy.
 *
 * The limiter uses a small async interface so a distributed backend (such as
 * Vercel KV or Upstash Redis) can replace the default in-memory store without
 * changing the proxy handler.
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
