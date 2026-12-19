/**
 * Upstream fetch for the image relay that connects only to vetted addresses.
 *
 * Checking a hostname with DNS and then calling the global `fetch()` leaves a
 * gap: `fetch()` resolves the name again, and a hostile DNS server can answer
 * the second query with a private address (DNS rebinding). Here the address
 * check runs inside the socket's own `lookup`, so the connection always goes to
 * an address that passed `resolveSafeHost`.
 *
 * Returns a standard `Response`, so callers keep the same API as `fetch()`.
 */
import http from 'node:http';
import https from 'node:https';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import { resolveSafeHost } from './target.mjs';

/** Statuses for which the Fetch spec forbids a response body. */
const NULL_BODY_STATUSES = new Set([101, 103, 204, 205, 304]);

/**
 * Builds a `net.LookupFunction` that resolves through `resolver` and hands the
 * socket only the addresses it returned. `resolver` must throw for unsafe hosts.
 */
export function createPinnedLookup(resolver = resolveSafeHost) {
  return function pinnedLookup(hostname, options, callback) {
    const opts = typeof options === 'object' && options !== null ? options : { family: options };
    resolver(hostname).then(
      (records) => {
        const family = opts.family === 4 || opts.family === 6 ? opts.family : 0;
        const candidates = family ? records.filter((record) => record.family === family) : records;
        if (candidates.length === 0) {
          const error = new Error('Blocked address');
          error.code = 'ENOTFOUND';
          callback(error);
          return;
        }
        if (opts.all) {
          callback(
            null,
            candidates.map((record) => ({ address: record.address, family: record.family }))
          );
          return;
        }
        callback(null, candidates[0].address, candidates[0].family);
      },
      (error) => callback(error)
    );
  };
}

function toHeaders(rawHeaders) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(rawHeaders)) {
    if (value === undefined) continue;
    const values = Array.isArray(value) ? value : [String(value)];
    for (const item of values) {
      try {
        headers.append(name, item);
      } catch {
        // Drop header values the Fetch API rejects (for example raw non-Latin-1 bytes).
      }
    }
  }
  return headers;
}

function decodeBody(stream, contentEncoding) {
  switch ((contentEncoding || '').trim().toLowerCase()) {
    case 'gzip':
    case 'x-gzip':
      return stream.pipe(zlib.createGunzip());
    case 'deflate':
      return stream.pipe(zlib.createInflate());
    case 'br':
      return stream.pipe(zlib.createBrotliDecompress());
    default:
      return stream;
  }
}

/**
 * Creates a fetch-compatible function bound to `resolver`. Only GET and HEAD
 * without a request body are supported, which is all the relay needs.
 */
export function createPinnedFetch({ resolver = resolveSafeHost } = {}) {
  const lookup = createPinnedLookup(resolver);

  return function pinnedFetch(input, init = {}) {
    let url;
    try {
      url = input instanceof URL ? input : new URL(String(input));
    } catch {
      return Promise.reject(new TypeError('Invalid URL'));
    }

    const transport = url.protocol === 'https:' ? https : url.protocol === 'http:' ? http : null;
    if (!transport) {
      return Promise.reject(new TypeError(`Unsupported protocol "${url.protocol}"`));
    }

    const method = (init.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      return Promise.reject(new TypeError(`Unsupported method "${method}"`));
    }

    return new Promise((resolve, reject) => {
      const request = transport.request(
        url,
        {
          method,
          headers: { ...init.headers, 'Accept-Encoding': 'gzip, deflate, br' },
          lookup,
          signal: init.signal,
          // A fresh agent per request: pooled sockets never outlive the address check.
          agent: false,
        },
        (response) => {
          const status = response.statusCode ?? 0;
          if (status < 200 || status > 599) {
            response.resume();
            reject(new Error(`Upstream returned an invalid HTTP status (${status})`));
            return;
          }

          const headers = toHeaders(response.headers);
          const hasBody = method !== 'HEAD' && !NULL_BODY_STATUSES.has(status);
          if (!hasBody) {
            response.resume();
            resolve(new Response(null, { status, statusText: response.statusMessage, headers }));
            return;
          }

          const decoded = decodeBody(response, response.headers['content-encoding']);
          if (decoded !== response) {
            response.on('error', (error) => decoded.destroy(error));
            // Cancelling the Web stream destroys `decoded`, not `response`; close upstream too.
            decoded.on('close', () => {
              if (!response.destroyed) response.destroy();
            });
            headers.delete('content-encoding');
            headers.delete('content-length');
          }
          resolve(
            new Response(Readable.toWeb(decoded), {
              status,
              statusText: response.statusMessage,
              headers,
            })
          );
        }
      );

      request.on('error', reject);
      request.end();
    });
  };
}

/** Default upstream fetch used by `/api/proxy`. */
export const pinnedFetch = createPinnedFetch();
