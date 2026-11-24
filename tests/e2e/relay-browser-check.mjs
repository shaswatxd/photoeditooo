/**
 * Browser check for the same-origin image relay.
 * Loads the app page, then exercises /api/proxy from inside the page context:
 * CORS-free host fetch, bitmap decode, and the HTML/SSRF error contract.
 */
import { writeFileSync } from 'node:fs';

const CDP_PORT = process.env.CDP_PORT ?? '9224';
const PAGE = process.env.PAGE_URL ?? 'http://localhost:4176/';
const IMAGE_URL =
  process.env.IMAGE_URL ??
  'https://images.pexels.com/photos/415829/pexels-photo-415829.jpeg?w=600';

async function target() {
  for (let i = 0; i < 40; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === 'page' && t.webSocketDebuggerUrl);
      if (page) return page;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error('no devtools target');
}

const page = await target();
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

let id = 1;
const pending = new Map();
ws.addEventListener('message', (event) => {
  const msg = JSON.parse(event.data);
  if (msg.method === 'Page.javascriptDialogOpening') {
    send('Page.handleJavaScriptDialog', { accept: true }).catch(() => undefined);
    return;
  }
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id);
    pending.delete(msg.id);
    if (msg.error) reject(new Error(JSON.stringify(msg.error)));
    else resolve(msg.result);
  }
});
const send = (method, params = {}) => {
  const messageId = id++;
  ws.send(JSON.stringify({ id: messageId, method, params }));
  return new Promise((resolve, reject) => pending.set(messageId, { resolve, reject }));
};

async function evaluate(expression) {
  const result = await send('Runtime.evaluate', {
    expression,
    awaitPromise: true,
    returnByValue: true,
    timeout: 60000,
  });
  if (result.exceptionDetails) {
    throw new Error(result.exceptionDetails.exception?.description ?? 'evaluate failed');
  }
  return result.result?.value;
}

await send('Runtime.enable');
await send('Page.enable');
await send('Page.navigate', { url: PAGE });
await new Promise((r) => setTimeout(r, 2000));

const report = await evaluate(`(async () => {
  const out = { direct: null, relay: null, html: null, blocked: null };

  // 1. What a plain browser fetch does with the host (this is what CORS blocks).
  try {
    const direct = await fetch(${JSON.stringify(IMAGE_URL)}, { mode: 'cors' });
    out.direct = { ok: direct.ok, status: direct.status };
  } catch (error) {
    out.direct = { ok: false, corsBlocked: true, message: String(error.message || error) };
  }

  // 2. Same-origin relay on our own domain.
  try {
    const started = performance.now();
    const resp = await fetch('/api/proxy?url=' + encodeURIComponent(${JSON.stringify(IMAGE_URL)}));
    const blob = await resp.blob();
    const bitmap = await createImageBitmap(blob);
    out.relay = {
      status: resp.status,
      type: resp.headers.get('content-type'),
      bytes: blob.size,
      decoded: { width: bitmap.width, height: bitmap.height },
      ms: Math.round(performance.now() - started),
    };
    bitmap.close();
  } catch (error) {
    out.relay = { error: String(error.message || error) };
  }

  // 3. A web page URL must be rejected with a helpful message, not proxied.
  try {
    const resp = await fetch('/api/proxy?url=' + encodeURIComponent('https://example.com/'));
    out.html = { status: resp.status, body: await resp.json() };
  } catch (error) {
    out.html = { error: String(error.message || error) };
  }

  // 4. SSRF guard from the browser side too.
  try {
    const resp = await fetch('/api/proxy?url=' + encodeURIComponent('http://127.0.0.1:4176/'));
    out.blocked = { status: resp.status, body: await resp.json() };
  } catch (error) {
    out.blocked = { error: String(error.message || error) };
  }

  return out;
})()`);

console.log(JSON.stringify(report, null, 2));
writeFileSync('.zwork/probe/relay-browser.json', JSON.stringify(report, null, 2));

const pass =
  report.relay?.status === 200 &&
  report.relay?.decoded?.width > 0 &&
  report.html?.status === 415 &&
  (report.blocked?.status === 403 || report.blocked?.status === 400);

console.log(pass ? 'RELAY BROWSER CHECK: PASS' : 'RELAY BROWSER CHECK: FAIL');
ws.close();
process.exit(pass ? 0 : 1);
