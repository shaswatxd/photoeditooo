/**
 * Dev-only mount of the production image relay.
 *
 * `vite dev` knows nothing about edge/pages functions, so without this every
 * "/api/proxy" request would fall through to index.html and "Open from URL"
 * would look broken locally while working in production.
 */
import handler from '../api/proxy.mjs';

export default function devImageRelay() {
  return function imageRelay(req, res, next) {
    let pathname = '';
    try {
      pathname = new URL(req.url || '/', 'http://localhost').pathname;
    } catch {
      pathname = '';
    }

    if (pathname !== '/api/proxy') {
      next();
      return;
    }

    Promise.resolve(handler(req, res)).catch((error) => {
      if (!res.headersSent) {
        res.statusCode = 502;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify({ error: error?.message || 'Image relay failed' }));
    });
  };
}
