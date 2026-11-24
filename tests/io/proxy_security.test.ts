import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import handler, {
  USER_AGENT,
  isAllowedRelayRequest,
  createMemoryTokenBucket,
  createUpstashRateLimiter,
  setRateLimiter,
  VERCEL_MAX_BYTES,
} from '../../api/proxy.mjs';

interface MockResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: Buffer[];
  headersSent: boolean;
  destroyed: boolean;
  setHeader(key: string, value: string): void;
  write(chunk: Buffer | string): void;
  end(chunk?: Buffer | string): void;
  destroy(): void;
  json(): { error?: string };
}

function createMockRes(): MockResponse {
  const res: MockResponse = {
    statusCode: 200,
    headers: {},
    body: [],
    headersSent: false,
    destroyed: false,
    setHeader(key, value) {
      this.headers[key.toLowerCase()] = String(value);
    },
    write(chunk) {
      this.headersSent = true;
      this.body.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    },
    end(chunk) {
      if (chunk !== undefined) {
        this.body.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      }
      this.headersSent = true;
    },
    destroy() {
      this.destroyed = true;
    },
    json() {
      return JSON.parse(Buffer.concat(this.body).toString('utf8'));
    },
  };
  return res;
}

describe('proxy origin guard', () => {
  const originalVercel = process.env.VERCEL;

  afterEach(() => {
    if (originalVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = originalVercel;
  });

  it('allows same-origin Sec-Fetch-Site requests', () => {
    const check = isAllowedRelayRequest({
      headers: {
        host: 'photoeditooo.vercel.app',
        'sec-fetch-site': 'same-origin',
      },
    });
    expect(check.ok).toBe(true);
  });

  it('rejects cross-site Sec-Fetch-Site requests', () => {
    const check = isAllowedRelayRequest({
      headers: {
        host: 'photoeditooo.vercel.app',
        'sec-fetch-site': 'cross-site',
        origin: 'https://evil.example',
      },
    });
    expect(check.ok).toBe(false);
  });

  it('rejects mismatched Origin header', () => {
    const check = isAllowedRelayRequest({
      headers: {
        host: 'photoeditooo.vercel.app',
        origin: 'https://other-site.example',
      },
    });
    expect(check.ok).toBe(false);
  });

  it('allows matching Origin header', () => {
    const check = isAllowedRelayRequest({
      headers: {
        host: 'photoeditooo.vercel.app',
        origin: 'https://photoeditooo.vercel.app',
      },
    });
    expect(check.ok).toBe(true);
  });

  it('allows local development requests on localhost', () => {
    delete process.env.VERCEL;
    const check = isAllowedRelayRequest({
      headers: {
        host: 'localhost:3000',
      },
    });
    expect(check.ok).toBe(true);
  });

  it('rejects missing origin/referer/sec-fetch-site in production', () => {
    process.env.VERCEL = '1';
    const check = isAllowedRelayRequest({
      headers: {
        host: 'photoeditooo.vercel.app',
      },
    });
    expect(check.ok).toBe(false);
  });
});

describe('proxy per-IP token bucket rate limiter', () => {
  it('enforces burst capacity and refills over time', async () => {
    let clock = 1000;
    const limiter = createMemoryTokenBucket({
      capacity: 2,
      refillPerSecond: 1,
      now: () => clock,
    });

    expect((await limiter.consume('1.2.3.4')).allowed).toBe(true);
    expect((await limiter.consume('1.2.3.4')).allowed).toBe(true);
    const blocked = await limiter.consume('1.2.3.4');
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThanOrEqual(1);

    // Different IP has its own bucket.
    expect((await limiter.consume('5.6.7.8')).allowed).toBe(true);

    // After 1 second, one token refills.
    clock += 1000;
    expect((await limiter.consume('1.2.3.4')).allowed).toBe(true);
  });

  it('supports distributed Upstash/Vercel KV REST pipeline and falls back on network failure', async () => {
    let counter = 0;
    const mockFetch = vi.fn().mockImplementation(async () => {
      counter += 1;
      return new Response(
        JSON.stringify([{ result: counter }, { result: 1 }, { result: 42 }]),
        { status: 200, headers: { 'content-type': 'application/json' } }
      );
    });

    const limiter = createUpstashRateLimiter({
      url: 'https://redis.upstash.io',
      token: 'test-token',
      limit: 2,
      windowSeconds: 60,
      fetchImpl: mockFetch as unknown as typeof fetch,
    });

    expect(await limiter.consume('10.0.0.1')).toEqual({
      allowed: true,
      remaining: 1,
      retryAfterSeconds: 0,
    });
    expect(await limiter.consume('10.0.0.1')).toEqual({
      allowed: true,
      remaining: 0,
      retryAfterSeconds: 0,
    });
    expect(await limiter.consume('10.0.0.1')).toEqual({
      allowed: false,
      remaining: 0,
      retryAfterSeconds: 42,
    });

    // If Upstash fails, falls back seamlessly to local bucket instead of throwing.
    const failingLimiter = createUpstashRateLimiter({
      url: 'https://redis.upstash.io',
      token: 'test-token',
      limit: 2,
      windowSeconds: 60,
      fetchImpl: vi.fn().mockRejectedValue(new Error('network down')) as unknown as typeof fetch,
    });
    const fallbackResult = await failingLimiter.consume('10.0.0.2');
    expect(fallbackResult.allowed).toBe(true);
  });
});

describe('proxy handler security hardening', () => {
  const originalFetch = globalThis.fetch;
  const originalVercel = process.env.VERCEL;

  beforeEach(() => {
    setRateLimiter(createMemoryTokenBucket({ capacity: 100, refillPerSecond: 10 }));
  });

  afterEach(() => {
    globalThis.fetch = originalFetch;
    if (originalVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = originalVercel;
    vi.restoreAllMocks();
  });

  it('uses an honest, identifiable User-Agent without browser spoofing', () => {
    expect(USER_AGENT).toContain('PhotoEditooo');
    expect(USER_AGENT).not.toMatch(/Chrome\/|Mozilla\/5\.0/i);
  });

  it('returns 403 for cross-origin requests', async () => {
    const res = createMockRes();
    await handler(
      {
        method: 'GET',
        url: '/api/proxy?url=https://8.8.8.8/a.png',
        headers: {
          host: 'photoeditooo.vercel.app',
          'sec-fetch-site': 'cross-site',
          origin: 'https://attacker.example',
        },
      },
      res
    );
    expect(res.statusCode).toBe(403);
  });

  it('returns 429 with Retry-After when rate limit is exceeded', async () => {
    setRateLimiter(createMemoryTokenBucket({ capacity: 1, refillPerSecond: 0.1 }));

    const req = {
      method: 'GET',
      url: '/api/proxy?url=http://127.0.0.1/secret',
      headers: {
        host: 'localhost:3000',
        'x-forwarded-for': '203.0.113.5',
      },
    };

    const res1 = createMockRes();
    await handler(req, res1);
    expect(res1.statusCode).toBe(403); // SSRF blocked on first allowed request

    const res2 = createMockRes();
    await handler(req, res2);
    expect(res2.statusCode).toBe(429);
    expect(Number(res2.headers['retry-after'])).toBeGreaterThanOrEqual(1);
  });

  it('blocks redirects to private IP addresses', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: 'http://169.254.169.254/latest/meta-data/' },
      })
    ) as unknown as typeof fetch;

    const res = createMockRes();
    await handler(
      {
        method: 'GET',
        url: '/api/proxy?url=https://8.8.8.8/image.png',
        headers: { host: 'localhost:3000' },
      },
      res
    );
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toMatch(/blocked host/i);
  });

  it('enforces Vercel 4.3 MB limit and reports the real limit in the error message', async () => {
    process.env.VERCEL = '1';
    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(new Uint8Array([0x89, 0x50, 0x4e, 0x47]), {
        status: 200,
        headers: {
          'content-type': 'image/png',
          'content-length': String(VERCEL_MAX_BYTES + 1024),
        },
      })
    ) as unknown as typeof fetch;

    const res = createMockRes();
    await handler(
      {
        method: 'GET',
        url: '/api/proxy?url=https://8.8.8.8/huge.png',
        headers: {
          host: 'photoeditooo.vercel.app',
          'sec-fetch-site': 'same-origin',
        },
      },
      res
    );
    expect(res.statusCode).toBe(413);
    expect(res.json().error).toContain('4.3 MB');
  });

  it('returns actionable 403 when upstream refuses access without spoofing retries', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('Forbidden', { status: 403 }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;

    const res = createMockRes();
    await handler(
      {
        method: 'GET',
        url: '/api/proxy?url=https://8.8.8.8/protected.jpg',
        headers: { host: 'localhost:3000' },
      },
      res
    );
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.statusCode).toBe(403);
    expect(res.json().error).toContain('Open from Computer');
  });

  it('returns 504 on upstream timeout (AbortError)', async () => {
    const abortErr = new Error('The operation was aborted');
    abortErr.name = 'AbortError';
    globalThis.fetch = vi.fn().mockRejectedValue(abortErr) as unknown as typeof fetch;

    const res = createMockRes();
    await handler(
      {
        method: 'GET',
        url: '/api/proxy?url=https://8.8.8.8/slow.png',
        headers: { host: 'localhost:3000' },
      },
      res
    );
    expect(res.statusCode).toBe(504);
  });
});
