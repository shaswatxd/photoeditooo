/**
 * Cloudflare Pages Function for PhotoEditooo's same-origin image relay (/api/proxy).
 * Native Web Standards (Request / Response / ReadableStream) implementation for Cloudflare Edge.
 */
// @ts-ignore
import { normalizeTarget, resolveSafeHost } from '../../api/_lib/target.mjs';
// @ts-ignore
import { fetchImage, RelayError, MAX_BYTES, TIMEOUT_MS } from '../../api/proxy.mjs';

function jsonError(status: number, message: string): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

export const onRequest = async (context: { request: Request }): Promise<Response> => {
  const req = context.request;

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: {
        Allow: 'GET, HEAD',
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  }

  let requestUrl: URL;
  try {
    requestUrl = new URL(req.url);
  } catch {
    return jsonError(400, 'Malformed request');
  }

  const target = normalizeTarget(requestUrl.searchParams.get('url'));
  if (!target.ok) {
    return jsonError(400, target.reason);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    try {
      await resolveSafeHost(target.hostname);
    } catch {
      return jsonError(403, 'Blocked host');
    }

    const image = await fetchImage(target.url, controller.signal, 0);

    const headers = new Headers({
      'Content-Type': image.mime,
      'Cache-Control': 'public, max-age=3600, stale-while-revalidate=86400',
      'X-Content-Type-Options': 'nosniff',
      'Content-Disposition': 'inline',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    });

    if (req.method === 'HEAD') {
      await image.reader.cancel().catch(() => {});
      return new Response(null, { status: 200, headers });
    }

    const stream = new ReadableStream({
      async start(streamController) {
        try {
          if (image.head && image.head.length > 0) {
            streamController.enqueue(image.head);
          }

          let received = image.head ? image.head.length : 0;
          while (true) {
            const { done, value } = await image.reader.read();
            if (done) break;
            received += value.length;
            if (received > MAX_BYTES) {
              streamController.error(new Error('Image size limit exceeded'));
              return;
            }
            streamController.enqueue(value);
          }
          streamController.close();
        } catch (err) {
          streamController.error(err);
        }
      },
      cancel() {
        image.reader.cancel().catch(() => {});
      },
    });

    return new Response(stream, { status: 200, headers });
  } catch (error: any) {
    if (error instanceof RelayError) {
      return jsonError(error.status, error.message);
    }
    if (error instanceof Error && error.name === 'AbortError') {
      return jsonError(504, 'Image host timed out');
    }
    if (error instanceof Error && /Blocked/.test(error.message)) {
      return jsonError(403, 'Blocked host');
    }
    return jsonError(502, 'Could not fetch the image');
  } finally {
    clearTimeout(timer);
  }
};
