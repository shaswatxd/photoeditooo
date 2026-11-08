import { describe, it, expect } from 'vitest';
import { onRequest } from '../../functions/api/proxy';

describe('Cloudflare Pages Functions - /api/proxy', () => {
  it('rejects unsupported HTTP methods with 405', async () => {
    const req = new Request('https://photoeditooo.pages.dev/api/proxy', {
      method: 'POST',
    });
    const res = await onRequest({ request: req });
    expect(res.status).toBe(405);
    expect(res.headers.get('Allow')).toBe('GET, HEAD');
    const data = await res.json();
    expect(data.error).toBe('Method not allowed');
  });

  it('rejects missing URL parameter with 400', async () => {
    const req = new Request('https://photoeditooo.pages.dev/api/proxy', {
      method: 'GET',
    });
    const res = await onRequest({ request: req });
    expect(res.status).toBe(400);
    const data = await res.json();
    expect(data.error).toBe('Missing image URL');
  });

  it('rejects invalid URL protocols with 400', async () => {
    const req = new Request('https://photoeditooo.pages.dev/api/proxy?url=' + encodeURIComponent('file:///etc/passwd'), {
      method: 'GET',
    });
    const res = await onRequest({ request: req });
    expect(res.status).toBe(400);
  });

  it('rejects internal and loopback hosts with 400 or 403', async () => {
    const req = new Request('https://photoeditooo.pages.dev/api/proxy?url=' + encodeURIComponent('http://localhost:3000/pic.jpg'), {
      method: 'GET',
    });
    const res = await onRequest({ request: req });
    expect([400, 403]).toContain(res.status);
    const data = await res.json();
    expect(data.error).toMatch(/Blocked host/);
  });
});
