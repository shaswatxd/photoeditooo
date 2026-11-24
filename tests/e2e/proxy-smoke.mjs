/**
 * Local smoke test for the /api/proxy image relay.
 *
 * Spins a Node server that mounts the real image relay handler next to the built
 * static site, then checks the relay contract end to end:
 * bad input, SSRF guard, HTML rejection, real image bytes, size headers.
 *
 * Usage: node tests/e2e/proxy-smoke.mjs [port]
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import handler from '../../api/proxy.mjs';

const PORT = Number(process.argv[2] || 4175);
const DIST = resolve(process.cwd(), 'dist');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.tflite': 'application/octet-stream',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
};

const server = createServer((req, res) => {
  if ((req.url || '').startsWith('/api/')) {
    handler(req, res);
    return;
  }

  const distPath = join(DIST, decodeURIComponent((req.url || '/').split('?')[0]));
  const file = existsSync(distPath) && statSync(distPath).isFile() ? distPath : join(DIST, 'index.html');
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME[extname(file)] || 'application/octet-stream');
  createReadStream(file).pipe(res);
});

await new Promise((resolveReady) => server.listen(PORT, resolveReady));
const base = `http://localhost:${PORT}/api/proxy`;
console.log('relay listening on', base);

const checks = [];
function check(name, condition, detail) {
  checks.push({ name, ok: Boolean(condition), detail });
  console.log(`${condition ? 'PASS' : 'FAIL'}  ${name}${detail ? '  -> ' + detail : ''}`);
}

// 1. Missing URL
let res = await fetch(base);
check('missing url -> 400', res.status === 400, `status ${res.status}`);

// 2. SSRF: loopback + metadata
res = await fetch(`${base}?url=${encodeURIComponent('http://127.0.0.1:8080/secret')}`);
check('loopback blocked -> 403/400', res.status === 403 || res.status === 400, `status ${res.status}`);

res = await fetch(`${base}?url=${encodeURIComponent('http://169.254.169.254/latest/meta-data/')}`);
check('cloud metadata blocked', res.status === 403 || res.status === 400, `status ${res.status}`);

// 3. Non-image scheme
res = await fetch(`${base}?url=${encodeURIComponent('ftp://example.com/a.png')}`);
check('ftp rejected -> 400', res.status === 400, `status ${res.status}`);

// 4. HTML page instead of an image
res = await fetch(`${base}?url=${encodeURIComponent('https://example.com/')}`);
check('html page rejected -> 415/502', res.status === 415 || res.status === 502, `status ${res.status}`);

// 5. Real image through the relay
const imageUrl = 'https://images.pexels.com/photos/415829/pexels-photo-415829.jpeg?w=600';
res = await fetch(`${base}?url=${encodeURIComponent(imageUrl)}`);
const bytes = res.ok ? Buffer.from(await res.arrayBuffer()) : Buffer.alloc(0);
check(
  'public image fetched',
  res.status === 200 && bytes.length > 10000 && (res.headers.get('content-type') || '').startsWith('image/'),
  `status ${res.status}, ${bytes.length} bytes, ${res.headers.get('content-type')}`
);
check('nosniff + cache headers', res.headers.get('x-content-type-options') === 'nosniff' && Boolean(res.headers.get('cache-control')));

// 6. Scheme-less URL is rejected by the handler (the client normalizes it first)
res = await fetch(`${base}?url=${encodeURIComponent('images.pexels.com/photos/415829/pexels-photo-415829.jpeg')}`);
check('handler normalizes scheme-less url', res.status === 200, `status ${res.status}`);

server.close();
const failed = checks.filter((c) => !c.ok);
console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`);
process.exit(failed.length === 0 ? 0 : 1);
