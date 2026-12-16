import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { gzipSync } from 'node:zlib';
import { createPinnedFetch, createPinnedLookup } from '../../api/_lib/pinnedFetch.mjs';
import { isPrivateAddress } from '../../api/_lib/target.mjs';

const PNG_BYTES = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

type Records = Array<{ address: string; family: number }>;

/** Resolver that always answers with loopback, like a rebinding DNS server would. */
const loopbackResolver = async (): Promise<Records> => [{ address: '127.0.0.1', family: 4 }];

/** Same answer, but checked the way resolveSafeHost checks real DNS records. */
const guardedRebindingResolver = async (): Promise<Records> => {
  const records = await loopbackResolver();
  if (records.some((record) => isPrivateAddress(record.address))) {
    throw new Error('Blocked address');
  }
  return records;
};

function lookupOnce(
  lookup: ReturnType<typeof createPinnedLookup>,
  options: { family?: number; all?: boolean }
): Promise<unknown> {
  return new Promise((resolve, reject) => {
    lookup('example.test', options, (error: Error | null, address: unknown, family?: number) => {
      if (error) reject(error);
      else resolve(options.all ? address : { address, family });
    });
  });
}

describe('createPinnedLookup', () => {
  const resolver = async (): Promise<Records> => [
    { address: '93.184.216.34', family: 4 },
    { address: '2606:2800:220:1:248:1893:25c8:1946', family: 6 },
  ];

  it('returns the first vetted address for a single lookup', async () => {
    await expect(lookupOnce(createPinnedLookup(resolver), {})).resolves.toEqual({
      address: '93.184.216.34',
      family: 4,
    });
  });

  it('returns every vetted address when all records are requested', async () => {
    await expect(lookupOnce(createPinnedLookup(resolver), { all: true })).resolves.toHaveLength(2);
  });

  it('honours a requested address family', async () => {
    await expect(lookupOnce(createPinnedLookup(resolver), { family: 6 })).resolves.toEqual({
      address: '2606:2800:220:1:248:1893:25c8:1946',
      family: 6,
    });
  });

  it('fails when the resolver refuses the host', async () => {
    await expect(lookupOnce(createPinnedLookup(guardedRebindingResolver), {})).rejects.toThrow(
      /blocked/i
    );
  });
});

describe('createPinnedFetch', () => {
  let server: Server;
  let port = 0;
  let hits = 0;

  beforeAll(async () => {
    server = createServer((req, res) => {
      hits += 1;
      if (req.url === '/redirect') {
        res.writeHead(302, { location: 'http://169.254.169.254/latest/meta-data/' });
        res.end();
        return;
      }
      if (req.url === '/gzip.png') {
        res.writeHead(200, { 'content-type': 'image/png', 'content-encoding': 'gzip' });
        res.end(gzipSync(PNG_BYTES));
        return;
      }
      if (req.url === '/empty') {
        res.writeHead(204);
        res.end();
        return;
      }
      res.writeHead(200, { 'content-type': 'image/png', 'x-upstream-host': req.headers.host ?? '' });
      res.end(PNG_BYTES);
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    port = (server.address() as AddressInfo).port;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('connects to the address the resolver vetted, not a fresh DNS answer', async () => {
    // `.invalid` never resolves in public DNS, so a successful request proves the
    // socket used the pinned lookup.
    const fetchImpl = createPinnedFetch({ resolver: loopbackResolver });
    const response = await fetchImpl(`http://photos.invalid:${port}/cat.png`);
    expect(response.status).toBe(200);
    expect(response.headers.get('x-upstream-host')).toBe(`photos.invalid:${port}`);
    expect(Buffer.from(await response.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it('never opens a connection when the vetted lookup blocks the address', async () => {
    const before = hits;
    const fetchImpl = createPinnedFetch({ resolver: guardedRebindingResolver });
    await expect(fetchImpl(`http://rebind.invalid:${port}/cat.png`)).rejects.toThrow(/blocked/i);
    expect(hits).toBe(before);
  });

  it('returns redirects without following them', async () => {
    const fetchImpl = createPinnedFetch({ resolver: loopbackResolver });
    const response = await fetchImpl(`http://photos.invalid:${port}/redirect`);
    expect(response.status).toBe(302);
    expect(response.headers.get('location')).toBe('http://169.254.169.254/latest/meta-data/');
  });

  it('decodes compressed bodies like fetch()', async () => {
    const fetchImpl = createPinnedFetch({ resolver: loopbackResolver });
    const response = await fetchImpl(`http://photos.invalid:${port}/gzip.png`);
    expect(response.headers.get('content-encoding')).toBeNull();
    expect(Buffer.from(await response.arrayBuffer())).toEqual(PNG_BYTES);
  });

  it('returns a null body for HEAD requests and no-content statuses', async () => {
    const fetchImpl = createPinnedFetch({ resolver: loopbackResolver });
    const head = await fetchImpl(`http://photos.invalid:${port}/cat.png`, { method: 'HEAD' });
    expect(head.body).toBeNull();
    const empty = await fetchImpl(`http://photos.invalid:${port}/empty`);
    expect(empty.status).toBe(204);
    expect(empty.body).toBeNull();
  });

  it('rejects unsupported protocols and methods', async () => {
    const fetchImpl = createPinnedFetch({ resolver: loopbackResolver });
    await expect(fetchImpl('ftp://photos.invalid/cat.png')).rejects.toThrow(/protocol/i);
    await expect(fetchImpl(`http://photos.invalid:${port}/`, { method: 'POST' })).rejects.toThrow(
      /method/i
    );
  });

  it('aborts in-flight requests through the signal', async () => {
    const fetchImpl = createPinnedFetch({ resolver: loopbackResolver });
    const controller = new AbortController();
    controller.abort();
    await expect(
      fetchImpl(`http://photos.invalid:${port}/cat.png`, { signal: controller.signal })
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
