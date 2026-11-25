/**
 * Serves the built site plus the real /api/proxy handler on one origin.
 * Used for local end-to-end checks that need the same-origin relay.
 *
 * Usage: node scripts/serve-dist-with-api.mjs [port]
 */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import handler from '../api/proxy.mjs';

const PORT = Number(process.argv[2] || 4176);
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

const STATIC_PREFIXES = ['/assets/', '/models/', '/mediapipe/', '/data/', '/stock/', '/icons/'];

const server = createServer((req, res) => {
  if ((req.url || '').startsWith('/api/')) {
    handler(req, res);
    return;
  }
  const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  const distPath = join(DIST, urlPath);
  const found = existsSync(distPath) && statSync(distPath).isFile();
  // Mirrors vercel.json: missing static files 404 instead of falling back to the SPA.
  if (!found && STATIC_PREFIXES.some((prefix) => urlPath.startsWith(prefix))) {
    res.statusCode = 404;
    res.end('Not found');
    return;
  }
  const file = found ? distPath : join(DIST, 'index.html');
  res.statusCode = 200;
  res.setHeader('Content-Type', MIME[extname(file)] || 'application/octet-stream');
  createReadStream(file).pipe(res);
});

server.listen(PORT, () => console.log(`serving dist + /api/proxy on http://localhost:${PORT}/`));
